import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createDefaultSketchConfig } from '../lib/facialCatalog.ts';
import type { SketchConfig, UserRole } from '../types.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'forensic_vision.db');
export const db = new DatabaseSync(DB_PATH);

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

export function initializeDatabase(): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      badge_number TEXT NOT NULL,
      department TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS investigations (
      id TEXT PRIMARY KEY,
      case_code TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      status TEXT NOT NULL,
      priority TEXT NOT NULL,
      lead_investigator TEXT NOT NULL,
      witness_summary TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reference_records (
      id TEXT PRIMARY KEY,
      record_code TEXT UNIQUE NOT NULL,
      subject_label TEXT NOT NULL,
      age_range TEXT NOT NULL,
      gender_presentation TEXT NOT NULL,
      build TEXT NOT NULL,
      source_type TEXT NOT NULL,
      authorized_by TEXT NOT NULL,
      image_url TEXT NOT NULL,
      notes TEXT NOT NULL,
      traits_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sketches (
      id TEXT PRIMARY KEY,
      investigation_id TEXT NOT NULL,
      title TEXT NOT NULL,
      notes TEXT NOT NULL,
      created_by TEXT NOT NULL,
      config_json TEXT NOT NULL,
      thumbnail_data_url TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (investigation_id) REFERENCES investigations(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS match_searches (
      id TEXT PRIMARY KEY,
      investigation_id TEXT NOT NULL,
      sketch_id TEXT,
      sketch_title TEXT NOT NULL,
      method_used TEXT NOT NULL,
      ai_notice TEXT NOT NULL,
      performed_by TEXT NOT NULL,
      results_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS recorded_leads (
      id TEXT PRIMARY KEY,
      investigation_id TEXT NOT NULL,
      search_run_id TEXT NOT NULL,
      reference_id TEXT NOT NULL,
      record_code TEXT NOT NULL,
      similarity_score REAL NOT NULL,
      reviewer_notes TEXT NOT NULL,
      review_status TEXT NOT NULL,
      recorded_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_email TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      summary TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  seedInitialData();
}

export function writeAuditLog(
  actorEmail: string,
  actorRole: UserRole,
  action: string,
  targetType: string,
  targetId: string,
  summary: string
): void {
  const id = `AUD-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const createdAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO audit_logs (id, actor_email, actor_role, action, target_type, target_id, summary, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, actorEmail, actorRole, action, targetType, targetId, summary, createdAt);
}

function seedInitialData(): void {
  const userCountRow = db.prepare(`SELECT COUNT(*) as cnt FROM users`).get() as { cnt: number };
  if (userCountRow.cnt === 0) {
    const now = new Date().toISOString();
    const insertUser = db.prepare(
      `INSERT INTO users (id, email, name, role, badge_number, department, password_hash, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertUser.run(
      'usr-sup-01',
      'supervisor@forensicvision.local',
      'Capt. Elena Vance',
      'ROLE_SUPERVISOR',
      'FV-SUP-104',
      'Forensic Imaging Unit',
      hashPassword('ForensicSup!2026'),
      now
    );
    insertUser.run(
      'usr-inv-01',
      'investigator@forensicvision.local',
      'Det. Marcus Hale',
      'ROLE_INVESTIGATOR',
      'FV-INV-218',
      'Major Case Bureau',
      hashPassword('ForensicInv!2026'),
      now
    );
    insertUser.run(
      'usr-ana-01',
      'analyst@forensicvision.local',
      'Dr. Priya Nair',
      'ROLE_ANALYST',
      'FV-ANA-309',
      'Biometric Review Lab',
      hashPassword('ForensicAna!2026'),
      now
    );
  }

  const refCountRow = db.prepare(`SELECT COUNT(*) as cnt FROM reference_records`).get() as { cnt: number };
  if (refCountRow.cnt === 0) {
    const insertRef = db.prepare(
      `INSERT INTO reference_records (
        id, record_code, subject_label, age_range, gender_presentation, build,
        source_type, authorized_by, image_url, notes, traits_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const syntheticSeeds = [
      {
        id: 'ref-syn-001',
        recordCode: 'REF-SYN-001',
        subjectLabel: 'Synthetic Profile A-01',
        ageRange: '30-35',
        genderPresentation: 'Masculine',
        build: 'Athletic',
        imageUrl: '/src/assets/images/synth_ref_01_1796757767269.jpg',
        notes: 'Synthetic demonstration profile: oval face, cropped dark hair, clean-shaven, straight brows.',
        createdAt: '2026-12-01T09:15:00.000Z',
        traits: {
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
        },
      },
      {
        id: 'ref-syn-002',
        recordCode: 'REF-SYN-002',
        subjectLabel: 'Synthetic Profile B-02',
        ageRange: '25-30',
        genderPresentation: 'Feminine',
        build: 'Slender',
        imageUrl: '/src/assets/images/synth_ref_02_1796757768206.jpg',
        notes: 'Synthetic demonstration profile: heart-shaped face, wavy auburn hair, arched brows, full lips.',
        createdAt: '2026-12-02T10:30:00.000Z',
        traits: {
          faceShape: 'heart',
          eyes: 'wide-set',
          eyebrows: 'arched',
          nose: 'narrow-upturned',
          mouth: 'full',
          ears: 'small-rounded',
          hair: 'wavy-shoulder',
          facialHair: 'none',
          skinTone: 'fair-ivory',
          hairColor: 'auburn',
        },
      },
      {
        id: 'ref-syn-003',
        recordCode: 'REF-SYN-003',
        subjectLabel: 'Synthetic Profile C-03',
        ageRange: '42-48',
        genderPresentation: 'Masculine',
        build: 'Broad',
        imageUrl: '/src/assets/images/synth_ref_03_1796757766802.jpg',
        notes: 'Synthetic demonstration profile: square jawline, shaved head, full salt-and-pepper beard, deep-set eyes.',
        createdAt: '2026-12-03T11:45:00.000Z',
        traits: {
          faceShape: 'square',
          eyes: 'deep-set',
          eyebrows: 'heavy-furrowed',
          nose: 'broad',
          mouth: 'thin',
          ears: 'medium-close',
          hair: 'bald-shaved',
          facialHair: 'full-beard',
          skinTone: 'olive-tan',
          hairColor: 'silver-gray',
        },
      },
      {
        id: 'ref-syn-004',
        recordCode: 'REF-SYN-004',
        subjectLabel: 'Synthetic Profile D-04',
        ageRange: '32-38',
        genderPresentation: 'Feminine',
        build: 'Medium',
        imageUrl: '/src/assets/images/synth_ref_04_1796757767340.jpg',
        notes: 'Synthetic demonstration profile: soft round face, braided dark hair pulled back, rounded nose, full lips.',
        createdAt: '2026-12-04T14:20:00.000Z',
        traits: {
          faceShape: 'round',
          eyes: 'almond',
          eyebrows: 'soft-curved',
          nose: 'rounded',
          mouth: 'full',
          ears: 'small-rounded',
          hair: 'braided-back',
          facialHair: 'none',
          skinTone: 'deep-espresso',
          hairColor: 'jet-black',
        },
      },
      {
        id: 'ref-syn-005',
        recordCode: 'REF-SYN-005',
        subjectLabel: 'Synthetic Profile E-05',
        ageRange: '26-32',
        genderPresentation: 'Masculine',
        build: 'Lean',
        imageUrl: '/src/assets/images/synth_ref_05_1796757767676.jpg',
        notes: 'Synthetic demonstration profile: angular diamond jawline, swept dark-blonde hair, light goatee stubble.',
        createdAt: '2026-12-05T15:10:00.000Z',
        traits: {
          faceShape: 'diamond',
          eyes: 'narrow',
          eyebrows: 'thin-straight',
          nose: 'aquiline',
          mouth: 'medium-neutral',
          ears: 'narrow',
          hair: 'medium-swept',
          facialHair: 'goatee-stubble',
          skinTone: 'light-peach',
          hairColor: 'dark-blonde',
        },
      },
      {
        id: 'ref-syn-006',
        recordCode: 'REF-SYN-006',
        subjectLabel: 'Synthetic Profile F-06',
        ageRange: '50-56',
        genderPresentation: 'Masculine',
        build: 'Medium',
        imageUrl: '/src/assets/images/synth_ref_06_1796757768723.jpg',
        notes: 'Synthetic demonstration profile: oblong face, receding silver hair, chevron mustache, hooded eyes.',
        createdAt: '2026-12-06T08:50:00.000Z',
        traits: {
          faceShape: 'oblong',
          eyes: 'hooded',
          eyebrows: 'bushy',
          nose: 'prominent-long',
          mouth: 'thin',
          ears: 'long-lobed',
          hair: 'receding-silver',
          facialHair: 'chevron-mustache',
          skinTone: 'medium-warm',
          hairColor: 'silver-gray',
        },
      },
    ];

    for (const s of syntheticSeeds) {
      insertRef.run(
        s.id,
        s.recordCode,
        s.subjectLabel,
        s.ageRange,
        s.genderPresentation,
        s.build,
        'synthetic',
        'Forensic Vision Synthetic Registry',
        s.imageUrl,
        s.notes,
        JSON.stringify(s.traits),
        s.createdAt
      );
    }
  }

  const invCountRow = db.prepare(`SELECT COUNT(*) as cnt FROM investigations`).get() as { cnt: number };
  if (invCountRow.cnt === 0) {
    const insertInv = db.prepare(
      `INSERT INTO investigations (id, case_code, title, status, priority, lead_investigator, witness_summary, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertInv.run(
      'inv-104',
      'INV-2026-104',
      'Harbor Logistics Entry Inquiry',
      'Active',
      'High',
      'Det. Marcus Hale',
      'Witness observed an adult male near Pier 4 gate, mid-40s, shaved head, square jaw, thick salt-and-pepper beard, broad nose.',
      '2026-12-04T09:00:00.000Z',
      '2026-12-07T16:40:00.000Z'
    );
    insertInv.run(
      'inv-109',
      'INV-2026-109',
      'North Station Courier Verification',
      'Pending Review',
      'Standard',
      'Capt. Elena Vance',
      'Witness reported individual in late 20s with angular cheekbones, swept light-brown/blonde hair, light chin stubble, narrow eyes.',
      '2026-12-05T13:15:00.000Z',
      '2026-12-08T08:10:00.000Z'
    );
    insertInv.run(
      'inv-112',
      'INV-2026-112',
      'Civic Archive Access Review',
      'Active',
      'Urgent',
      'Det. Marcus Hale',
      'Evening security desk report of adult female, heart-shaped face, shoulder-length wavy auburn hair, arched eyebrows.',
      '2026-12-07T18:05:00.000Z',
      '2026-12-08T10:30:00.000Z'
    );

    const sk1: SketchConfig = {
      ...createDefaultSketchConfig(),
      faceShape: 'square',
      eyes: 'deep-set',
      eyebrows: 'heavy-furrowed',
      nose: 'broad',
      mouth: 'thin',
      hair: 'bald-shaved',
      facialHair: 'full-beard',
      hairColor: 'silver-gray',
      skinTone: 'olive-tan',
    };
    const sk2: SketchConfig = {
      ...createDefaultSketchConfig(),
      faceShape: 'diamond',
      eyes: 'narrow',
      eyebrows: 'thin-straight',
      nose: 'aquiline',
      mouth: 'medium-neutral',
      hair: 'medium-swept',
      facialHair: 'goatee-stubble',
      hairColor: 'dark-blonde',
      skinTone: 'light-peach',
      eyeColor: 'steel-blue',
    };

    const insertSketch = db.prepare(
      `INSERT INTO sketches (id, investigation_id, title, notes, created_by, config_json, thumbnail_data_url, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertSketch.run(
      'sk-201',
      'inv-104',
      'Pier 4 Witness Composite A',
      'Constructed with witness #1 from dock security shift.',
      'investigator@forensicvision.local',
      JSON.stringify(sk1),
      '',
      '2026-12-05T10:12:00.000Z',
      '2026-12-06T11:00:00.000Z'
    );
    insertSketch.run(
      'sk-202',
      'inv-109',
      'North Concourse Composite B',
      'Preliminary witness recall of courier subject.',
      'analyst@forensicvision.local',
      JSON.stringify(sk2),
      '',
      '2026-12-06T14:25:00.000Z',
      '2026-12-07T09:15:00.000Z'
    );

    const seedResults = [
      {
        referenceId: 'ref-syn-003',
        recordCode: 'REF-SYN-003',
        subjectLabel: 'Synthetic Profile C-03',
        ageRange: '42-48',
        genderPresentation: 'Masculine',
        sourceType: 'synthetic',
        imageUrl: '/src/assets/images/synth_ref_03_1796757766802.jpg',
        similarityScore: 89.4,
        breakdown: { structure: 92, upperFace: 86, midFace: 88, lowerFaceAndHair: 91 },
        alignmentNotes: 'High structural correspondence in square jawline, shaved crown, heavy brows, and full beard.',
        traits: {
          faceShape: 'square',
          eyes: 'deep-set',
          eyebrows: 'heavy-furrowed',
          nose: 'broad',
          mouth: 'thin',
          ears: 'medium-close',
          hair: 'bald-shaved',
          facialHair: 'full-beard',
          skinTone: 'olive-tan',
          hairColor: 'silver-gray',
        },
      },
      {
        referenceId: 'ref-syn-001',
        recordCode: 'REF-SYN-001',
        subjectLabel: 'Synthetic Profile A-01',
        ageRange: '30-35',
        genderPresentation: 'Masculine',
        sourceType: 'synthetic',
        imageUrl: '/src/assets/images/synth_ref_01_1796757767269.jpg',
        similarityScore: 48.2,
        breakdown: { structure: 54, upperFace: 52, midFace: 48, lowerFaceAndHair: 39 },
        alignmentNotes: 'Comparable skin tone; diverges on oval jawline, cropped hair, and clean-shaven lower face.',
        traits: {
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
        },
      },
    ];

    db.prepare(
      `INSERT INTO match_searches (id, investigation_id, sketch_id, sketch_title, method_used, ai_notice, performed_by, results_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      'srch-301',
      'inv-104',
      'sk-201',
      'Pier 4 Witness Composite A',
      'Structural Feature Demo Matcher (Synthetic Dataset)',
      'Investigative lead only. Similarity scores are not proof of identity and require trained examiner verification.',
      'investigator@forensicvision.local',
      JSON.stringify(seedResults),
      '2026-12-06T16:20:00.000Z'
    );

    db.prepare(
      `INSERT INTO recorded_leads (id, investigation_id, search_run_id, reference_id, record_code, similarity_score, reviewer_notes, review_status, recorded_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      'lead-401',
      'inv-104',
      'srch-301',
      'ref-syn-003',
      'REF-SYN-003',
      89.4,
      'Strong feature correspondence noted for examiner review; awaiting secondary witness corroboration.',
      'Pending Examiner Review',
      'investigator@forensicvision.local',
      '2026-12-06T16:35:00.000Z'
    );

    writeAuditLog(
      'supervisor@forensicvision.local',
      'ROLE_SUPERVISOR',
      'REGISTRY_INITIALIZED',
      'System',
      'SYNTHETIC-REGISTRY',
      'Initialized 6 synthetic demonstration reference profiles with full audit safeguards.'
    );
    writeAuditLog(
      'investigator@forensicvision.local',
      'ROLE_INVESTIGATOR',
      'SKETCH_SAVED',
      'Sketch',
      'sk-201',
      'Saved composite sketch "Pier 4 Witness Composite A" under INV-2026-104.'
    );
    writeAuditLog(
      'investigator@forensicvision.local',
      'ROLE_INVESTIGATOR',
      'MATCH_LEAD_RECORDED',
      'Lead',
      'lead-401',
      'Recorded candidate REF-SYN-003 (89.4% visual similarity) as investigative lead pending examiner review.'
    );
  }
}
