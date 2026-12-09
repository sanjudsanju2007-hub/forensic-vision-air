import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Download,
  Eye,
  EyeOff,
  Grid,
  Redo2,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Trash2,
  Undo2,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import {
  createDefaultSketchConfig,
  EAR_OPTIONS,
  EYE_COLORS,
  EYE_OPTIONS,
  EYEBROW_OPTIONS,
  FACE_SHAPES,
  FACIAL_HAIR_OPTIONS,
  HAIR_COLORS,
  HAIR_OPTIONS,
  LAYER_LABELS,
  MOUTH_OPTIONS,
  NOSE_OPTIONS,
  SKIN_TONES,
} from '../lib/facialCatalog.ts';
import type { FeatureLayerKey, Investigation, SavedSketch, SketchConfig } from '../types.ts';
import { renderSketchToPngDataUrl, SketchCanvasSvg } from './SketchCanvasSvg.tsx';

interface SketchBuilderProps {
  investigations: Investigation[];
  activeInvestigationId: string;
  onChangeInvestigation: (id: string) => void;
  savedSketches: SavedSketch[];
  initialSketch?: SavedSketch | null;
  onSketchSaved: (sketch: SavedSketch) => void;
  onSendToMatching: (payload: {
    title: string;
    config: SketchConfig;
    dataUrl: string;
    investigationId: string;
    sketchId?: string | null;
  }) => void;
}

type PaletteCategory = FeatureLayerKey | 'tones';

const CATEGORY_TABS: Array<{ id: PaletteCategory; label: string }> = [
  { id: 'faceShape', label: 'Face Shape' },
  { id: 'eyes', label: 'Eyes' },
  { id: 'eyebrows', label: 'Eyebrows' },
  { id: 'nose', label: 'Nose' },
  { id: 'mouth', label: 'Lips & Mouth' },
  { id: 'ears', label: 'Ears' },
  { id: 'hair', label: 'Hair' },
  { id: 'facialHair', label: 'Facial Hair' },
  { id: 'tones', label: 'Skin & Colors' },
];

export const SketchBuilder: React.FC<SketchBuilderProps> = ({
  investigations,
  activeInvestigationId,
  onChangeInvestigation,
  savedSketches,
  initialSketch,
  onSketchSaved,
  onSendToMatching,
}) => {
  const [config, setConfig] = useState<SketchConfig>(() =>
    initialSketch ? structuredClone(initialSketch.config) : createDefaultSketchConfig()
  );
  const [history, setHistory] = useState<SketchConfig[]>([]);
  const [redoStack, setRedoStack] = useState<SketchConfig[]>([]);
  const [activeCategory, setActiveCategory] = useState<PaletteCategory>('faceShape');
  const [selectedLayer, setSelectedLayer] = useState<FeatureLayerKey>('faceShape');

  const [sketchTitle, setSketchTitle] = useState(
    initialSketch ? `${initialSketch.title} (Rev)` : 'Witness Composite Draft'
  );
  const [sketchNotes, setSketchNotes] = useState(initialSketch?.notes ?? '');
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [witnessPrompt, setWitnessPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiSuggestion, setAiSuggestion] = useState<{
    reasoning: string;
    provider: string;
    patch: Partial<SketchConfig>;
  } | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (initialSketch) {
      setConfig(structuredClone(initialSketch.config));
      setSketchTitle(initialSketch.title);
      setSketchNotes(initialSketch.notes);
      setHistory([]);
      setRedoStack([]);
    }
  }, [initialSketch]);

  const commitConfig = useCallback((updater: (prev: SketchConfig) => SketchConfig) => {
    setConfig((prev) => {
      const next = updater(prev);
      setHistory((h) => [...h.slice(-29), prev]);
      setRedoStack([]);
      return next;
    });
  }, []);

  const handleUndo = useCallback(() => {
    setHistory((h) => {
      if (h.length === 0) return h;
      const previous = h[h.length - 1];
      setConfig((curr) => {
        setRedoStack((r) => [...r, curr]);
        return previous;
      });
      return h.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setRedoStack((r) => {
      if (r.length === 0) return r;
      const next = r[r.length - 1];
      setConfig((curr) => {
        setHistory((h) => [...h, curr]);
        return next;
      });
      return r.slice(0, -1);
    });
  }, []);

  const handleReset = () => {
    commitConfig(() => createDefaultSketchConfig());
    setStatusMessage('Reset composite canvas to neutral baseline.');
  };

  const handleDeleteSelectedLayer = () => {
    if (selectedLayer === 'faceShape') {
      setErrorMessage('Base cranial contour cannot be deleted; hide or swap its shape instead.');
      return;
    }
    setErrorMessage(null);
    commitConfig((prev) => {
      if (selectedLayer === 'facialHair') {
        return { ...prev, facialHair: 'none' };
      }
      if (selectedLayer === 'hair') {
        return { ...prev, hair: 'bald-shaved' };
      }
      return {
        ...prev,
        transforms: {
          ...prev.transforms,
          [selectedLayer]: {
            ...prev.transforms[selectedLayer],
            visible: false,
          },
        },
      };
    });
    setStatusMessage(`Cleared ${LAYER_LABELS[selectedLayer]} layer.`);
  };

  const applyFeatureOption = (category: FeatureLayerKey, optionId: string) => {
    setErrorMessage(null);
    setSelectedLayer(category);
    commitConfig((prev) => ({
      ...prev,
      [category]: optionId,
      transforms: {
        ...prev.transforms,
        [category]: {
          ...prev.transforms[category],
          visible: true,
        },
      },
    }));
  };

  const updateLayerTransform = (
    layer: FeatureLayerKey,
    patch: Partial<SketchConfig['transforms'][FeatureLayerKey]>
  ) => {
    setConfig((prev) => ({
      ...prev,
      transforms: {
        ...prev.transforms,
        [layer]: {
          ...prev.transforms[layer],
          ...patch,
        },
      },
    }));
  };

  const moveLayerOrder = (layer: FeatureLayerKey, direction: 'up' | 'down') => {
    commitConfig((prev) => {
      const idx = prev.layerOrder.indexOf(layer);
      if (idx === -1) return prev;
      const targetIdx = direction === 'up' ? idx + 1 : idx - 1;
      if (targetIdx < 0 || targetIdx >= prev.layerOrder.length) return prev;
      const nextOrder = [...prev.layerOrder];
      const [item] = nextOrder.splice(idx, 1);
      nextOrder.splice(targetIdx, 0, item);
      return { ...prev, layerOrder: nextOrder };
    });
  };

  const handleDownloadPng = async () => {
    if (!svgRef.current) return;
    try {
      const dataUrl = await renderSketchToPngDataUrl(svgRef.current);
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `${sketchTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'composite-sketch'}.png`;
      link.click();
      setStatusMessage('Exported high-resolution PNG composite.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to export PNG.');
    }
  };

  const handleSaveToInvestigation = async () => {
    if (!activeInvestigationId) {
      setErrorMessage('Select an investigation case before saving.');
      return;
    }
    if (!sketchTitle.trim()) {
      setErrorMessage('Provide a sketch title.');
      return;
    }
    setErrorMessage(null);
    setStatusMessage(null);
    setSaving(true);
    try {
      const thumb = svgRef.current ? await renderSketchToPngDataUrl(svgRef.current) : '';
      const res = await api.request<{ sketch: SavedSketch }>('/api/sketches', {
        method: 'POST',
        body: JSON.stringify({
          investigationId: activeInvestigationId,
          title: sketchTitle.trim(),
          notes: sketchNotes.trim(),
          config,
          thumbnailDataUrl: thumb,
        }),
      });
      onSketchSaved(res.sketch);
      setStatusMessage(`Saved "${res.sketch.title}" to investigation record.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to save sketch.');
    } finally {
      setSaving(false);
    }
  };

  const handleRunMatching = async () => {
    if (!svgRef.current) return;
    try {
      const dataUrl = await renderSketchToPngDataUrl(svgRef.current);
      onSendToMatching({
        title: sketchTitle.trim() || 'Live Studio Composite',
        config,
        dataUrl,
        investigationId: activeInvestigationId,
        sketchId: null,
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to prepare composite for matching.');
    }
  };

  const handleSuggestFeatures = async () => {
    setErrorMessage(null);
    setAiLoading(true);
    try {
      const res = await api.request<{
        faceShape: string;
        eyes: string;
        eyebrows: string;
        nose: string;
        mouth: string;
        ears: string;
        hair: string;
        facialHair: string;
        skinTone: string;
        hairColor: string;
        eyeColor: string;
        reasoning: string;
        provider: string;
      }>('/api/ai/suggest-features', {
        method: 'POST',
        body: JSON.stringify({ description: witnessPrompt }),
      });
      setAiSuggestion({
        reasoning: res.reasoning,
        provider: res.provider,
        patch: {
          faceShape: res.faceShape,
          eyes: res.eyes,
          eyebrows: res.eyebrows,
          nose: res.nose,
          mouth: res.mouth,
          ears: res.ears,
          hair: res.hair,
          facialHair: res.facialHair,
          skinTone: res.skinTone,
          hairColor: res.hairColor,
          eyeColor: res.eyeColor,
        },
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'AI suggestion request failed.');
    } finally {
      setAiLoading(false);
    }
  };

  const applyAiSuggestion = () => {
    if (!aiSuggestion) return;
    commitConfig((prev) => ({
      ...prev,
      ...aiSuggestion.patch,
    }));
    setStatusMessage('Applied AI-suggested facial feature baseline to canvas.');
  };

  const getOptionsForCategory = (cat: FeatureLayerKey) => {
    switch (cat) {
      case 'faceShape':
        return FACE_SHAPES;
      case 'eyes':
        return EYE_OPTIONS;
      case 'eyebrows':
        return EYEBROW_OPTIONS;
      case 'nose':
        return NOSE_OPTIONS;
      case 'mouth':
        return MOUTH_OPTIONS;
      case 'ears':
        return EAR_OPTIONS;
      case 'hair':
        return HAIR_OPTIONS;
      case 'facialHair':
        return FACIAL_HAIR_OPTIONS;
    }
  };

  const activeTransform = config.transforms[selectedLayer];

  return (
    <div className="space-y-5">
      {/* Studio Top Toolbar */}
      <div className="rounded-xl border border-slate-800/80 bg-[#0B1222]/85 backdrop-blur-md px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleUndo}
            disabled={history.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#070C19] hover:bg-slate-800 disabled:opacity-40 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors"
          >
            <Undo2 className="w-3.5 h-3.5" />
            Undo
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#070C19] hover:bg-slate-800 disabled:opacity-40 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors"
          >
            <Redo2 className="w-3.5 h-3.5" />
            Redo
          </button>
          <button
            type="button"
            onClick={handleDeleteSelectedLayer}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#070C19] hover:border-red-500/50 hover:text-red-300 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete Layer
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#070C19] hover:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>

          <button
            type="button"
            onClick={() => setConfig((p) => ({ ...p, showGuidelines: !p.showGuidelines }))}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              config.showGuidelines
                ? 'border-blue-500/60 bg-blue-600/20 text-blue-200'
                : 'border-slate-700/80 bg-[#070C19] text-slate-300'
            }`}
          >
            <Grid className="w-3.5 h-3.5" />
            Guidelines
          </button>

          <div className="inline-flex rounded-lg border border-slate-700/80 bg-[#070C19] p-0.5">
            <button
              type="button"
              onClick={() => setConfig((p) => ({ ...p, sketchMode: 'graphite' }))}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                config.sketchMode === 'graphite'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Graphite Sketch
            </button>
            <button
              type="button"
              onClick={() => setConfig((p) => ({ ...p, sketchMode: 'tinted' }))}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                config.sketchMode === 'tinted'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Tinted Composite
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadPng}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#070C19] hover:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-100 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Download PNG
          </button>
          <button
            type="button"
            onClick={handleSaveToInvestigation}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-500/50 bg-blue-600/20 hover:bg-blue-600/30 px-3 py-1.5 text-xs font-medium text-blue-200 transition-colors"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Save Sketch'}
          </button>
          <button
            type="button"
            onClick={handleRunMatching}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 px-3.5 py-1.5 text-xs font-medium text-white transition-colors"
          >
            <Search className="w-3.5 h-3.5" />
            Match Against Database
          </button>
        </div>
      </div>

      {(statusMessage || errorMessage) && (
        <div
          className={`rounded-lg border px-4 py-2.5 text-xs flex items-center justify-between ${
            errorMessage
              ? 'border-red-500/40 bg-red-950/40 text-red-200'
              : 'border-blue-500/40 bg-blue-950/40 text-blue-200'
          }`}
        >
          <span>{errorMessage || statusMessage}</span>
          <button
            type="button"
            onClick={() => {
              setErrorMessage(null);
              setStatusMessage(null);
            }}
            className="text-slate-400 hover:text-white ml-4"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main 3-Column Studio */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left Feature Palette (Drag & Drop or Click) */}
        <div className="xl:col-span-4 rounded-xl border border-slate-800/80 bg-[#0B1222]/85 p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">Facial Feature Palette</h2>
            <span className="text-[11px] text-slate-400">Drag onto canvas or click</span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {CATEGORY_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveCategory(tab.id);
                  if (tab.id !== 'tones') setSelectedLayer(tab.id);
                }}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  activeCategory === tab.id
                    ? 'bg-blue-600 text-white'
                    : 'bg-[#070C19] text-slate-400 hover:text-slate-200 border border-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeCategory === 'tones' ? (
            <div className="space-y-5 pt-1">
              <div>
                <p className="text-xs font-medium text-slate-300 mb-2">Skin Tone / Value</p>
                <div className="grid grid-cols-2 gap-2">
                  {SKIN_TONES.map((tone) => (
                    <button
                      key={tone.id}
                      type="button"
                      onClick={() => commitConfig((p) => ({ ...p, skinTone: tone.id }))}
                      className={`flex items-center gap-2.5 rounded-lg border p-2 text-left text-xs transition-colors ${
                        config.skinTone === tone.id
                          ? 'border-blue-500 bg-blue-950/40 text-white'
                          : 'border-slate-800 bg-[#070C19] text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <span
                        className="w-5 h-5 rounded border border-white/20 shrink-0"
                        style={{ backgroundColor: tone.hex }}
                      />
                      <span className="truncate">{tone.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-slate-300 mb-2">Hair & Brow Tone</p>
                <div className="grid grid-cols-2 gap-2">
                  {HAIR_COLORS.map((hc) => (
                    <button
                      key={hc.id}
                      type="button"
                      onClick={() => commitConfig((p) => ({ ...p, hairColor: hc.id }))}
                      className={`flex items-center gap-2.5 rounded-lg border p-2 text-left text-xs transition-colors ${
                        config.hairColor === hc.id
                          ? 'border-blue-500 bg-blue-950/40 text-white'
                          : 'border-slate-800 bg-[#070C19] text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <span
                        className="w-5 h-5 rounded border border-white/20 shrink-0"
                        style={{ backgroundColor: hc.hex }}
                      />
                      <span className="truncate">{hc.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-slate-300 mb-2">Iris Shade (Tinted Mode)</p>
                <div className="grid grid-cols-2 gap-2">
                  {EYE_COLORS.map((ec) => (
                    <button
                      key={ec.id}
                      type="button"
                      onClick={() => commitConfig((p) => ({ ...p, eyeColor: ec.id }))}
                      className={`flex items-center gap-2.5 rounded-lg border p-2 text-left text-xs transition-colors ${
                        config.eyeColor === ec.id
                          ? 'border-blue-500 bg-blue-950/40 text-white'
                          : 'border-slate-800 bg-[#070C19] text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <span
                        className="w-5 h-5 rounded border border-white/20 shrink-0"
                        style={{ backgroundColor: ec.hex }}
                      />
                      <span className="truncate">{ec.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[380px] overflow-y-auto pr-1">
              {getOptionsForCategory(activeCategory).map((opt) => {
                const isSelected = config[activeCategory] === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData(
                        'application/forensic-feature',
                        JSON.stringify({ category: activeCategory, optionId: opt.id })
                      );
                    }}
                    onClick={() => applyFeatureOption(activeCategory, opt.id)}
                    className={`rounded-lg border p-3 text-left transition-colors cursor-grab active:cursor-grabbing ${
                      isSelected
                        ? 'border-blue-500 bg-blue-600/15 text-white'
                        : 'border-slate-800 bg-[#070C19] text-slate-300 hover:border-slate-700 hover:bg-[#0D162B]'
                    }`}
                  >
                    <div className="text-xs font-semibold">{opt.label}</div>
                    <div className="mt-1 text-[11px] text-slate-400 leading-snug">
                      {opt.descriptor}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* AI-Assisted Feature Suggestions */}
          <div className="border-t border-slate-800 pt-4 space-y-2.5">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-blue-400" />
              <h3 className="text-xs font-semibold text-white">AI Witness Feature Assistant</h3>
            </div>
            <textarea
              rows={3}
              value={witnessPrompt}
              onChange={(e) => setWitnessPrompt(e.target.value)}
              placeholder="Describe witness observations (e.g., 'Adult male, square jaw, shaved head, thick furrowed eyebrows, full salt-and-pepper beard, broad nose')"
              className="w-full rounded-lg border border-slate-800 bg-[#060B16] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:border-blue-500 focus:outline-none"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={aiLoading || witnessPrompt.trim().length < 8}
                onClick={handleSuggestFeatures}
                className="flex-1 rounded-lg bg-blue-600/25 border border-blue-500/40 hover:bg-blue-600/35 disabled:opacity-50 px-3 py-1.5 text-xs font-medium text-blue-200 transition-colors"
              >
                {aiLoading ? 'Analyzing Description...' : 'Suggest Features'}
              </button>
              {aiSuggestion && (
                <button
                  type="button"
                  onClick={applyAiSuggestion}
                  className="rounded-lg bg-blue-600 hover:bg-blue-500 px-3 py-1.5 text-xs font-medium text-white transition-colors"
                >
                  Apply to Canvas
                </button>
              )}
            </div>
            {aiSuggestion && (
              <div className="rounded-lg border border-slate-800 bg-[#070C19] p-2.5 text-[11px] text-slate-300 space-y-1">
                <div className="font-medium text-blue-300">{aiSuggestion.provider}</div>
                <p className="text-slate-400 leading-relaxed">{aiSuggestion.reasoning}</p>
              </div>
            )}
          </div>
        </div>

        {/* Center Live Composite Canvas */}
        <div className="xl:col-span-4 rounded-xl border border-slate-800/80 bg-[#0B1222]/85 p-4 flex flex-col items-center">
          <div className="w-full flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-semibold text-white">Live Composite Viewport</h2>
              <p className="text-[11px] text-slate-400">
                Active layer: <span className="text-blue-300">{LAYER_LABELS[selectedLayer]}</span> · Drag features to adjust
              </p>
            </div>
          </div>

          <div className="w-full max-w-[360px] aspect-[400/460]">
            <SketchCanvasSvg
              config={config}
              selectedLayer={selectedLayer}
              onSelectLayer={setSelectedLayer}
              onDragLayerOffset={(layer, x, y) =>
                updateLayerTransform(layer, { offsetX: x, offsetY: y })
              }
              onDropFeature={(category, optionId) => applyFeatureOption(category, optionId)}
              interactive
              svgRef={svgRef}
              className="w-full h-full shadow-lg"
            />
          </div>

          <div className="w-full mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Sketch Title</label>
              <input
                type="text"
                value={sketchTitle}
                onChange={(e) => setSketchTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-800 bg-[#060B16] px-2.5 py-1.5 text-xs text-white focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Investigation File</label>
              <select
                value={activeInvestigationId}
                onChange={(e) => onChangeInvestigation(e.target.value)}
                className="w-full rounded-lg border border-slate-800 bg-[#060B16] px-2.5 py-1.5 text-xs text-white focus:border-blue-500 focus:outline-none"
              >
                {investigations.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {inv.caseCode} · {inv.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="w-full mt-2.5">
            <label className="block text-[11px] text-slate-400 mb-1">Composite Notes</label>
            <input
              type="text"
              value={sketchNotes}
              onChange={(e) => setSketchNotes(e.target.value)}
              placeholder="Optional witness angle, lighting, or distinguishing scar notes"
              className="w-full rounded-lg border border-slate-800 bg-[#060B16] px-2.5 py-1.5 text-xs text-white placeholder-slate-600 focus:border-blue-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Right Layer Inspector, Geometry Sliders & Saved Sketches */}
        <div className="xl:col-span-4 space-y-5">
          {/* Geometry Sliders for Selected Layer */}
          <div className="rounded-xl border border-slate-800/80 bg-[#0B1222]/85 p-4 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">
                Adjust {LAYER_LABELS[selectedLayer]}
              </h2>
              <button
                type="button"
                onClick={() =>
                  updateLayerTransform(selectedLayer, {
                    offsetX: 0,
                    offsetY: 0,
                    scale: 1,
                    spacing: 0,
                  })
                }
                className="text-[11px] text-blue-400 hover:text-blue-300"
              >
                Reset Geometry
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>Horizontal Offset (X)</span>
                  <span className="font-mono tabular-nums text-slate-400">
                    {activeTransform.offsetX}px
                  </span>
                </div>
                <input
                  type="range"
                  min={-40}
                  max={40}
                  value={activeTransform.offsetX}
                  onChange={(e) =>
                    updateLayerTransform(selectedLayer, { offsetX: Number(e.target.value) })
                  }
                  className="w-full accent-blue-500"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>Vertical Offset (Y)</span>
                  <span className="font-mono tabular-nums text-slate-400">
                    {activeTransform.offsetY}px
                  </span>
                </div>
                <input
                  type="range"
                  min={-40}
                  max={40}
                  value={activeTransform.offsetY}
                  onChange={(e) =>
                    updateLayerTransform(selectedLayer, { offsetY: Number(e.target.value) })
                  }
                  className="w-full accent-blue-500"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>Feature Scale</span>
                  <span className="font-mono tabular-nums text-slate-400">
                    {activeTransform.scale.toFixed(2)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={0.7}
                  max={1.35}
                  step={0.05}
                  value={activeTransform.scale}
                  onChange={(e) =>
                    updateLayerTransform(selectedLayer, { scale: Number(e.target.value) })
                  }
                  className="w-full accent-blue-500"
                />
              </div>

              {(selectedLayer === 'eyes' ||
                selectedLayer === 'eyebrows' ||
                selectedLayer === 'ears') && (
                <div>
                  <div className="flex justify-between text-xs text-slate-300 mb-1">
                    <span>Bilateral Spacing</span>
                    <span className="font-mono tabular-nums text-slate-400">
                      {activeTransform.spacing > 0 ? `+${activeTransform.spacing}` : activeTransform.spacing}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-16}
                    max={16}
                    value={activeTransform.spacing}
                    onChange={(e) =>
                      updateLayerTransform(selectedLayer, { spacing: Number(e.target.value) })
                    }
                    className="w-full accent-blue-500"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Layered Composition Stack */}
          <div className="rounded-xl border border-slate-800/80 bg-[#0B1222]/85 p-4 space-y-2.5">
            <h2 className="text-sm font-semibold text-white">Layered Feature Stack</h2>
            <div className="divide-y divide-slate-800/70">
              {[...config.layerOrder].reverse().map((layerKey) => {
                const t = config.transforms[layerKey];
                const isSel = selectedLayer === layerKey;
                return (
                  <div
                    key={layerKey}
                    onClick={() => setSelectedLayer(layerKey)}
                    className={`py-2 px-2 flex items-center justify-between gap-2 cursor-pointer rounded transition-colors ${
                      isSel ? 'bg-blue-600/15' : 'hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-200 truncate">
                        {LAYER_LABELS[layerKey]}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 truncate">
                        {config[layerKey]}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={`Move ${LAYER_LABELS[layerKey]} forward`}
                        onClick={(e) => {
                          e.stopPropagation();
                          moveLayerOrder(layerKey, 'up');
                        }}
                        className="p-1 text-slate-400 hover:text-white"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Move ${LAYER_LABELS[layerKey]} backward`}
                        onClick={(e) => {
                          e.stopPropagation();
                          moveLayerOrder(layerKey, 'down');
                        }}
                        className="p-1 text-slate-400 hover:text-white"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Toggle ${LAYER_LABELS[layerKey]} visibility`}
                        onClick={(e) => {
                          e.stopPropagation();
                          updateLayerTransform(layerKey, { visible: !t.visible });
                        }}
                        className="p-1 text-slate-400 hover:text-white"
                      >
                        {t.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Load Saved Composite */}
          {savedSketches.length > 0 && (
            <div className="rounded-xl border border-slate-800/80 bg-[#0B1222]/85 p-4 space-y-2.5">
              <h2 className="text-sm font-semibold text-white">Load Saved Composite</h2>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {savedSketches.map((sk) => (
                  <button
                    key={sk.id}
                    type="button"
                    onClick={() => {
                      commitConfig(() => structuredClone(sk.config));
                      setSketchTitle(sk.title);
                      setSketchNotes(sk.notes);
                      setStatusMessage(`Loaded "${sk.title}" into studio.`);
                    }}
                    className="w-full text-left rounded-lg border border-slate-800 bg-[#070C19] hover:border-blue-500/50 px-3 py-2 flex items-center justify-between text-xs transition-colors"
                  >
                    <span className="font-medium text-slate-200 truncate">{sk.title}</span>
                    <span className="font-mono text-[11px] text-slate-400 shrink-0 ml-2">
                      {sk.id}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
