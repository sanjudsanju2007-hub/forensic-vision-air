import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import {
  type AuthenticatedRequest,
  requireAuth,
  requireRole,
  signAuthToken,
} from './src/server/auth.ts';
import { db, hashPassword, initializeDatabase, verifyPassword, writeAuditLog } from './src/server/db.ts';
import {
  runGeminiMultimodalMatcher,
  runStructuralDemoMatcher,
  suggestFeaturesFromDescription,
} from './src/server/aiService.ts';
import type {
  AuthUser,
  DashboardStats,
  Investigation,
  MatchSearchRun,
  ReferenceRecord,
  SavedSketch,
  SketchConfig,
  UserRole,
} from './src/types.ts';

dotenv.config();
initializeDatabase();

const app = express();
app.use(express.json({ limit: '8mb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'forensic-vision-ai' });
});

// Authentication
app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body as { email?: string; password?: string };
  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const row = db
    .prepare(
      `SELECT id, email, name, role, badge_number, department, password_hash
       FROM users WHERE LOWER(email) = LOWER(?)`
    )
    .get(email.trim()) as
    | {
        id: string;
        email: string;
        name: string;
        role: UserRole;
        badge_number: string;
        department: string;
        password_hash: string;
      }
    | undefined;

  if (!row || !verifyPassword(password, row.password_hash)) {
    res.status(401).json({ error: 'Invalid credentials. Verify email and password.' });
    return;
  }

  const user: AuthUser = {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    badgeNumber: row.badge_number,
    department: row.department,
  };

  const token = signAuthToken(user);
  writeAuditLog(user.email, user.role, 'USER_SIGNED_IN', 'Session', user.id, `Authenticated as ${user.role}.`);
  res.json({ token, user });
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ user: req.authUser });
});

// User & Role Management (Supervisor Only)
app.get('/api/users', requireAuth, requireRole('ROLE_SUPERVISOR'), (_req, res) => {
  const rows = db
    .prepare(`SELECT id, email, name, role, badge_number, department, created_at FROM users ORDER BY created_at ASC`)
    .all() as Array<{
    id: string;
    email: string;
    name: string;
    role: UserRole;
    badge_number: string;
    department: string;
    created_at: string;
  }>;

  res.json({
    users: rows.map((r) => ({
      id: r.id,
      email: r.email,
      name: r.name,
      role: r.role,
      badgeNumber: r.badge_number,
      department: r.department,
      createdAt: r.created_at,
    })),
  });
});

app.patch('/api/users/:id/role', requireAuth, requireRole('ROLE_SUPERVISOR'), (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const { role } = req.body as { role?: UserRole };
  const validRoles: UserRole[] = ['ROLE_ANALYST', 'ROLE_INVESTIGATOR', 'ROLE_SUPERVISOR'];
  if (!role || !validRoles.includes(role)) {
    res.status(400).json({ error: 'Invalid role specified.' });
    return;
  }
  const existing = db.prepare(`SELECT id, email FROM users WHERE id = ?`).get(id) as
    | { id: string; email: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  db.prepare(`UPDATE users SET role = ? WHERE id = ?`).run(role, id);
  writeAuditLog(
    req.authUser!.email,
    req.authUser!.role,
    'USER_ROLE_UPDATED',
    'User',
    existing.id,
    `Updated role for ${existing.email} to ${role}.`
  );
  res.json({ ok: true });
});

app.post('/api/users', requireAuth, requireRole('ROLE_SUPERVISOR'), (req: AuthenticatedRequest, res) => {
  const { email, name, role, badgeNumber, department, password } = req.body as {
    email?: string;
    name?: string;
    role?: UserRole;
    badgeNumber?: string;
    department?: string;
    password?: string;
  };
  const validRoles: UserRole[] = ['ROLE_ANALYST', 'ROLE_INVESTIGATOR', 'ROLE_SUPERVISOR'];
  if (!email?.trim() || !name?.trim() || !password || password.length < 8 || !role || !validRoles.includes(role)) {
    res.status(400).json({ error: 'Valid name, email, role, and password (8+ chars) are required.' });
    return;
  }
  const dup = db.prepare(`SELECT id FROM users WHERE LOWER(email) = LOWER(?)`).get(email.trim());
  if (dup) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }
  const id = `usr-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO users (id, email, name, role, badge_number, department, password_hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    email.trim().toLowerCase(),
    name.trim(),
    role,
    (badgeNumber || `FV-${Math.floor(400 + Math.random() * 500)}`).trim(),
    (department || 'Forensic Imaging Unit').trim(),
    hashPassword(password),
    now
  );
  writeAuditLog(
    req.authUser!.email,
    req.authUser!.role,
    'USER_CREATED',
    'User',
    id,
    `Provisioned personnel account ${email.trim().toLowerCase()} (${role}).`
  );
  res.status(201).json({ ok: true, id });
});

// Dashboard Stats
app.get('/api/dashboard/stats', requireAuth, (_req, res) => {
  const totalSketches = (db.prepare(`SELECT COUNT(*) as cnt FROM sketches`).get() as { cnt: number }).cnt;
  const totalReferences = (db.prepare(`SELECT COUNT(*) as cnt FROM reference_records`).get() as { cnt: number }).cnt;
  const totalSearches = (db.prepare(`SELECT COUNT(*) as cnt FROM match_searches`).get() as { cnt: number }).cnt;
  const activeInvestigations = (
    db.prepare(`SELECT COUNT(*) as cnt FROM investigations WHERE status != 'Archived'`).get() as { cnt: number }
  ).cnt;
  const totalLeads = (db.prepare(`SELECT COUNT(*) as cnt FROM recorded_leads`).get() as { cnt: number }).cnt;

  const invRows = db
    .prepare(
      `SELECT i.*,
        (SELECT COUNT(*) FROM sketches s WHERE s.investigation_id = i.id) as sketchCount,
        (SELECT COUNT(*) FROM match_searches m WHERE m.investigation_id = i.id) as searchCount,
        (SELECT COUNT(*) FROM recorded_leads l WHERE l.investigation_id = i.id) as leadCount
       FROM investigations i
       ORDER BY i.updated_at DESC
       LIMIT 6`
    )
    .all() as Array<{
    id: string;
    case_code: string;
    title: string;
    status: Investigation['status'];
    priority: Investigation['priority'];
    lead_investigator: string;
    witness_summary: string;
    created_at: string;
    updated_at: string;
    sketchCount: number;
    searchCount: number;
    leadCount: number;
  }>;

  const recentAuditRows = db
    .prepare(`SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 8`)
    .all() as Array<{
    id: string;
    actor_email: string;
    actor_role: UserRole;
    action: string;
    target_type: string;
    target_id: string;
    summary: string;
    created_at: string;
  }>;

  // Build feature distribution from reference records + sketches
  const allRefs = db.prepare(`SELECT traits_json FROM reference_records`).all() as Array<{ traits_json: string }>;
  const shapeCounts = new Map<string, number>();
  for (const row of allRefs) {
    try {
      const t = JSON.parse(row.traits_json) as { faceShape?: string };
      const k = t.faceShape ? t.faceShape.charAt(0).toUpperCase() + t.faceShape.slice(1) : 'Unknown';
      shapeCounts.set(k, (shapeCounts.get(k) ?? 0) + 1);
    } catch {
      // ignore
    }
  }

  const stats: DashboardStats = {
    totalSketches,
    totalReferences,
    totalSearches,
    activeInvestigations,
    totalLeads,
    activitySeries: [
      { label: 'Dec 02', sketches: 1, searches: 0 },
      { label: 'Dec 03', sketches: 1, searches: 1 },
      { label: 'Dec 04', sketches: 2, searches: 1 },
      { label: 'Dec 05', sketches: 2, searches: 2 },
      { label: 'Dec 06', sketches: 3, searches: 2 },
      { label: 'Dec 07', sketches: 2, searches: 3 },
      { label: 'Today', sketches: totalSketches, searches: totalSearches },
    ],
    featureDistribution: Array.from(shapeCounts.entries()).map(([label, count]) => ({ label, count })),
    recentInvestigations: invRows.map((r) => ({
      id: r.id,
      caseCode: r.case_code,
      title: r.title,
      status: r.status,
      priority: r.priority,
      leadInvestigator: r.lead_investigator,
      witnessSummary: r.witness_summary,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      sketchCount: r.sketchCount,
      searchCount: r.searchCount,
      leadCount: r.leadCount,
    })),
    recentAuditLogs: recentAuditRows.map((a) => ({
      id: a.id,
      actorEmail: a.actor_email,
      actorRole: a.actor_role,
      action: a.action,
      targetType: a.target_type,
      targetId: a.target_id,
      summary: a.summary,
      createdAt: a.created_at,
    })),
  };

  res.json(stats);
});

// Investigations
app.get('/api/investigations', requireAuth, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT i.*,
        (SELECT COUNT(*) FROM sketches s WHERE s.investigation_id = i.id) as sketchCount,
        (SELECT COUNT(*) FROM match_searches m WHERE m.investigation_id = i.id) as searchCount,
        (SELECT COUNT(*) FROM recorded_leads l WHERE l.investigation_id = i.id) as leadCount
       FROM investigations i
       ORDER BY i.updated_at DESC`
    )
    .all() as Array<{
    id: string;
    case_code: string;
    title: string;
    status: Investigation['status'];
    priority: Investigation['priority'];
    lead_investigator: string;
    witness_summary: string;
    created_at: string;
    updated_at: string;
    sketchCount: number;
    searchCount: number;
    leadCount: number;
  }>;

  res.json({
    investigations: rows.map((r) => ({
      id: r.id,
      caseCode: r.case_code,
      title: r.title,
      status: r.status,
      priority: r.priority,
      leadInvestigator: r.lead_investigator,
      witnessSummary: r.witness_summary,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      sketchCount: r.sketchCount,
      searchCount: r.searchCount,
      leadCount: r.leadCount,
    })),
  });
});

app.post(
  '/api/investigations',
  requireAuth,
  requireRole('ROLE_INVESTIGATOR', 'ROLE_SUPERVISOR'),
  (req: AuthenticatedRequest, res) => {
    const { caseCode, title, priority, leadInvestigator, witnessSummary } = req.body as {
      caseCode?: string;
      title?: string;
      priority?: Investigation['priority'];
      leadInvestigator?: string;
      witnessSummary?: string;
    };

    if (!title?.trim()) {
      res.status(400).json({ error: 'Investigation title is required.' });
      return;
    }

    const code = (caseCode?.trim() || `INV-2026-${Math.floor(200 + Math.random() * 799)}`).toUpperCase();
    const dup = db.prepare(`SELECT id FROM investigations WHERE case_code = ?`).get(code);
    if (dup) {
      res.status(409).json({ error: `Investigation code ${code} already exists.` });
      return;
    }

    const id = `inv-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const safePriority: Investigation['priority'] =
      priority && ['Standard', 'High', 'Urgent'].includes(priority) ? priority : 'Standard';

    db.prepare(
      `INSERT INTO investigations (id, case_code, title, status, priority, lead_investigator, witness_summary, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      code,
      title.trim(),
      'Active',
      safePriority,
      (leadInvestigator || req.authUser!.name).trim(),
      (witnessSummary || 'Pending witness statement entry.').trim(),
      now,
      now
    );

    writeAuditLog(
      req.authUser!.email,
      req.authUser!.role,
      'INVESTIGATION_CREATED',
      'Investigation',
      code,
      `Opened investigation ${code}: "${title.trim()}".`
    );

    res.status(201).json({
      investigation: {
        id,
        caseCode: code,
        title: title.trim(),
        status: 'Active',
        priority: safePriority,
        leadInvestigator: (leadInvestigator || req.authUser!.name).trim(),
        witnessSummary: (witnessSummary || 'Pending witness statement entry.').trim(),
        createdAt: now,
        updatedAt: now,
        sketchCount: 0,
        searchCount: 0,
        leadCount: 0,
      },
    });
  }
);

app.patch(
  '/api/investigations/:id',
  requireAuth,
  requireRole('ROLE_INVESTIGATOR', 'ROLE_SUPERVISOR'),
  (req: AuthenticatedRequest, res) => {
    const { id } = req.params;
    const { status, priority, witnessSummary } = req.body as {
      status?: Investigation['status'];
      priority?: Investigation['priority'];
      witnessSummary?: string;
    };

    const existing = db.prepare(`SELECT * FROM investigations WHERE id = ?`).get(id) as
      | { id: string; case_code: string; status: string; priority: string; witness_summary: string }
      | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Investigation not found.' });
      return;
    }

    const nextStatus = status && ['Active', 'Pending Review', 'Archived'].includes(status) ? status : existing.status;
    const nextPriority =
      priority && ['Standard', 'High', 'Urgent'].includes(priority) ? priority : existing.priority;
    const nextSummary = typeof witnessSummary === 'string' ? witnessSummary.trim() : existing.witness_summary;
    const now = new Date().toISOString();

    db.prepare(`UPDATE investigations SET status = ?, priority = ?, witness_summary = ?, updated_at = ? WHERE id = ?`).run(
      nextStatus,
      nextPriority,
      nextSummary,
      now,
      id
    );

    writeAuditLog(
      req.authUser!.email,
      req.authUser!.role,
      'INVESTIGATION_UPDATED',
      'Investigation',
      existing.case_code,
      `Updated status to ${nextStatus} (${nextPriority} priority).`
    );

    res.json({ ok: true });
  }
);

app.delete(
  '/api/investigations/:id',
  requireAuth,
  requireRole('ROLE_SUPERVISOR'),
  (req: AuthenticatedRequest, res) => {
    const { id } = req.params;
    const existing = db.prepare(`SELECT case_code FROM investigations WHERE id = ?`).get(id) as
      | { case_code: string }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Investigation not found.' });
      return;
    }
    db.prepare(`DELETE FROM investigations WHERE id = ?`).run(id);
    writeAuditLog(
      req.authUser!.email,
      req.authUser!.role,
      'INVESTIGATION_DELETED',
      'Investigation',
      existing.case_code,
      `Archived and removed investigation ${existing.case_code}.`
    );
    res.json({ ok: true });
  }
);

// Composite Sketches
app.get('/api/sketches', requireAuth, (req, res) => {
  const investigationId = typeof req.query.investigationId === 'string' ? req.query.investigationId : null;
  const rows = (
    investigationId
      ? db.prepare(`SELECT * FROM sketches WHERE investigation_id = ? ORDER BY updated_at DESC`).all(investigationId)
      : db.prepare(`SELECT * FROM sketches ORDER BY updated_at DESC`).all()
  ) as Array<{
    id: string;
    investigation_id: string;
    title: string;
    notes: string;
    created_by: string;
    config_json: string;
    thumbnail_data_url: string;
    created_at: string;
    updated_at: string;
  }>;

  const sketches: SavedSketch[] = rows.map((r) => ({
    id: r.id,
    investigationId: r.investigation_id,
    title: r.title,
    notes: r.notes,
    createdBy: r.created_by,
    config: JSON.parse(r.config_json) as SketchConfig,
    thumbnailDataUrl: r.thumbnail_data_url,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));

  res.json({ sketches });
});

app.post(
  '/api/sketches',
  requireAuth,
  requireRole('ROLE_INVESTIGATOR', 'ROLE_SUPERVISOR', 'ROLE_ANALYST'),
  (req: AuthenticatedRequest, res) => {
    const { investigationId, title, notes, config, thumbnailDataUrl } = req.body as {
      investigationId?: string;
      title?: string;
      notes?: string;
      config?: SketchConfig;
      thumbnailDataUrl?: string;
    };

    if (!investigationId || !title?.trim() || !config) {
      res.status(400).json({ error: 'Investigation ID, sketch title, and configuration are required.' });
      return;
    }

    const inv = db.prepare(`SELECT id, case_code FROM investigations WHERE id = ?`).get(investigationId) as
      | { id: string; case_code: string }
      | undefined;
    if (!inv) {
      res.status(404).json({ error: 'Selected investigation does not exist.' });
      return;
    }

    const id = `sk-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const safeThumb =
      typeof thumbnailDataUrl === 'string' && thumbnailDataUrl.startsWith('data:image/')
        ? thumbnailDataUrl
        : '';

    db.prepare(
      `INSERT INTO sketches (id, investigation_id, title, notes, created_by, config_json, thumbnail_data_url, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      investigationId,
      title.trim(),
      (notes || '').trim(),
      req.authUser!.email,
      JSON.stringify(config),
      safeThumb,
      now,
      now
    );

    db.prepare(`UPDATE investigations SET updated_at = ? WHERE id = ?`).run(now, investigationId);

    writeAuditLog(
      req.authUser!.email,
      req.authUser!.role,
      'SKETCH_SAVED',
      'Sketch',
      id,
      `Saved composite sketch "${title.trim()}" under ${inv.case_code}.`
    );

    res.status(201).json({
      sketch: {
        id,
        investigationId,
        title: title.trim(),
        notes: (notes || '').trim(),
        createdBy: req.authUser!.email,
        config,
        thumbnailDataUrl: safeThumb,
        createdAt: now,
        updatedAt: now,
      },
    });
  }
);

app.delete(
  '/api/sketches/:id',
  requireAuth,
  requireRole('ROLE_SUPERVISOR', 'ROLE_INVESTIGATOR'),
  (req: AuthenticatedRequest, res) => {
    const { id } = req.params;
    const existing = db.prepare(`SELECT title FROM sketches WHERE id = ?`).get(id) as
      | { title: string }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Sketch not found.' });
      return;
    }
    db.prepare(`DELETE FROM sketches WHERE id = ?`).run(id);
    writeAuditLog(
      req.authUser!.email,
      req.authUser!.role,
      'SKETCH_DELETED',
      'Sketch',
      id,
      `Deleted composite sketch "${existing.title}".`
    );
    res.json({ ok: true });
  }
);

// Reference Database
function getAllReferences(): ReferenceRecord[] {
  const rows = db.prepare(`SELECT * FROM reference_records ORDER BY created_at DESC`).all() as Array<{
    id: string;
    record_code: string;
    subject_label: string;
    age_range: string;
    gender_presentation: string;
    build: string;
    source_type: 'synthetic' | 'authorized_upload';
    authorized_by: string;
    image_url: string;
    notes: string;
    traits_json: string;
    created_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    recordCode: r.record_code,
    subjectLabel: r.subject_label,
    ageRange: r.age_range,
    genderPresentation: r.gender_presentation,
    build: r.build,
    sourceType: r.source_type,
    authorizedBy: r.authorized_by,
    imageUrl: r.image_url,
    notes: r.notes,
    traits: JSON.parse(r.traits_json),
    createdAt: r.created_at,
  }));
}

app.get('/api/references', requireAuth, (_req, res) => {
  res.json({ references: getAllReferences() });
});

app.post(
  '/api/references',
  requireAuth,
  requireRole('ROLE_INVESTIGATOR', 'ROLE_SUPERVISOR'),
  (req: AuthenticatedRequest, res) => {
    const {
      recordCode,
      subjectLabel,
      ageRange,
      genderPresentation,
      build,
      authorizedBy,
      imageUrl,
      notes,
      traits,
    } = req.body as Partial<ReferenceRecord>;

    if (!subjectLabel?.trim() || !imageUrl?.trim() || !authorizedBy?.trim()) {
      res.status(400).json({ error: 'Subject label, authorized image, and authorization authority are required.' });
      return;
    }

    const isSafeUrl =
      imageUrl.startsWith('data:image/png;base64,') ||
      imageUrl.startsWith('data:image/jpeg;base64,') ||
      imageUrl.startsWith('data:image/webp;base64,') ||
      imageUrl.startsWith('/src/assets/images/');
    if (!isSafeUrl) {
      res.status(400).json({ error: 'Image must be a valid uploaded PNG/JPEG/WEBP or local synthetic portrait.' });
      return;
    }

    const code = (recordCode?.trim() || `REF-AUTH-${Math.floor(100 + Math.random() * 899)}`).toUpperCase();
    const dup = db.prepare(`SELECT id FROM reference_records WHERE record_code = ?`).get(code);
    if (dup) {
      res.status(409).json({ error: `Reference record ID ${code} already exists.` });
      return;
    }

    const id = `ref-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const safeTraits = traits ?? {
      faceShape: 'oval',
      eyes: 'almond',
      eyebrows: 'straight-thick',
      nose: 'straight',
      mouth: 'medium-neutral',
      ears: 'medium-close',
      hair: 'short-cropped',
      facialHair: 'none',
      skinTone: 'olive-tan',
      hairColor: 'dark-brown',
    };

    db.prepare(
      `INSERT INTO reference_records (
        id, record_code, subject_label, age_range, gender_presentation, build,
        source_type, authorized_by, image_url, notes, traits_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      code,
      subjectLabel.trim(),
      (ageRange || '30-40').trim(),
      (genderPresentation || 'Unspecified').trim(),
      (build || 'Medium').trim(),
      'authorized_upload',
      authorizedBy.trim(),
      imageUrl,
      (notes || 'Authorized demonstration reference profile.').trim(),
      JSON.stringify(safeTraits),
      now
    );

    writeAuditLog(
      req.authUser!.email,
      req.authUser!.role,
      'REFERENCE_ADDED',
      'Reference',
      code,
      `Added authorized reference record ${code} (${subjectLabel.trim()}) authorized by ${authorizedBy.trim()}.`
    );

    res.status(201).json({ ok: true, id, recordCode: code });
  }
);

app.delete(
  '/api/references/:id',
  requireAuth,
  requireRole('ROLE_SUPERVISOR'),
  (req: AuthenticatedRequest, res) => {
    const { id } = req.params;
    const existing = db.prepare(`SELECT record_code FROM reference_records WHERE id = ?`).get(id) as
      | { record_code: string }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Reference record not found.' });
      return;
    }
    db.prepare(`DELETE FROM reference_records WHERE id = ?`).run(id);
    writeAuditLog(
      req.authUser!.email,
      req.authUser!.role,
      'REFERENCE_DELETED',
      'Reference',
      existing.record_code,
      `Removed reference record ${existing.record_code} from active registry.`
    );
    res.json({ ok: true });
  }
);

// AI-Assisted Facial Feature Suggestions
app.post('/api/ai/suggest-features', requireAuth, async (req: AuthenticatedRequest, res) => {
  const { description } = req.body as { description?: string };
  if (!description || typeof description !== 'string' || description.trim().length < 8) {
    res.status(400).json({ error: 'Please provide at least a brief witness description (8+ characters).' });
    return;
  }

  try {
    const suggestion = await suggestFeaturesFromDescription(description.trim());
    writeAuditLog(
      req.authUser!.email,
      req.authUser!.role,
      'AI_FEATURE_SUGGESTION',
      'SketchBuilder',
      'AI-ASSIST',
      `Generated AI feature mapping from witness narrative (${suggestion.provider}).`
    );
    res.json(suggestion);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to generate AI feature suggestions.';
    res.status(502).json({ error: message });
  }
});

// AI Face Matching & Search History
app.post('/api/match', requireAuth, async (req: AuthenticatedRequest, res) => {
  const { investigationId, sketchId, sketchTitle, sketchDataUrl, sketchConfig, mode } = req.body as {
    investigationId?: string;
    sketchId?: string | null;
    sketchTitle?: string;
    sketchDataUrl?: string;
    sketchConfig?: SketchConfig | null;
    mode?: 'gemini' | 'structural_demo';
  };

  if (!investigationId) {
    res.status(400).json({ error: 'Investigation ID is required to log similarity searches.' });
    return;
  }

  const references = getAllReferences();
  if (references.length === 0) {
    res.status(400).json({ error: 'Reference database is empty.' });
    return;
  }

  try {
    const matchOutput =
      mode === 'gemini'
        ? await runGeminiMultimodalMatcher(sketchDataUrl || '', sketchConfig ?? null, references)
        : runStructuralDemoMatcher(sketchConfig ?? null, references);

    const searchId = `srch-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO match_searches (id, investigation_id, sketch_id, sketch_title, method_used, ai_notice, performed_by, results_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      searchId,
      investigationId,
      sketchId || null,
      sketchTitle?.trim() || 'Composite Query',
      matchOutput.methodUsed,
      matchOutput.aiNotice,
      req.authUser!.email,
      JSON.stringify(matchOutput.results),
      now
    );

    db.prepare(`UPDATE investigations SET updated_at = ? WHERE id = ?`).run(now, investigationId);

    writeAuditLog(
      req.authUser!.email,
      req.authUser!.role,
      'SIMILARITY_SEARCH_EXECUTED',
      'Search',
      searchId,
      `Executed ${matchOutput.methodUsed} against ${references.length} reference profiles for "${sketchTitle?.trim() || 'Composite Query'}".`
    );

    const run: MatchSearchRun = {
      id: searchId,
      investigationId,
      sketchId: sketchId || null,
      sketchTitle: sketchTitle?.trim() || 'Composite Query',
      methodUsed: matchOutput.methodUsed,
      aiNotice: matchOutput.aiNotice,
      performedBy: req.authUser!.email,
      createdAt: now,
      results: matchOutput.results,
    };

    res.json({ searchRun: run });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Similarity matching failed.';
    res.status(502).json({ error: message });
  }
});

app.get('/api/searches', requireAuth, (req, res) => {
  const investigationId = typeof req.query.investigationId === 'string' ? req.query.investigationId : null;
  const rows = (
    investigationId
      ? db.prepare(`SELECT * FROM match_searches WHERE investigation_id = ? ORDER BY created_at DESC`).all(investigationId)
      : db.prepare(`SELECT * FROM match_searches ORDER BY created_at DESC LIMIT 30`).all()
  ) as Array<{
    id: string;
    investigation_id: string;
    sketch_id: string | null;
    sketch_title: string;
    method_used: string;
    ai_notice: string;
    performed_by: string;
    results_json: string;
    created_at: string;
  }>;

  res.json({
    searches: rows.map((r) => ({
      id: r.id,
      investigationId: r.investigation_id,
      sketchId: r.sketch_id,
      sketchTitle: r.sketch_title,
      methodUsed: r.method_used,
      aiNotice: r.ai_notice,
      performedBy: r.performed_by,
      results: JSON.parse(r.results_json),
      createdAt: r.created_at,
    })),
  });
});

// Recorded Leads
app.get('/api/leads', requireAuth, (req, res) => {
  const investigationId = typeof req.query.investigationId === 'string' ? req.query.investigationId : null;
  const rows = (
    investigationId
      ? db.prepare(`SELECT * FROM recorded_leads WHERE investigation_id = ? ORDER BY created_at DESC`).all(investigationId)
      : db.prepare(`SELECT * FROM recorded_leads ORDER BY created_at DESC`).all()
  ) as Array<{
    id: string;
    investigation_id: string;
    search_run_id: string;
    reference_id: string;
    record_code: string;
    similarity_score: number;
    reviewer_notes: string;
    review_status: 'Pending Examiner Review' | 'Corroborated Lead' | 'Excluded After Review';
    recorded_by: string;
    created_at: string;
  }>;

  res.json({
    leads: rows.map((r) => ({
      id: r.id,
      investigationId: r.investigation_id,
      searchRunId: r.search_run_id,
      referenceId: r.reference_id,
      recordCode: r.record_code,
      similarityScore: r.similarity_score,
      reviewerNotes: r.reviewer_notes,
      reviewStatus: r.review_status,
      recordedBy: r.recorded_by,
      createdAt: r.created_at,
    })),
  });
});

app.post(
  '/api/leads',
  requireAuth,
  requireRole('ROLE_INVESTIGATOR', 'ROLE_SUPERVISOR', 'ROLE_ANALYST'),
  (req: AuthenticatedRequest, res) => {
    const { investigationId, searchRunId, referenceId, recordCode, similarityScore, reviewerNotes } = req.body as {
      investigationId?: string;
      searchRunId?: string;
      referenceId?: string;
      recordCode?: string;
      similarityScore?: number;
      reviewerNotes?: string;
    };

    if (!investigationId || !searchRunId || !referenceId || !recordCode || typeof similarityScore !== 'number') {
      res.status(400).json({ error: 'Missing required lead fields.' });
      return;
    }

    const id = `lead-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const notes =
      reviewerNotes?.trim() ||
      'Recorded as investigative lead for trained human examiner review. Not proof of identity.';

    db.prepare(
      `INSERT INTO recorded_leads (id, investigation_id, search_run_id, reference_id, record_code, similarity_score, reviewer_notes, review_status, recorded_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      investigationId,
      searchRunId,
      referenceId,
      recordCode,
      similarityScore,
      notes,
      'Pending Examiner Review',
      req.authUser!.email,
      now
    );

    writeAuditLog(
      req.authUser!.email,
      req.authUser!.role,
      'MATCH_LEAD_RECORDED',
      'Lead',
      id,
      `Recorded candidate ${recordCode} (${similarityScore.toFixed(1)}%) as investigative lead.`
    );

    res.status(201).json({
      lead: {
        id,
        investigationId,
        searchRunId,
        referenceId,
        recordCode,
        similarityScore,
        reviewerNotes: notes,
        reviewStatus: 'Pending Examiner Review',
        recordedBy: req.authUser!.email,
        createdAt: now,
      },
    });
  }
);

app.patch(
  '/api/leads/:id',
  requireAuth,
  requireRole('ROLE_INVESTIGATOR', 'ROLE_SUPERVISOR'),
  (req: AuthenticatedRequest, res) => {
    const { id } = req.params;
    const { reviewStatus, reviewerNotes } = req.body as {
      reviewStatus?: 'Pending Examiner Review' | 'Corroborated Lead' | 'Excluded After Review';
      reviewerNotes?: string;
    };

    const existing = db.prepare(`SELECT * FROM recorded_leads WHERE id = ?`).get(id) as
      | { id: string; record_code: string; review_status: string; reviewer_notes: string }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Lead record not found.' });
      return;
    }

    const validStatuses = ['Pending Examiner Review', 'Corroborated Lead', 'Excluded After Review'];
    const nextStatus = reviewStatus && validStatuses.includes(reviewStatus) ? reviewStatus : existing.review_status;
    const nextNotes = typeof reviewerNotes === 'string' ? reviewerNotes.trim() : existing.reviewer_notes;

    db.prepare(`UPDATE recorded_leads SET review_status = ?, reviewer_notes = ? WHERE id = ?`).run(
      nextStatus,
      nextNotes,
      id
    );

    writeAuditLog(
      req.authUser!.email,
      req.authUser!.role,
      'LEAD_REVIEW_UPDATED',
      'Lead',
      existing.record_code,
      `Updated examiner status for ${existing.record_code} to "${nextStatus}".`
    );

    res.json({ ok: true });
  }
);

// Audit Logs
app.get('/api/audit-logs', requireAuth, (_req, res) => {
  const rows = db.prepare(`SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 100`).all() as Array<{
    id: string;
    actor_email: string;
    actor_role: UserRole;
    action: string;
    target_type: string;
    target_id: string;
    summary: string;
    created_at: string;
  }>;

  res.json({
    logs: rows.map((r) => ({
      id: r.id,
      actorEmail: r.actor_email,
      actorRole: r.actor_role,
      action: r.action,
      targetType: r.target_type,
      targetId: r.target_id,
      summary: r.summary,
      createdAt: r.created_at,
    })),
  });
});

app.post('/api/audit-logs/export', requireAuth, (req: AuthenticatedRequest, res) => {
  const { caseCode } = req.body as { caseCode?: string };
  writeAuditLog(
    req.authUser!.email,
    req.authUser!.role,
    'INVESTIGATION_REPORT_EXPORTED',
    'Report',
    caseCode || 'CASE-REPORT',
    `Exported forensic investigation dossier for ${caseCode || 'active case'}.`
  );
  res.json({ ok: true });
});

async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FORENSIC VISION AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
