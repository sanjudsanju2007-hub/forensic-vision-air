import React, { useMemo, useState } from 'react';
import { Plus, Search, ShieldCheck, Trash2, Upload, X } from 'lucide-react';
import { api } from '../lib/api.ts';
import {
  EYE_OPTIONS,
  EYEBROW_OPTIONS,
  FACE_SHAPES,
  FACIAL_HAIR_OPTIONS,
  HAIR_OPTIONS,
  MOUTH_OPTIONS,
  NOSE_OPTIONS,
} from '../lib/facialCatalog.ts';
import type { ReferenceRecord, UserRole } from '../types.ts';

interface ReferenceDatabaseProps {
  references: ReferenceRecord[];
  userRole: UserRole;
  onRefresh: () => void;
}

export const ReferenceDatabase: React.FC<ReferenceDatabaseProps> = ({
  references,
  userRole,
  onRefresh,
}) => {
  const [query, setQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'synthetic' | 'authorized_upload'>('all');
  const [showAddModal, setShowAddModal] = useState(false);

  // Add record form state
  const [recordCode, setRecordCode] = useState('');
  const [subjectLabel, setSubjectLabel] = useState('');
  const [ageRange, setAgeRange] = useState('30-40');
  const [genderPresentation, setGenderPresentation] = useState('Masculine');
  const [build, setBuild] = useState('Medium');
  const [authorizedBy, setAuthorizedBy] = useState('');
  const [notes, setNotes] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [authConfirmed, setAuthConfirmed] = useState(false);
  const [traits, setTraits] = useState({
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
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canAdd = userRole === 'ROLE_INVESTIGATOR' || userRole === 'ROLE_SUPERVISOR';
  const canDelete = userRole === 'ROLE_SUPERVISOR';

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return references.filter((r) => {
      if (sourceFilter !== 'all' && r.sourceType !== sourceFilter) return false;
      if (!q) return true;
      return (
        r.recordCode.toLowerCase().includes(q) ||
        r.subjectLabel.toLowerCase().includes(q) ||
        r.notes.toLowerCase().includes(q) ||
        r.traits.faceShape.toLowerCase().includes(q) ||
        r.traits.hair.toLowerCase().includes(q)
      );
    });
  }, [references, query, sourceFilter]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setError('Authorized reference image must be under 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageUrl(reader.result);
        setError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCreateRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authConfirmed) {
      setError('You must confirm the uploaded image is synthetic or explicitly authorized.');
      return;
    }
    if (!imageUrl) {
      setError('Please upload an authorized portrait image.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await api.request('/api/references', {
        method: 'POST',
        body: JSON.stringify({
          recordCode,
          subjectLabel,
          ageRange,
          genderPresentation,
          build,
          authorizedBy,
          notes,
          imageUrl,
          traits,
        }),
      });
      setShowAddModal(false);
      setRecordCode('');
      setSubjectLabel('');
      setAuthorizedBy('');
      setNotes('');
      setImageUrl('');
      setAuthConfirmed(false);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to store reference record.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.request(`/api/references/${id}`, { method: 'DELETE' });
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete record.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="rounded-xl border border-slate-800/80 bg-[#0B1222]/85 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-white">Authorized Reference Registry</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Synthetic demonstration portraits and explicitly authorized investigative reference records
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search ID, notes, or traits..."
              className="rounded-lg border border-slate-800 bg-[#060B16] pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none w-56"
            />
          </div>

          <div className="inline-flex rounded-lg border border-slate-800 bg-[#060B16] p-0.5">
            {(['all', 'synthetic', 'authorized_upload'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setSourceFilter(f)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  sourceFilter === f ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {f === 'all' ? 'All' : f === 'synthetic' ? 'Synthetic' : 'Authorized'}
              </button>
            ))}
          </div>

          {canAdd && (
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 px-3.5 py-2 text-xs font-medium text-white transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Reference Record
            </button>
          )}
        </div>
      </div>

      {/* Records Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {filtered.map((rec) => (
          <div
            key={rec.id}
            className="rounded-xl border border-slate-800/80 bg-[#0B1222]/85 overflow-hidden flex flex-col"
          >
            <div className="flex gap-4 p-4">
              <div className="w-24 h-24 rounded-lg overflow-hidden border border-slate-700 bg-slate-900 shrink-0">
                <img
                  src={rec.imageUrl}
                  alt={rec.subjectLabel}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-mono text-blue-400">{rec.recordCode}</div>
                    <h3 className="text-sm font-semibold text-white truncate">{rec.subjectLabel}</h3>
                  </div>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => handleDelete(rec.id)}
                      title="Remove record (Supervisor)"
                      className="text-slate-500 hover:text-red-400 p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <div className="mt-1 text-xs text-slate-400">
                  Age {rec.ageRange} · {rec.genderPresentation} · {rec.build}
                </div>
                <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-300">
                  <ShieldCheck className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                  <span className="truncate">{rec.authorizedBy}</span>
                </div>
              </div>
            </div>

            <div className="px-4 pb-4 pt-1 border-t border-slate-800/60 flex-1 flex flex-col justify-between">
              <p className="text-xs text-slate-400 leading-relaxed mt-2">{rec.notes}</p>
              <div className="mt-3 text-[11px] font-mono text-slate-400">
                {rec.traits.faceShape} · {rec.traits.eyes} eyes · {rec.traits.nose} nose ·{' '}
                {rec.traits.hair.replace('-', ' ')}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Add Reference Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-xl border border-slate-700 bg-[#0B1222] p-6 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-semibold text-white">Add Authorized Reference Record</h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateRecord} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Record ID</label>
                  <input
                    type="text"
                    value={recordCode}
                    onChange={(e) => setRecordCode(e.target.value)}
                    placeholder="REF-AUTH-101"
                    className="w-full rounded-lg border border-slate-800 bg-[#060B16] px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Subject Label *</label>
                  <input
                    type="text"
                    required
                    value={subjectLabel}
                    onChange={(e) => setSubjectLabel(e.target.value)}
                    placeholder="Authorized Profile G-07"
                    className="w-full rounded-lg border border-slate-800 bg-[#060B16] px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Age Range</label>
                  <input
                    type="text"
                    value={ageRange}
                    onChange={(e) => setAgeRange(e.target.value)}
                    className="w-full rounded-lg border border-slate-800 bg-[#060B16] px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Presentation</label>
                  <select
                    value={genderPresentation}
                    onChange={(e) => setGenderPresentation(e.target.value)}
                    className="w-full rounded-lg border border-slate-800 bg-[#060B16] px-3 py-2 text-xs text-white"
                  >
                    <option value="Masculine">Masculine</option>
                    <option value="Feminine">Feminine</option>
                    <option value="Neutral">Neutral</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Build</label>
                  <input
                    type="text"
                    value={build}
                    onChange={(e) => setBuild(e.target.value)}
                    className="w-full rounded-lg border border-slate-800 bg-[#060B16] px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Authorization Source *</label>
                  <input
                    type="text"
                    required
                    value={authorizedBy}
                    onChange={(e) => setAuthorizedBy(e.target.value)}
                    placeholder="Department Consent / Synthetic Lab"
                    className="w-full rounded-lg border border-slate-800 bg-[#060B16] px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>

              {/* Facial Traits */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Face Shape</label>
                  <select
                    value={traits.faceShape}
                    onChange={(e) => setTraits((t) => ({ ...t, faceShape: e.target.value }))}
                    className="w-full rounded-lg border border-slate-800 bg-[#060B16] px-2 py-1.5 text-xs text-white"
                  >
                    {FACE_SHAPES.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Eyes</label>
                  <select
                    value={traits.eyes}
                    onChange={(e) => setTraits((t) => ({ ...t, eyes: e.target.value }))}
                    className="w-full rounded-lg border border-slate-800 bg-[#060B16] px-2 py-1.5 text-xs text-white"
                  >
                    {EYE_OPTIONS.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Eyebrows</label>
                  <select
                    value={traits.eyebrows}
                    onChange={(e) => setTraits((t) => ({ ...t, eyebrows: e.target.value }))}
                    className="w-full rounded-lg border border-slate-800 bg-[#060B16] px-2 py-1.5 text-xs text-white"
                  >
                    {EYEBROW_OPTIONS.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Nose</label>
                  <select
                    value={traits.nose}
                    onChange={(e) => setTraits((t) => ({ ...t, nose: e.target.value }))}
                    className="w-full rounded-lg border border-slate-800 bg-[#060B16] px-2 py-1.5 text-xs text-white"
                  >
                    {NOSE_OPTIONS.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Mouth</label>
                  <select
                    value={traits.mouth}
                    onChange={(e) => setTraits((t) => ({ ...t, mouth: e.target.value }))}
                    className="w-full rounded-lg border border-slate-800 bg-[#060B16] px-2 py-1.5 text-xs text-white"
                  >
                    {MOUTH_OPTIONS.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Hair</label>
                  <select
                    value={traits.hair}
                    onChange={(e) => setTraits((t) => ({ ...t, hair: e.target.value }))}
                    className="w-full rounded-lg border border-slate-800 bg-[#060B16] px-2 py-1.5 text-xs text-white"
                  >
                    {HAIR_OPTIONS.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Facial Hair</label>
                  <select
                    value={traits.facialHair}
                    onChange={(e) => setTraits((t) => ({ ...t, facialHair: e.target.value }))}
                    className="w-full rounded-lg border border-slate-800 bg-[#060B16] px-2 py-1.5 text-xs text-white"
                  >
                    {FACIAL_HAIR_OPTIONS.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">Authorized Portrait Image *</label>
                <div className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#060B16] px-3 py-2 text-xs text-slate-200 cursor-pointer hover:border-blue-500">
                    <Upload className="w-3.5 h-3.5 text-blue-400" />
                    Choose PNG/JPG Image
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                  </label>
                  {imageUrl && <span className="text-xs text-blue-300">Image attached</span>}
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">Metadata Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-800 bg-[#060B16] px-3 py-2 text-xs text-white"
                />
              </div>

              <label className="flex items-start gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={authConfirmed}
                  onChange={(e) => setAuthConfirmed(e.target.checked)}
                  className="mt-0.5 accent-blue-500"
                />
                <span>
                  I confirm this reference image is either synthetic or explicitly authorized for
                  forensic similarity comparison.
                </span>
              </label>

              {error && (
                <div className="rounded-lg border border-red-500/40 bg-red-950/40 p-2.5 text-xs text-red-200">
                  {error}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-blue-600 hover:bg-blue-500 px-4 py-2 text-xs font-medium text-white"
                >
                  {submitting ? 'Saving...' : 'Store Reference Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
