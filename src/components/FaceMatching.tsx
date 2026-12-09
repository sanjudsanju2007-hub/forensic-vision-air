import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookmarkCheck,
  Columns2,
  Search,
  SlidersHorizontal,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import type {
  Investigation,
  MatchCandidate,
  MatchSearchRun,
  SavedSketch,
  SketchConfig,
} from '../types.ts';
import { renderSketchToPngDataUrl, SketchCanvasSvg } from './SketchCanvasSvg.tsx';

interface FaceMatchingProps {
  investigations: Investigation[];
  activeInvestigationId: string;
  onChangeInvestigation: (id: string) => void;
  savedSketches: SavedSketch[];
  pendingQuerySketch: {
    title: string;
    config: SketchConfig;
    dataUrl: string;
    investigationId: string;
    sketchId?: string | null;
  } | null;
  searchHistory: MatchSearchRun[];
  onSearchCompleted: (run: MatchSearchRun) => void;
  onLeadRecorded: () => void;
}

export const FaceMatching: React.FC<FaceMatchingProps> = ({
  investigations,
  activeInvestigationId,
  onChangeInvestigation,
  savedSketches,
  pendingQuerySketch,
  searchHistory,
  onSearchCompleted,
  onLeadRecorded,
}) => {
  const [selectedSketchId, setSelectedSketchId] = useState<string>(
    pendingQuerySketch ? '__pending__' : savedSketches[0]?.id ?? ''
  );
  const [uploadedImage, setUploadedImage] = useState<{ title: string; dataUrl: string } | null>(null);
  const [engineMode, setEngineMode] = useState<'structural_demo' | 'gemini'>('structural_demo');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeRun, setActiveRun] = useState<MatchSearchRun | null>(searchHistory[0] ?? null);

  // Filters & Sorting
  const [minScore, setMinScore] = useState<number>(0);
  const [genderFilter, setGenderFilter] = useState<string>('all');
  const [facialHairFilter, setFacialHairFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'score_desc' | 'score_asc' | 'code_asc'>('score_desc');

  // Lead logging state
  const [loggedIds, setLoggedIds] = useState<Record<string, boolean>>({});
  const [leadNotice, setLeadNotice] = useState<string | null>(null);

  // Comparison visualization state
  const [compareCandidate, setCompareCandidate] = useState<MatchCandidate | null>(null);
  const [compareMode, setCompareMode] = useState<'side_by_side' | 'split_wipe'>('side_by_side');
  const [wipePercent, setWipePercent] = useState<number>(50);

  const hiddenSvgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (pendingQuerySketch) {
      setSelectedSketchId('__pending__');
    } else if (!selectedSketchId && savedSketches.length > 0) {
      setSelectedSketchId(savedSketches[0].id);
    }
  }, [pendingQuerySketch, savedSketches, selectedSketchId]);

  const activeSavedSketch = useMemo(
    () => savedSketches.find((s) => s.id === selectedSketchId) ?? null,
    [savedSketches, selectedSketchId]
  );

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2.5 * 1024 * 1024) {
      setError('Uploaded sketch image must be under 2.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setUploadedImage({ title: file.name, dataUrl: reader.result });
        setSelectedSketchId('__upload__');
        setError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const getQueryPreviewDataUrl = async (): Promise<{
    title: string;
    dataUrl: string;
    config: SketchConfig | null;
    sketchId: string | null;
  }> => {
    if (selectedSketchId === '__upload__' && uploadedImage) {
      return {
        title: uploadedImage.title,
        dataUrl: uploadedImage.dataUrl,
        config: null,
        sketchId: null,
      };
    }
    if (selectedSketchId === '__pending__' && pendingQuerySketch) {
      return {
        title: pendingQuerySketch.title,
        dataUrl: pendingQuerySketch.dataUrl,
        config: pendingQuerySketch.config,
        sketchId: pendingQuerySketch.sketchId ?? null,
      };
    }
    if (activeSavedSketch) {
      let dataUrl = activeSavedSketch.thumbnailDataUrl;
      if (!dataUrl && hiddenSvgRef.current) {
        dataUrl = await renderSketchToPngDataUrl(hiddenSvgRef.current);
      }
      return {
        title: activeSavedSketch.title,
        dataUrl,
        config: activeSavedSketch.config,
        sketchId: activeSavedSketch.id,
      };
    }
    throw new Error('Select a composite sketch or upload an image first.');
  };

  const handleRunSearch = async () => {
    setError(null);
    setLeadNotice(null);
    setRunning(true);
    try {
      const q = await getQueryPreviewDataUrl();
      const res = await api.request<{ searchRun: MatchSearchRun }>('/api/match', {
        method: 'POST',
        body: JSON.stringify({
          investigationId: activeInvestigationId,
          sketchId: q.sketchId,
          sketchTitle: q.title,
          sketchDataUrl: q.dataUrl,
          sketchConfig: q.config,
          mode: engineMode,
        }),
      });
      setActiveRun(res.searchRun);
      onSearchCompleted(res.searchRun);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Similarity search failed.');
    } finally {
      setRunning(false);
    }
  };

  const handleLogLead = async (candidate: MatchCandidate) => {
    if (!activeRun) return;
    setError(null);
    try {
      await api.request('/api/leads', {
        method: 'POST',
        body: JSON.stringify({
          investigationId: activeInvestigationId,
          searchRunId: activeRun.id,
          referenceId: candidate.referenceId,
          recordCode: candidate.recordCode,
          similarityScore: candidate.similarityScore,
          reviewerNotes: `Logged from ${activeRun.methodUsed}. ${candidate.alignmentNotes}`,
        }),
      });
      setLoggedIds((prev) => ({ ...prev, [candidate.referenceId]: true }));
      setLeadNotice(`Recorded ${candidate.recordCode} as an investigative lead pending examiner review.`);
      onLeadRecorded();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to log lead.');
    }
  };

  const filteredResults = useMemo(() => {
    const base = activeRun?.results ?? [];
    const filtered = base.filter((c) => {
      if (c.similarityScore < minScore) return false;
      if (genderFilter !== 'all' && c.genderPresentation.toLowerCase() !== genderFilter) return false;
      if (facialHairFilter === 'with_facial_hair' && c.traits.facialHair === 'none') return false;
      if (facialHairFilter === 'clean_shaven' && c.traits.facialHair !== 'none') return false;
      return true;
    });
    return [...filtered].sort((a, b) => {
      if (sortBy === 'score_asc') return a.similarityScore - b.similarityScore;
      if (sortBy === 'code_asc') return a.recordCode.localeCompare(b.recordCode);
      return b.similarityScore - a.similarityScore;
    });
  }, [activeRun, minScore, genderFilter, facialHairFilter, sortBy]);

  const queryThumbnail =
    selectedSketchId === '__upload__' && uploadedImage
      ? uploadedImage.dataUrl
      : selectedSketchId === '__pending__' && pendingQuerySketch
        ? pendingQuerySketch.dataUrl
        : activeSavedSketch?.thumbnailDataUrl ?? '';

  return (
    <div className="space-y-6">
      {/* Uncertainty & Non-Identification Safeguard Banner */}
      <div className="rounded-xl border border-amber-500/35 bg-amber-950/20 px-5 py-3.5 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
        <div className="text-xs sm:text-sm text-amber-100/90 leading-relaxed">
          <span className="font-semibold text-white">Non-Identification Safeguard:</span> Visual
          similarity scores measure structural correspondence against synthetic or authorized
          demonstration profiles. A high percentage score is <span className="underline">not</span>{' '}
          proof of identity and must never be used to automatically accuse or identify an individual
          without trained human forensic review.
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Query Configuration Panel */}
        <div className="lg:col-span-4 rounded-xl border border-slate-800/80 bg-[#0B1222]/85 p-5 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-white">Composite Query Input</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Select a saved studio sketch or upload an authorized composite image
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Target Investigation
            </label>
            <select
              value={activeInvestigationId}
              onChange={(e) => onChangeInvestigation(e.target.value)}
              className="w-full rounded-lg border border-slate-800 bg-[#060B16] px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
            >
              {investigations.map((inv) => (
                <option key={inv.id} value={inv.id}>
                  {inv.caseCode} · {inv.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Select Composite Source
            </label>
            <select
              value={selectedSketchId}
              onChange={(e) => setSelectedSketchId(e.target.value)}
              className="w-full rounded-lg border border-slate-800 bg-[#060B16] px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
            >
              {pendingQuerySketch && (
                <option value="__pending__">Studio Active: {pendingQuerySketch.title}</option>
              )}
              {uploadedImage && (
                <option value="__upload__">Uploaded Image: {uploadedImage.title}</option>
              )}
              {savedSketches.map((sk) => (
                <option key={sk.id} value={sk.id}>
                  {sk.title} ({sk.id})
                </option>
              ))}
            </select>
          </div>

          {/* Preview Box */}
          <div className="rounded-lg border border-slate-800 bg-[#060B16] p-3 flex flex-col items-center">
            {selectedSketchId === '__upload__' && uploadedImage ? (
              <img
                src={uploadedImage.dataUrl}
                alt="Uploaded composite preview"
                referrerPolicy="no-referrer"
                className="w-48 h-56 object-contain rounded"
              />
            ) : selectedSketchId === '__pending__' && pendingQuerySketch ? (
              <SketchCanvasSvg config={pendingQuerySketch.config} className="w-48 h-56" />
            ) : activeSavedSketch ? (
              <SketchCanvasSvg
                config={activeSavedSketch.config}
                svgRef={hiddenSvgRef}
                className="w-48 h-56"
              />
            ) : (
              <div className="w-48 h-56 flex items-center justify-center text-xs text-slate-500">
                No composite selected
              </div>
            )}
          </div>

          {/* Upload External Sketch */}
          <label className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-slate-700 hover:border-blue-500/60 bg-[#070C19] px-3 py-2.5 text-xs font-medium text-slate-300 cursor-pointer transition-colors">
            <Upload className="w-4 h-4 text-blue-400" />
            Upload External Composite PNG/JPG
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleFileUpload} className="hidden" />
          </label>

          {/* Matching Engine Selection */}
          <div className="space-y-2 border-t border-slate-800 pt-4">
            <label className="block text-xs font-medium text-slate-300">
              Comparison Method
            </label>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setEngineMode('structural_demo')}
                className={`w-full text-left rounded-lg border p-3 transition-colors ${
                  engineMode === 'structural_demo'
                    ? 'border-blue-500 bg-blue-600/15 text-white'
                    : 'border-slate-800 bg-[#070C19] text-slate-300'
                }`}
              >
                <div className="text-xs font-semibold">
                  Structural Feature Demo Matcher
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Deterministic weighted trait alignment across synthetic profiles (instant baseline)
                </div>
              </button>

              <button
                type="button"
                onClick={() => setEngineMode('gemini')}
                className={`w-full text-left rounded-lg border p-3 transition-colors ${
                  engineMode === 'gemini'
                    ? 'border-blue-500 bg-blue-600/15 text-white'
                    : 'border-slate-800 bg-[#070C19] text-slate-300'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <Sparkles className="w-3.5 h-3.5 text-blue-400" />
                  Gemini Multimodal Visual Comparison
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Compares composite image directly against synthetic reference portraits via server-side Gemini API
                </div>
              </button>
            </div>
          </div>

          <button
            type="button"
            disabled={running}
            onClick={handleRunSearch}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-60 px-4 py-2.5 text-sm font-medium text-white transition-colors"
          >
            <Search className="w-4 h-4" />
            {running ? 'Comparing Against Registry...' : 'Run Similarity Search'}
          </button>

          {error && (
            <div className="rounded-lg border border-red-500/40 bg-red-950/40 p-3 text-xs text-red-200">
              {error}
            </div>
          )}
        </div>

        {/* Right Ranked Candidate Results */}
        <div className="lg:col-span-8 space-y-5">
          {/* Filter & Sort Controls */}
          <div className="rounded-xl border border-slate-800/80 bg-[#0B1222]/85 p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
              <SlidersHorizontal className="w-4 h-4 text-blue-400" />
              <span>Filter & Rank Leads</span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-xs text-slate-300">
                <span>Min Score:</span>
                <input
                  type="range"
                  min={0}
                  max={85}
                  step={5}
                  value={minScore}
                  onChange={(e) => setMinScore(Number(e.target.value))}
                  className="w-24 accent-blue-500"
                />
                <span className="font-mono tabular-nums text-blue-300 w-9">{minScore}%</span>
              </label>

              <select
                value={genderFilter}
                onChange={(e) => setGenderFilter(e.target.value)}
                className="rounded-lg border border-slate-800 bg-[#060B16] px-2.5 py-1.5 text-xs text-slate-200"
              >
                <option value="all">All Presentations</option>
                <option value="masculine">Masculine</option>
                <option value="feminine">Feminine</option>
              </select>

              <select
                value={facialHairFilter}
                onChange={(e) => setFacialHairFilter(e.target.value)}
                className="rounded-lg border border-slate-800 bg-[#060B16] px-2.5 py-1.5 text-xs text-slate-200"
              >
                <option value="all">Any Facial Hair</option>
                <option value="with_facial_hair">With Facial Hair</option>
                <option value="clean_shaven">Clean Shaven</option>
              </select>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'score_desc' | 'score_asc' | 'code_asc')}
                className="rounded-lg border border-slate-800 bg-[#060B16] px-2.5 py-1.5 text-xs text-slate-200"
              >
                <option value="score_desc">Highest Similarity</option>
                <option value="score_asc">Lowest Similarity</option>
                <option value="code_asc">Record ID (A-Z)</option>
              </select>
            </div>
          </div>

          {leadNotice && (
            <div className="rounded-lg border border-blue-500/40 bg-blue-950/30 px-4 py-2.5 text-xs text-blue-200">
              {leadNotice}
            </div>
          )}

          {/* Active Search Metadata */}
          {activeRun ? (
            <div className="rounded-xl border border-slate-800/80 bg-[#0B1222]/85 p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-4">
                <div>
                  <h3 className="text-base font-semibold text-white">{activeRun.sketchTitle}</h3>
                  <p className="text-xs text-slate-400 mt-1">
                    {activeRun.methodUsed} · Search ID{' '}
                    <span className="font-mono text-slate-300">{activeRun.id}</span> ·{' '}
                    {filteredResults.length} candidates displayed
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-400">
                  {new Date(activeRun.createdAt).toLocaleString()}
                </span>
              </div>

              <p className="text-xs text-slate-400 leading-relaxed">{activeRun.aiNotice}</p>

              {filteredResults.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  No candidate profiles meet the active filter thresholds. Lower the minimum score
                  slider to inspect additional records.
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredResults.map((cand, index) => (
                    <div
                      key={cand.referenceId}
                      className="rounded-lg border border-slate-800 bg-[#070C19]/90 p-4 flex flex-col sm:flex-row gap-4 items-start"
                    >
                      <div className="w-24 h-24 rounded-lg overflow-hidden border border-slate-700 bg-slate-900 shrink-0">
                        <img
                          src={cand.imageUrl}
                          alt={cand.subjectLabel}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <div>
                            <span className="text-xs font-mono text-blue-400 mr-2">
                              #{index + 1} · {cand.recordCode}
                            </span>
                            <span className="text-sm font-semibold text-white">
                              {cand.subjectLabel}
                            </span>
                          </div>
                          <div className="text-lg font-semibold font-mono tabular-nums text-blue-300">
                            {cand.similarityScore.toFixed(1)}% visual match
                          </div>
                        </div>

                        <div className="mt-1 text-xs text-slate-400">
                          Age {cand.ageRange} · {cand.genderPresentation} ·{' '}
                          {cand.sourceType === 'synthetic'
                            ? 'Synthetic Demo Profile'
                            : 'Authorized Upload'}
                        </div>

                        <p className="mt-2 text-xs text-slate-300 leading-relaxed">
                          {cand.alignmentNotes}
                        </p>

                        {/* Sub-score metrics */}
                        <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                          <div className="rounded bg-[#0B1222] px-2.5 py-1.5 border border-slate-800/80">
                            <span className="text-slate-400">Structure: </span>
                            <span className="font-mono tabular-nums text-slate-200">
                              {cand.breakdown.structure}%
                            </span>
                          </div>
                          <div className="rounded bg-[#0B1222] px-2.5 py-1.5 border border-slate-800/80">
                            <span className="text-slate-400">Upper Face: </span>
                            <span className="font-mono tabular-nums text-slate-200">
                              {cand.breakdown.upperFace}%
                            </span>
                          </div>
                          <div className="rounded bg-[#0B1222] px-2.5 py-1.5 border border-slate-800/80">
                            <span className="text-slate-400">Mid Face: </span>
                            <span className="font-mono tabular-nums text-slate-200">
                              {cand.breakdown.midFace}%
                            </span>
                          </div>
                          <div className="rounded bg-[#0B1222] px-2.5 py-1.5 border border-slate-800/80">
                            <span className="text-slate-400">Lower/Hair: </span>
                            <span className="font-mono tabular-nums text-slate-200">
                              {cand.breakdown.lowerFaceAndHair}%
                            </span>
                          </div>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setCompareCandidate(cand)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 hover:border-blue-500/50 bg-[#0B1222] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors"
                          >
                            <Columns2 className="w-3.5 h-3.5 text-blue-400" />
                            Compare Side-by-Side
                          </button>

                          <button
                            type="button"
                            disabled={loggedIds[cand.referenceId]}
                            onClick={() => handleLogLead(cand)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-500/40 bg-blue-600/20 hover:bg-blue-600/30 disabled:opacity-50 px-3 py-1.5 text-xs font-medium text-blue-200 transition-colors"
                          >
                            <BookmarkCheck className="w-3.5 h-3.5" />
                            {loggedIds[cand.referenceId]
                              ? 'Lead Recorded'
                              : 'Log as Investigative Lead'}
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-slate-800/80 bg-[#0B1222]/85 p-10 text-center text-sm text-slate-400">
              Select a composite sketch and click <span className="text-white">Run Similarity Search</span> to compare against the reference database.
            </div>
          )}

          {/* Recent Search History */}
          {searchHistory.length > 0 && (
            <div className="rounded-xl border border-slate-800/80 bg-[#0B1222]/85 p-5">
              <h3 className="text-sm font-semibold text-white mb-3">Recent Search History</h3>
              <div className="divide-y divide-slate-800/70">
                {searchHistory.slice(0, 6).map((run) => (
                  <button
                    key={run.id}
                    type="button"
                    onClick={() => setActiveRun(run)}
                    className={`w-full text-left py-2.5 px-2 flex items-center justify-between gap-3 rounded transition-colors ${
                      activeRun?.id === run.id ? 'bg-blue-600/15' : 'hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-200 truncate">
                        {run.sketchTitle}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">{run.methodUsed}</div>
                    </div>
                    <span className="font-mono tabular-nums text-[11px] text-slate-400 shrink-0">
                      {new Date(run.createdAt).toLocaleDateString()}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Side-by-Side / Split-Wipe Forensic Comparator Modal */}
      {compareCandidate && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-3xl rounded-xl border border-slate-700 bg-[#0B1222] p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-semibold text-white">
                  Visual Forensic Comparison · {compareCandidate.recordCode}
                </h3>
                <p className="text-xs text-slate-400">
                  {compareCandidate.similarityScore.toFixed(1)}% visual correspondence (investigative review only)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCompareCandidate(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-4">
              <div className="inline-flex rounded-lg border border-slate-800 bg-[#060B16] p-0.5">
                <button
                  type="button"
                  onClick={() => setCompareMode('side_by_side')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                    compareMode === 'side_by_side' ? 'bg-blue-600 text-white' : 'text-slate-400'
                  }`}
                >
                  Side-by-Side View
                </button>
                <button
                  type="button"
                  onClick={() => setCompareMode('split_wipe')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                    compareMode === 'split_wipe' ? 'bg-blue-600 text-white' : 'text-slate-400'
                  }`}
                >
                  Split Wipe Overlay
                </button>
              </div>

              {compareMode === 'split_wipe' && (
                <label className="flex items-center gap-2 text-xs text-slate-300">
                  <span>Split:</span>
                  <input
                    type="range"
                    min={10}
                    max={90}
                    value={wipePercent}
                    onChange={(e) => setWipePercent(Number(e.target.value))}
                    className="w-32 accent-blue-500"
                  />
                  <span className="font-mono tabular-nums text-blue-300">{wipePercent}%</span>
                </label>
              )}
            </div>

            {compareMode === 'side_by_side' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-lg border border-slate-800 bg-[#060B16] p-3 text-center">
                  <div className="text-xs font-medium text-slate-300 mb-2">Witness Composite</div>
                  {queryThumbnail ? (
                    <img
                      src={queryThumbnail}
                      alt="Composite query"
                      referrerPolicy="no-referrer"
                      className="w-full h-64 object-contain rounded mx-auto"
                    />
                  ) : pendingQuerySketch ? (
                    <SketchCanvasSvg config={pendingQuerySketch.config} className="w-full h-64" />
                  ) : activeSavedSketch ? (
                    <SketchCanvasSvg config={activeSavedSketch.config} className="w-full h-64" />
                  ) : null}
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#060B16] p-3 text-center">
                  <div className="text-xs font-medium text-slate-300 mb-2">
                    {compareCandidate.recordCode} · {compareCandidate.subjectLabel}
                  </div>
                  <img
                    src={compareCandidate.imageUrl}
                    alt={compareCandidate.subjectLabel}
                    referrerPolicy="no-referrer"
                    className="w-full h-64 object-cover rounded mx-auto"
                  />
                </div>
              </div>
            ) : (
              <div className="relative w-full max-w-md h-80 mx-auto rounded-lg overflow-hidden border border-slate-700 bg-[#060B16]">
                <img
                  src={compareCandidate.imageUrl}
                  alt={compareCandidate.subjectLabel}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover"
                />
                <div
                  className="absolute inset-0 overflow-hidden bg-slate-100"
                  style={{ clipPath: `inset(0 ${100 - wipePercent}% 0 0)` }}
                >
                  {queryThumbnail ? (
                    <img
                      src={queryThumbnail}
                      alt="Composite query overlay"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain"
                    />
                  ) : activeSavedSketch ? (
                    <SketchCanvasSvg config={activeSavedSketch.config} className="w-full h-full" />
                  ) : null}
                </div>
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-blue-400 pointer-events-none"
                  style={{ left: `${wipePercent}%` }}
                />
              </div>
            )}

            <div className="rounded-lg border border-slate-800 bg-[#060B16] p-3 text-xs text-slate-300">
              <span className="font-semibold text-white">Examiner Comparison Note: </span>
              {compareCandidate.alignmentNotes}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
