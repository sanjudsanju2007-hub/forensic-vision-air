import React, { useState } from 'react';
import { Eye, EyeOff, Lock, ShieldAlert, UserCheck } from 'lucide-react';
import { api } from '../lib/api.ts';
import type { AuthUser } from '../types.ts';

interface LoginViewProps {
  onAuthenticated: (token: string, user: AuthUser) => void;
}

const DEMO_ACCOUNTS = [
  {
    roleLabel: 'Lead Investigator',
    email: 'investigator@forensicvision.local',
    pass: 'ForensicInv!2026',
    scope: 'Create cases, build sketches, add authorized references, log match leads',
  },
  {
    roleLabel: 'Unit Supervisor',
    email: 'supervisor@forensicvision.local',
    pass: 'ForensicSup!2026',
    scope: 'Full administrative access, manage personnel roles, remove records, audit review',
  },
  {
    roleLabel: 'Forensic Analyst',
    email: 'analyst@forensicvision.local',
    pass: 'ForensicAna!2026',
    scope: 'Build composite sketches, run AI similarity matching, export reports',
  },
];

export const LoginView: React.FC<LoginViewProps> = ({ onAuthenticated }) => {
  const [email, setEmail] = useState('investigator@forensicvision.local');
  const [password, setPassword] = useState('ForensicInv!2026');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.request<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      api.setToken(res.token);
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickLogin = async (demoEmail: string, demoPass: string) => {
    setEmail(demoEmail);
    setPassword(demoPass);
    setError(null);
    setLoading(true);
    try {
      const res = await api.request<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: demoEmail, password: demoPass }),
      });
      api.setToken(res.token);
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#050914] text-slate-100 flex flex-col justify-center px-4 py-10">
      <div className="mx-auto w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left Context & Safeguards Column */}
        <div className="lg:col-span-7 flex flex-col justify-between rounded-xl border border-slate-800/80 bg-[#0B1222]/85 backdrop-blur-md p-8">
          <div>
            <p className="text-xs font-medium tracking-wider text-blue-400">
              Forensic Imaging & Composite Review Workbench
            </p>
            <h1 className="mt-3 text-3xl sm:text-4xl font-semibold tracking-tight text-white">
              FORENSIC VISION AI
            </h1>
            <p className="mt-4 text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
              Construct layered facial composite sketches from witness descriptions and compare
              structural correspondence against an authorized synthetic reference registry.
            </p>

            <div className="mt-8 border-t border-slate-800/80 pt-6 space-y-4">
              <div className="flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-100">
                    Investigative Lead Safeguards
                  </h2>
                  <p className="mt-1 text-xs sm:text-sm text-slate-400 leading-relaxed">
                    Visual similarity rankings are strictly investigative aids and never constitute
                    proof of identity. All searches use synthetic or explicitly authorized reference
                    records and require trained examiner verification.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <UserCheck className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-100">
                    Role-Based Access & Chain of Custody
                  </h2>
                  <p className="mt-1 text-xs sm:text-sm text-slate-400 leading-relaxed">
                    Every sketch creation, similarity query, lead annotation, and dossier export is
                    attributed to an authenticated user role inside an immutable audit trail.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-8 border-t border-slate-800/80 pt-6">
            <p className="text-xs font-medium text-slate-400 mb-3">
              Demo Credentials (Click any role to populate & sign in)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  disabled={loading}
                  onClick={() => handleQuickLogin(acc.email, acc.pass)}
                  className="text-left rounded-lg border border-slate-800 bg-[#0F182E]/80 hover:border-blue-500/60 hover:bg-[#13203E] p-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  <div className="text-xs font-semibold text-blue-300 whitespace-nowrap truncate">
                    {acc.roleLabel}
                  </div>
                  <div className="mt-1 text-[11px] font-mono text-slate-300 truncate">
                    {acc.email}
                  </div>
                  <div className="mt-1.5 text-[11px] text-slate-400 line-clamp-2">{acc.scope}</div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right Sign-In Form */}
        <div className="lg:col-span-5 rounded-xl border border-slate-800/80 bg-[#0B1222]/90 backdrop-blur-md p-8 flex flex-col justify-center">
          <div className="flex items-center gap-2.5 text-slate-200 mb-6">
            <Lock className="w-5 h-5 text-blue-400" />
            <h2 className="text-xl font-semibold">Personnel Sign In</h2>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label htmlFor="login-email" className="block text-xs font-medium text-slate-300 mb-1.5">
                Agency Email
              </label>
              <input
                id="login-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-700/80 bg-[#060B16] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                placeholder="name@forensicvision.local"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-medium text-slate-300 mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-700/80 bg-[#060B16] px-3.5 py-2.5 pr-10 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-0 px-3 flex items-center text-slate-400 hover:text-slate-200"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-lg border border-red-500/40 bg-red-950/40 px-3.5 py-2.5 text-xs text-red-200">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 px-4 py-2.5 text-sm font-medium text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              {loading ? 'Authenticating...' : 'Access Forensic Workspace'}
            </button>
          </form>

          <p className="mt-6 text-xs text-slate-500 leading-relaxed">
            Session tokens are verified server-side and kept strictly in memory. Sign out when
            stepping away from an active terminal.
          </p>
        </div>
      </div>
    </div>
  );
};
