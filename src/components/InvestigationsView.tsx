import React, { useMemo, useState } from 'react';
import {
  Download,
  FileText,
  FolderPlus,
  PenTool,
  Shield,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import type {
  AuditLogEntry,
  Investigation,
  MatchSearchRun,
  RecordedLead,
  SavedSketch,
  UserRole,
} from '../types.ts';
import { SketchCanvasSvg } from './SketchCanvasSvg.tsx';

interface InvestigationsViewProps {
  investigations: Investigation[];
  activeInvestigationId: string;
  onSelectInvestigation: (id: string) => void;
  sketches: SavedSketch[];
  searches: MatchSearchRun[];
  leads: RecordedLead[];
  auditLogs: AuditLogEntry[];
  userRole: UserRole;
  onRefresh: () => void;
  onOpenSketchInStudio: (sketch: SavedSketch) => void;
}

export const InvestigationsView: React.FC<InvestigationsViewProps> = ({
  investigations,
  activeInvestigationId,
  onSelectInvestigation,
  sketches,
  searches,
  leads,
  auditLogs,
  userRole,
  onRefresh,
  onOpenSketchInStudio,
}) => {
  const [subTab, setSubTab] = useState<'dossier' | 'audit' | 'access'>('dossier');
  const [showNewModal, setShowNewModal] = useState(false);
  const [newCaseCode, setNewCaseCode] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newPriority, setNewPriority] = useState<Investigation['priority']>('Standard');
  const [newWitnessSummary, setNewWitnessSummary] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Supervisor personnel management
  const [users, setUsers] = useState<
    Array<{ id: string; email: string; name: string; role: UserRole; badgeNumber: string; department: string }>
  >([]);
  const [usersLoaded, setUsersLoaded] = useState(false);
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserName, setNewUserName] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState<UserRole>('ROLE_ANALYST');

  const canModify = userRole === 'ROLE_INVESTIGATOR' || userRole === 'ROLE_SUPERVISOR';
  const isSupervisor = userRole === 'ROLE_SUPERVISOR';

  const activeCase = useMemo(
    () => investigations.find((i) => i.id === activeInvestigationId) ?? investigations[0] ?? null,
    [investigations, activeInvestigationId]
  );

  const caseSketches = useMemo(
    () => sketches.filter((s) => s.investigationId === activeCase?.id),
    [sketches, activeCase]
  );
  const caseSearches = useMemo(
    () => searches.filter((s) => s.investigationId === activeCase?.id),
    [searches, activeCase]
  );
  const caseLeads = useMemo(
    () => leads.filter((l) => l.investigationId === activeCase?.id),
    [leads, activeCase]
  );

  const loadUsers = async () => {
    if (!isSupervisor) return;
    try {
      const res = await api.request<{
        users: Array<{
          id: string;
          email: string;
          name: string;
          role: UserRole;
          badgeNumber: string;
          department: string;
        }>;
      }>('/api/users');
      setUsers(res.users);
      setUsersLoaded(true);
    } catch {
      // ignore
    }
  };

  const handleCreateCase = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await api.request<{ investigation: Investigation }>('/api/investigations', {
        method: 'POST',
        body: JSON.stringify({
          caseCode: newCaseCode,
          title: newTitle,
          priority: newPriority,
          witnessSummary: newWitnessSummary,
        }),
      });
      setShowNewModal(false);
      setNewCaseCode('');
      setNewTitle('');
      setNewWitnessSummary('');
      onRefresh();
      onSelectInvestigation(res.investigation.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create investigation.');
    }
  };

  const handleUpdateStatus = async (status: Investigation['status']) => {
    if (!activeCase) return;
    await api.request(`/api/investigations/${activeCase.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    onRefresh();
  };

  const handleUpdateLeadStatus = async (
    leadId: string,
    reviewStatus: RecordedLead['reviewStatus']
  ) => {
    await api.request(`/api/leads/${leadId}`, {
      method: 'PATCH',
      body: JSON.stringify({ reviewStatus }),
    });
    onRefresh();
  };

  const handleDeleteCase = async (id: string) => {
    await api.request(`/api/investigations/${id}`, { method: 'DELETE' });
    onRefresh();
  };

  const handleDownloadReport = async () => {
    if (!activeCase) return;
    await api.request('/api/audit-logs/export', {
      method: 'POST',
      body: JSON.stringify({ caseCode: activeCase.caseCode }),
    });

    const escapeHtml = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    const reportHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Forensic Investigation Report - ${escapeHtml(activeCase.caseCode)}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; max-width: 860px; margin: 40px auto; line-height: 1.5; }
  h1 { border-bottom: 2px solid #1e3a8a; padding-bottom: 8px; }
  .notice { background: #fef3c7; border: 1px solid #d97706; padding: 12px; margin: 16px 0; font-size: 13px; }
  table { width: 100%; border-collapse: collapse; margin: 12px 0 24px; font-size: 13px; }
  th, td { border: 1px solid #cbd5e1; padding: 8px; text-align: left; }
  th { background: #f1f5f9; }
</style>
</head>
<body>
<h1>FORENSIC VISION AI — Investigation Dossier</h1>
<p><strong>Case ID:</strong> ${escapeHtml(activeCase.caseCode)} | <strong>Status:</strong> ${escapeHtml(activeCase.status)} | <strong>Priority:</strong> ${escapeHtml(activeCase.priority)}</p>
<p><strong>Title:</strong> ${escapeHtml(activeCase.title)}<br/><strong>Lead Investigator:</strong> ${escapeHtml(activeCase.leadInvestigator)}<br/><strong>Generated:</strong> ${new Date().toISOString()}</p>
<div class="notice"><strong>SAFEGUARD NOTICE:</strong> Facial composite sketches and similarity comparison scores are investigative leads only and do not constitute proof of identity. All matches require independent human examiner corroboration.</div>
<h2>Witness Summary</h2>
<p>${escapeHtml(activeCase.witnessSummary)}</p>
<h2>Composite Sketches (${caseSketches.length})</h2>
<ul>${caseSketches.map((s) => `<li><strong>${escapeHtml(s.title)}</strong> (${escapeHtml(s.id)}) — Face: ${escapeHtml(s.config.faceShape)}, Hair: ${escapeHtml(s.config.hair)}, Created by: ${escapeHtml(s.createdBy)}</li>`).join('')}</ul>
<h2>Similarity Searches Performed (${caseSearches.length})</h2>
<table><thead><tr><th>Search ID</th><th>Query</th><th>Method</th><th>Timestamp</th></tr></thead><tbody>
${caseSearches.map((sr) => `<tr><td>${escapeHtml(sr.id)}</td><td>${escapeHtml(sr.sketchTitle)}</td><td>${escapeHtml(sr.methodUsed)}</td><td>${escapeHtml(sr.createdAt)}</td></tr>`).join('')}
</tbody></table>
<h2>Recorded Candidate Leads (${caseLeads.length})</h2>
<table><thead><tr><th>Record Code</th><th>Similarity</th><th>Review Status</th><th>Examiner Notes</th></tr></thead><tbody>
${caseLeads.map((l) => `<tr><td>${escapeHtml(l.recordCode)}</td><td>${l.similarityScore.toFixed(1)}%</td><td>${escapeHtml(l.reviewStatus)}</td><td>${escapeHtml(l.reviewerNotes)}</td></tr>`).join('')}
</tbody></table>
</body>
</html>`;

    const blob = new Blob([reportHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${activeCase.caseCode.toLowerCase()}-forensic-dossier.html`;
    link.click();
    URL.revokeObjectURL(url);
    onRefresh();
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.request('/api/users', {
        method: 'POST',
        body: JSON.stringify({
          email: newUserEmail,
          name: newUserName,
          password: newUserPassword,
          role: newUserRole,
        }),
      });
      setNewUserEmail('');
      setNewUserName('');
      setNewUserPassword('');
      loadUsers();
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create personnel account.');
    }
  };

  const handleRoleChange = async (userId: string, role: UserRole) => {
    await api.request(`/api/users/${userId}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    });
    loadUsers();
    onRefresh();
  };

  return (
    <div className="space-y-6">
      {/* Module Sub-Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex rounded-lg border border-slate-800 bg-[#0B1222] p-1">
          <button
            type="button"
            onClick={() => setSubTab('dossier')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
              subTab === 'dossier' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Case Dossiers
          </button>
          <button
            type="button"
            onClick={() => setSubTab('audit')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
              subTab === 'audit' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Immutable Audit Logs
          </button>
          {isSupervisor && (
            <button
              type="button"
              onClick={() => {
                setSubTab('access');
                if (!usersLoaded) loadUsers();
              }}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
                subTab === 'access' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Personnel & Role Access
            </button>
          )}
        </div>

        {canModify && subTab === 'dossier' && (
          <button
            type="button"
            onClick={() => setShowNewModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 px-3.5 py-2 text-xs font-medium text-white transition-colors"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            New Investigation
          </button>
        )}
      </div>

      {subTab === 'dossier' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Investigation List */}
          <div className="lg:col-span-4 rounded-xl border border-slate-800/80 bg-[#0B1222]/85 p-4 space-y-2.5">
            <h2 className="text-sm font-semibold text-white px-1">Active Case Index</h2>
            <div className="space-y-2">
              {investigations.map((inv) => {
                const isActive = inv.id === activeCase?.id;
                return (
                  <button
                    key={inv.id}
                    type="button"
                    onClick={() => onSelectInvestigation(inv.id)}
                    className={`w-full text-left rounded-lg border p-3 transition-colors ${
                      isActive
                        ? 'border-blue-500 bg-blue-600/15'
                        : 'border-slate-800 bg-[#070C19] hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono text-blue-300">{inv.caseCode}</span>
                      <span className="text-[11px] text-slate-400">{inv.status}</span>
                    </div>
                    <div className="mt-1 text-sm font-medium text-white truncate">{inv.title}</div>
                    <div className="mt-1 text-[11px] text-slate-400">
                      {inv.leadInvestigator} · {inv.priority} Priority
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Case Details */}
          <div className="lg:col-span-8 space-y-5">
            {activeCase ? (
              <>
                <div className="rounded-xl border border-slate-800/80 bg-[#0B1222]/85 p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
                    <div>
                      <div className="text-xs font-mono text-blue-400">
                        {activeCase.caseCode} · {activeCase.priority} Priority
                      </div>
                      <h2 className="text-xl font-semibold text-white mt-1">{activeCase.title}</h2>
                      <p className="text-xs text-slate-400 mt-1">
                        Lead: {activeCase.leadInvestigator} · Updated{' '}
                        {new Date(activeCase.updatedAt).toLocaleDateString()}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {canModify && (
                        <select
                          value={activeCase.status}
                          onChange={(e) =>
                            handleUpdateStatus(e.target.value as Investigation['status'])
                          }
                          className="rounded-lg border border-slate-700 bg-[#060B16] px-2.5 py-1.5 text-xs text-white"
                        >
                          <option value="Active">Active</option>
                          <option value="Pending Review">Pending Review</option>
                          <option value="Archived">Archived</option>
                        </select>
                      )}
                      <button
                        type="button"
                        onClick={handleDownloadReport}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 px-3.5 py-1.5 text-xs font-medium text-white transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download Report
                      </button>
                      {isSupervisor && (
                        <button
                          type="button"
                          onClick={() => handleDeleteCase(activeCase.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-950/30 hover:bg-red-950/50 px-2.5 py-1.5 text-xs text-red-200"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div>
                    <h3 className="text-xs font-semibold text-slate-300 mb-1">
                      Witness Narrative Summary
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                      {activeCase.witnessSummary}
                    </p>
                  </div>
                </div>

                {/* Linked Composite Sketches */}
                <div className="rounded-xl border border-slate-800/80 bg-[#0B1222]/85 p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-white">
                    Composite Sketches ({caseSketches.length})
                  </h3>
                  {caseSketches.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      No composite sketches saved to this investigation yet.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {caseSketches.map((sk) => (
                        <div
                          key={sk.id}
                          className="rounded-lg border border-slate-800 bg-[#070C19] p-3 flex gap-3 items-center"
                        >
                          <div className="w-20 h-24 rounded overflow-hidden border border-slate-700 shrink-0 bg-slate-100">
                            <SketchCanvasSvg config={sk.config} className="w-full h-full" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-mono text-blue-400">{sk.id}</div>
                            <div className="text-sm font-semibold text-white truncate">{sk.title}</div>
                            <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                              {sk.config.faceShape} · {sk.config.hair}
                            </div>
                            <button
                              type="button"
                              onClick={() => onOpenSketchInStudio(sk)}
                              className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-blue-400 hover:text-blue-300"
                            >
                              <PenTool className="w-3 h-3" />
                              Open in Studio
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Recorded Leads & Examiner Review */}
                <div className="rounded-xl border border-slate-800/80 bg-[#0B1222]/85 p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-white">
                    Recorded Candidate Leads ({caseLeads.length})
                  </h3>
                  {caseLeads.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      No candidate leads logged for this investigation.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-800/70">
                      {caseLeads.map((lead) => (
                        <div
                          key={lead.id}
                          className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div>
                            <div className="flex items-center gap-2 text-xs">
                              <span className="font-mono text-blue-400">{lead.recordCode}</span>
                              <span className="font-mono tabular-nums text-white font-semibold">
                                {lead.similarityScore.toFixed(1)}%
                              </span>
                              <span className="text-slate-400">· Logged by {lead.recordedBy}</span>
                            </div>
                            <p className="text-xs text-slate-300 mt-1">{lead.reviewerNotes}</p>
                          </div>
                          {canModify ? (
                            <select
                              value={lead.reviewStatus}
                              onChange={(e) =>
                                handleUpdateLeadStatus(
                                  lead.id,
                                  e.target.value as RecordedLead['reviewStatus']
                                )
                              }
                              className="rounded-lg border border-slate-700 bg-[#060B16] px-2.5 py-1.5 text-xs text-white shrink-0"
                            >
                              <option value="Pending Examiner Review">Pending Examiner Review</option>
                              <option value="Corroborated Lead">Corroborated Lead</option>
                              <option value="Excluded After Review">Excluded After Review</option>
                            </select>
                          ) : (
                            <span className="text-xs text-slate-300">{lead.reviewStatus}</span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="rounded-xl border border-slate-800/80 bg-[#0B1222]/85 p-8 text-center text-xs text-slate-400">
                Select or create an investigation case to inspect its artifacts.
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'audit' && (
        <div className="rounded-xl border border-slate-800/80 bg-[#0B1222]/85 p-6">
          <div className="flex items-center gap-2 mb-4">
            <FileText className="w-4 h-4 text-blue-400" />
            <h2 className="text-base font-semibold text-white">System Audit Trail</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] font-medium text-slate-400">
                  <th className="py-2.5 pr-4">Timestamp</th>
                  <th className="py-2.5 pr-4">Actor</th>
                  <th className="py-2.5 pr-4">Action</th>
                  <th className="py-2.5 pr-4">Target</th>
                  <th className="py-2.5">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-xs">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-800/30">
                    <td className="py-2.5 pr-4 font-mono tabular-nums text-slate-400 whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-300 whitespace-nowrap">
                      {log.actorEmail}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-blue-300 whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-slate-400 whitespace-nowrap">
                      {log.targetId}
                    </td>
                    <td className="py-2.5 text-slate-200">{log.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'access' && isSupervisor && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-xl border border-slate-800/80 bg-[#0B1222]/85 p-6">
            <div className="flex items-center gap-2 mb-4">
              <Shield className="w-4 h-4 text-blue-400" />
              <h2 className="text-base font-semibold text-white">Authorized Personnel</h2>
            </div>
            <div className="divide-y divide-slate-800/70">
              {users.map((u) => (
                <div key={u.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium text-white">{u.name}</div>
                    <div className="text-xs text-slate-400">
                      {u.email} · <span className="font-mono">{u.badgeNumber}</span>
                    </div>
                  </div>
                  <select
                    value={u.role}
                    onChange={(e) => handleRoleChange(u.id, e.target.value as UserRole)}
                    className="rounded-lg border border-slate-700 bg-[#060B16] px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value="ROLE_ANALYST">Analyst</option>
                    <option value="ROLE_INVESTIGATOR">Investigator</option>
                    <option value="ROLE_SUPERVISOR">Supervisor</option>
                  </select>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 rounded-xl border border-slate-800/80 bg-[#0B1222]/85 p-6">
            <div className="flex items-center gap-2 mb-4">
              <UserPlus className="w-4 h-4 text-blue-400" />
              <h2 className="text-base font-semibold text-white">Provision Personnel Account</h2>
            </div>
            <form onSubmit={handleCreateUser} className="space-y-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={newUserName}
                  onChange={(e) => setNewUserName(e.target.value)}
                  className="w-full rounded-lg border border-slate-800 bg-[#060B16] px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Agency Email</label>
                <input
                  type="email"
                  required
                  value={newUserEmail}
                  onChange={(e) => setNewUserEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-800 bg-[#060B16] px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Initial Password (8+ chars)</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newUserPassword}
                  onChange={(e) => setNewUserPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-800 bg-[#060B16] px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Role</label>
                <select
                  value={newUserRole}
                  onChange={(e) => setNewUserRole(e.target.value as UserRole)}
                  className="w-full rounded-lg border border-slate-800 bg-[#060B16] px-3 py-2 text-xs text-white"
                >
                  <option value="ROLE_ANALYST">Analyst</option>
                  <option value="ROLE_INVESTIGATOR">Investigator</option>
                  <option value="ROLE_SUPERVISOR">Supervisor</option>
                </select>
              </div>
              {error && <p className="text-xs text-red-300">{error}</p>}
              <button
                type="submit"
                className="w-full rounded-lg bg-blue-600 hover:bg-blue-500 px-4 py-2 text-xs font-medium text-white"
              >
                Create Account
              </button>
            </form>
          </div>
        </div>
      )}

      {/* New Investigation Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-700 bg-[#0B1222] p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-semibold text-white">Open New Investigation</h3>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateCase} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Case Code</label>
                  <input
                    type="text"
                    value={newCaseCode}
                    onChange={(e) => setNewCaseCode(e.target.value)}
                    placeholder="INV-2026-240"
                    className="w-full rounded-lg border border-slate-800 bg-[#060B16] px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Priority</label>
                  <select
                    value={newPriority}
                    onChange={(e) => setNewPriority(e.target.value as Investigation['priority'])}
                    className="w-full rounded-lg border border-slate-800 bg-[#060B16] px-3 py-2 text-xs text-white"
                  >
                    <option value="Standard">Standard</option>
                    <option value="High">High</option>
                    <option value="Urgent">Urgent</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Investigation Title *</label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="West Pier Terminal Entry Inquiry"
                  className="w-full rounded-lg border border-slate-800 bg-[#060B16] px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Witness Summary</label>
                <textarea
                  rows={3}
                  value={newWitnessSummary}
                  onChange={(e) => setNewWitnessSummary(e.target.value)}
                  placeholder="Initial physical description and sighting context..."
                  className="w-full rounded-lg border border-slate-800 bg-[#060B16] px-3 py-2 text-xs text-white"
                />
              </div>
              {error && <p className="text-xs text-red-300">{error}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="rounded-lg border border-slate-700 px-4 py-2 text-xs text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-600 hover:bg-blue-500 px-4 py-2 text-xs font-medium text-white"
                >
                  Create Case File
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
