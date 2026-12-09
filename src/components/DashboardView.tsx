import React from 'react';
import {
  ArrowRight,
  Database,
  FileSearch,
  FolderOpen,
  PenTool,
  ShieldAlert,
} from 'lucide-react';
import type { DashboardStats, Investigation } from '../types.ts';

interface DashboardViewProps {
  stats: DashboardStats | null;
  loading: boolean;
  onNavigate: (tab: 'sketch' | 'matching' | 'database' | 'investigations', investigationId?: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ stats, loading, onNavigate }) => {
  if (loading && !stats) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-xl border border-slate-800 bg-[#0B1222]/80 animate-pulse" />
          ))}
        </div>
        <div className="h-72 rounded-xl border border-slate-800 bg-[#0B1222]/80 animate-pulse" />
      </div>
    );
  }

  const metrics = [
    {
      label: 'Composites Created',
      value: stats?.totalSketches ?? 0,
      detail: 'Layered witness sketches',
      icon: PenTool,
      action: () => onNavigate('sketch'),
    },
    {
      label: 'Reference Records',
      value: stats?.totalReferences ?? 0,
      detail: 'Synthetic & authorized',
      icon: Database,
      action: () => onNavigate('database'),
    },
    {
      label: 'Searches Performed',
      value: stats?.totalSearches ?? 0,
      detail: `${stats?.totalLeads ?? 0} leads logged`,
      icon: FileSearch,
      action: () => onNavigate('matching'),
    },
    {
      label: 'Active Investigations',
      value: stats?.activeInvestigations ?? 0,
      detail: 'Open case files',
      icon: FolderOpen,
      action: () => onNavigate('investigations'),
    },
  ];

  const series = stats?.activitySeries ?? [];
  const maxVal = Math.max(4, ...series.flatMap((d) => [d.sketches, d.searches]));
  const chartW = 540;
  const chartH = 170;
  const padX = 28;
  const padY = 18;

  const toCoords = (vals: number[]) =>
    vals.map((v, idx) => {
      const x = padX + (idx / Math.max(vals.length - 1, 1)) * (chartW - padX * 2);
      const y = chartH - padY - (v / maxVal) * (chartH - padY * 2);
      return `${x},${y}`;
    });

  const sketchPolyline = toCoords(series.map((s) => s.sketches)).join(' ');
  const searchPolyline = toCoords(series.map((s) => s.searches)).join(' ');

  const featureDist = stats?.featureDistribution ?? [];
  const maxDist = Math.max(1, ...featureDist.map((f) => f.count));

  return (
    <div className="space-y-8">
      {/* Operational Safeguard Notice */}
      <div className="rounded-xl border border-slate-800/90 bg-[#0B1222]/85 backdrop-blur-md px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3">
          <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
          <p className="text-xs sm:text-sm text-slate-300">
            <span className="font-semibold text-white">Examiner Protocol:</span> Visual similarity
            results are investigative leads only and require trained human review. Never treat
            similarity scores as proof of identity.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('sketch')}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-500 px-4 py-2 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
        >
          Open Sketch Studio
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {metrics.map((m) => {
          const Icon = m.icon;
          return (
            <button
              key={m.label}
              type="button"
              onClick={m.action}
              className="text-left rounded-xl border border-slate-800/80 bg-[#0B1222]/80 hover:border-blue-500/40 hover:bg-[#0F1930]/85 p-5 transition-colors group"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">{m.label}</span>
                <Icon className="w-4 h-4 text-blue-400 group-hover:text-blue-300 transition-colors" />
              </div>
              <div className="mt-3 text-3xl font-semibold font-mono tabular-nums text-white">
                {m.value}
              </div>
              <div className="mt-1.5 text-xs text-slate-400">{m.detail}</div>
            </button>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Activity Timeline Chart */}
        <div className="lg:col-span-7 rounded-xl border border-slate-800/80 bg-[#0B1222]/85 p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-base font-semibold text-white">Composite & Search Activity</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                7-day progression across sketch generation and similarity queries
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-0.5 bg-blue-400 inline-block" />
                Sketches
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-0.5 bg-sky-300 inline-block" />
                Searches
              </span>
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <svg viewBox={`0 0 ${chartW} ${chartH + 24}`} className="w-full min-w-[420px] h-52">
              {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                const y = padY + frac * (chartH - padY * 2);
                const val = Math.round((1 - frac) * maxVal);
                return (
                  <g key={frac}>
                    <line
                      x1={padX}
                      y1={y}
                      x2={chartW - padX}
                      y2={y}
                      stroke="#1E293B"
                      strokeWidth="1"
                    />
                    <text
                      x={4}
                      y={y + 4}
                      fill="#64748B"
                      fontSize="10"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {val}
                    </text>
                  </g>
                );
              })}

              {series.length > 1 && (
                <>
                  <polyline
                    fill="none"
                    stroke="#3B82F6"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    points={sketchPolyline}
                  />
                  <polyline
                    fill="none"
                    stroke="#38BDF8"
                    strokeWidth="2"
                    strokeDasharray="4 3"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    points={searchPolyline}
                  />
                </>
              )}

              {series.map((d, idx) => {
                const x = padX + (idx / Math.max(series.length - 1, 1)) * (chartW - padX * 2);
                const ySk = chartH - padY - (d.sketches / maxVal) * (chartH - padY * 2);
                const ySr = chartH - padY - (d.searches / maxVal) * (chartH - padY * 2);
                return (
                  <g key={d.label}>
                    <circle cx={x} cy={ySk} r="3.5" fill="#3B82F6" />
                    <circle cx={x} cy={ySr} r="3" fill="#38BDF8" />
                    <text
                      x={x}
                      y={chartH + 14}
                      textAnchor="middle"
                      fill="#94A3B8"
                      fontSize="10"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {d.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Facial Structure Distribution */}
        <div className="lg:col-span-5 rounded-xl border border-slate-800/80 bg-[#0B1222]/85 p-6">
          <h2 className="text-base font-semibold text-white">Reference Morphology Breakdown</h2>
          <p className="text-xs text-slate-400 mt-0.5 mb-5">
            Distribution of cranial & jaw profiles in active synthetic registry
          </p>
          <div className="space-y-3.5">
            {featureDist.map((item) => (
              <div key={item.label}>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-slate-200 font-medium">{item.label}</span>
                  <span className="font-mono tabular-nums text-slate-400">
                    {item.count} {item.count === 1 ? 'record' : 'records'}
                  </span>
                </div>
                <div className="h-2 w-full rounded bg-slate-800/90 overflow-hidden">
                  <div
                    className="h-full bg-blue-500 rounded transition-all duration-300"
                    style={{ width: `${Math.round((item.count / maxDist) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Investigations & Audit Trail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl border border-slate-800/80 bg-[#0B1222]/85 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-white">Recent Investigations</h2>
            <button
              type="button"
              onClick={() => onNavigate('investigations')}
              className="text-xs font-medium text-blue-400 hover:text-blue-300 transition-colors"
            >
              Manage all cases
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] font-medium text-slate-400">
                  <th className="py-2.5 pr-4">Case ID</th>
                  <th className="py-2.5 pr-4">Title</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 text-right">Artifacts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-xs">
                {(stats?.recentInvestigations ?? []).map((inv: Investigation) => (
                  <tr
                    key={inv.id}
                    onClick={() => onNavigate('investigations', inv.id)}
                    className="hover:bg-slate-800/40 cursor-pointer transition-colors"
                  >
                    <td className="py-3 pr-4 font-mono tabular-nums text-blue-300 whitespace-nowrap">
                      {inv.caseCode}
                    </td>
                    <td className="py-3 pr-4 text-slate-200 font-medium">{inv.title}</td>
                    <td className="py-3 pr-4 text-slate-300 whitespace-nowrap">
                      {inv.status} · {inv.priority}
                    </td>
                    <td className="py-3 text-right font-mono tabular-nums text-slate-400 whitespace-nowrap">
                      {inv.sketchCount ?? 0} sk · {inv.searchCount ?? 0} srch
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-800/80 bg-[#0B1222]/85 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-white">Recent Audit Trail</h2>
            <button
              type="button"
              onClick={() => onNavigate('investigations')}
              className="text-xs font-medium text-blue-400 hover:text-blue-300 transition-colors"
            >
              Full logs
            </button>
          </div>
          <div className="divide-y divide-slate-800/70">
            {(stats?.recentAuditLogs ?? []).slice(0, 5).map((log) => (
              <div key={log.id} className="py-2.5 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span className="font-mono text-blue-300 truncate">{log.action}</span>
                  <span className="font-mono tabular-nums shrink-0">
                    {new Date(log.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-200 leading-snug">{log.summary}</p>
                <p className="mt-0.5 text-[11px] text-slate-500 truncate">{log.actorEmail}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
