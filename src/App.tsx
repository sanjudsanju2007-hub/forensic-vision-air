import { useCallback, useEffect, useState } from 'react';
import {
  Database,
  FileSearch,
  FolderOpen,
  LayoutDashboard,
  LogOut,
  Menu,
  PenTool,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { DashboardView } from './components/DashboardView.tsx';
import { FaceMatching } from './components/FaceMatching.tsx';
import { InvestigationsView } from './components/InvestigationsView.tsx';
import { LoginView } from './components/LoginView.tsx';
import { ReferenceDatabase } from './components/ReferenceDatabase.tsx';
import { SketchBuilder } from './components/SketchBuilder.tsx';
import { api } from './lib/api.ts';
import type {
  AuditLogEntry,
  AuthUser,
  DashboardStats,
  Investigation,
  MatchSearchRun,
  RecordedLead,
  ReferenceRecord,
  SavedSketch,
  SketchConfig,
} from './types.ts';

type NavTab = 'dashboard' | 'sketch' | 'matching' | 'database' | 'investigations';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'sketch', label: 'Sketch Studio', icon: PenTool },
  { id: 'matching', label: 'AI Face Matching', icon: FileSearch },
  { id: 'database', label: 'Reference Registry', icon: Database },
  { id: 'investigations', label: 'Investigations & Audit', icon: FolderOpen },
];

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [investigations, setInvestigations] = useState<Investigation[]>([]);
  const [activeInvestigationId, setActiveInvestigationId] = useState<string>('');
  const [sketches, setSketches] = useState<SavedSketch[]>([]);
  const [references, setReferences] = useState<ReferenceRecord[]>([]);
  const [searches, setSearches] = useState<MatchSearchRun[]>([]);
  const [leads, setLeads] = useState<RecordedLead[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(false);

  const [studioInitialSketch, setStudioInitialSketch] = useState<SavedSketch | null>(null);
  const [pendingQuerySketch, setPendingQuerySketch] = useState<{
    title: string;
    config: SketchConfig;
    dataUrl: string;
    investigationId: string;
    sketchId?: string | null;
  } | null>(null);

  const fetchAllWorkspaceData = useCallback(async () => {
    setLoading(true);
    try {
      const [statsRes, invRes, skRes, refRes, srchRes, leadRes, audRes] = await Promise.all([
        api.request<DashboardStats>('/api/dashboard/stats'),
        api.request<{ investigations: Investigation[] }>('/api/investigations'),
        api.request<{ sketches: SavedSketch[] }>('/api/sketches'),
        api.request<{ references: ReferenceRecord[] }>('/api/references'),
        api.request<{ searches: MatchSearchRun[] }>('/api/searches'),
        api.request<{ leads: RecordedLead[] }>('/api/leads'),
        api.request<{ logs: AuditLogEntry[] }>('/api/audit-logs'),
      ]);

      setStats(statsRes);
      setInvestigations(invRes.investigations);
      setSketches(skRes.sketches);
      setReferences(refRes.references);
      setSearches(srchRes.searches);
      setLeads(leadRes.leads);
      setAuditLogs(audRes.logs);

      setActiveInvestigationId((curr) =>
        curr && invRes.investigations.some((i) => i.id === curr)
          ? curr
          : invRes.investigations[0]?.id ?? ''
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      fetchAllWorkspaceData();
    }
  }, [user, fetchAllWorkspaceData]);

  const handleSignOut = () => {
    api.setToken(null);
    setUser(null);
    setStats(null);
    setActiveTab('dashboard');
  };

  if (!user) {
    return (
      <LoginView
        onAuthenticated={(_token, authUser) => {
          setUser(authUser);
        }}
      />
    );
  }

  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activeTab)!;
  const roleDisplay =
    user.role === 'ROLE_SUPERVISOR'
      ? 'Supervisor'
      : user.role === 'ROLE_INVESTIGATOR'
        ? 'Investigator'
        : 'Analyst';

  return (
    <div className="min-h-screen bg-[#050914] text-slate-100 flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-slate-800/80 bg-[#070D1B]">
        <div className="h-16 px-5 flex items-center border-b border-slate-800/80">
          <span className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap">
            FORENSIC VISION AI
          </span>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-blue-600/20 text-blue-300 border border-blue-500/30'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50 border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800/80 space-y-3">
          <div className="text-xs">
            <div className="font-medium text-white truncate">{user.name}</div>
            <div className="text-slate-400 mt-0.5 truncate">
              {roleDisplay} · <span className="font-mono">{user.badgeNumber}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-800 hover:border-slate-700 bg-[#0B1222] px-3 py-2 text-xs font-medium text-slate-300 hover:text-white transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 bg-[#070D1B] border-r border-slate-800 flex flex-col justify-between p-4">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-slate-800">
                <span className="font-display text-sm font-bold text-white">
                  FORENSIC VISION AI
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="text-slate-400 hover:text-white p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <nav className="mt-4 space-y-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                        isActive
                          ? 'bg-blue-600/20 text-blue-300'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-800 bg-[#0B1222] px-3 py-2 text-xs text-slate-300"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: 3 clean zones */}
        <header className="h-16 px-4 sm:px-6 border-b border-slate-800/80 bg-[#070D1B]/90 backdrop-blur-md flex items-center justify-between gap-8 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-1 text-slate-300 hover:text-white"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-sm sm:text-base font-semibold text-white whitespace-nowrap truncate">
              {activeNavMeta.label}
            </h1>
          </div>

          <div className="hidden md:flex items-center gap-3 text-xs text-slate-400">
            <span>Active Case:</span>
            <select
              value={activeInvestigationId}
              onChange={(e) => setActiveInvestigationId(e.target.value)}
              className="rounded-lg border border-slate-800 bg-[#060B16] px-2.5 py-1.5 text-xs text-slate-200 focus:border-blue-500 focus:outline-none max-w-xs"
            >
              {investigations.map((inv) => (
                <option key={inv.id} value={inv.id}>
                  {inv.caseCode} · {inv.title}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('sketch')}
              className="rounded-lg bg-blue-600 hover:bg-blue-500 px-3.5 py-1.5 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
            >
              New Sketch
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              {activeTab === 'dashboard' && (
                <DashboardView
                  stats={stats}
                  loading={loading}
                  onNavigate={(tab, invId) => {
                    if (invId) setActiveInvestigationId(invId);
                    setActiveTab(tab);
                  }}
                />
              )}

              {activeTab === 'sketch' && (
                <SketchBuilder
                  investigations={investigations}
                  activeInvestigationId={activeInvestigationId}
                  onChangeInvestigation={setActiveInvestigationId}
                  savedSketches={sketches}
                  initialSketch={studioInitialSketch}
                  onSketchSaved={() => {
                    fetchAllWorkspaceData();
                  }}
                  onSendToMatching={(payload) => {
                    setPendingQuerySketch(payload);
                    setActiveTab('matching');
                  }}
                />
              )}

              {activeTab === 'matching' && (
                <FaceMatching
                  investigations={investigations}
                  activeInvestigationId={activeInvestigationId}
                  onChangeInvestigation={setActiveInvestigationId}
                  savedSketches={sketches}
                  pendingQuerySketch={pendingQuerySketch}
                  searchHistory={searches}
                  onSearchCompleted={() => fetchAllWorkspaceData()}
                  onLeadRecorded={() => fetchAllWorkspaceData()}
                />
              )}

              {activeTab === 'database' && (
                <ReferenceDatabase
                  references={references}
                  userRole={user.role}
                  onRefresh={fetchAllWorkspaceData}
                />
              )}

              {activeTab === 'investigations' && (
                <InvestigationsView
                  investigations={investigations}
                  activeInvestigationId={activeInvestigationId}
                  onSelectInvestigation={setActiveInvestigationId}
                  sketches={sketches}
                  searches={searches}
                  leads={leads}
                  auditLogs={auditLogs}
                  userRole={user.role}
                  onRefresh={fetchAllWorkspaceData}
                  onOpenSketchInStudio={(sk) => {
                    setStudioInitialSketch(sk);
                    setActiveTab('sketch');
                  }}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
