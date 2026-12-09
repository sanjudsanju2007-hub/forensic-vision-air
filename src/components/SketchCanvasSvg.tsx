import React, { useRef, useState } from 'react';
import { EYE_COLORS, HAIR_COLORS, SKIN_TONES } from '../lib/facialCatalog.ts';
import type { FeatureLayerKey, SketchConfig } from '../types.ts';

interface SketchCanvasSvgProps {
  config: SketchConfig;
  selectedLayer?: FeatureLayerKey | null;
  onSelectLayer?: (layer: FeatureLayerKey) => void;
  onDragLayerOffset?: (layer: FeatureLayerKey, offsetX: number, offsetY: number) => void;
  onDropFeature?: (category: FeatureLayerKey, optionId: string) => void;
  interactive?: boolean;
  svgRef?: React.RefObject<SVGSVGElement | null>;
  className?: string;
}

function getTonePalette(config: SketchConfig) {
  const isGraphite = config.sketchMode === 'graphite';
  const skin = SKIN_TONES.find((t) => t.id === config.skinTone) ?? SKIN_TONES[2];
  const hair = HAIR_COLORS.find((c) => c.id === config.hairColor) ?? HAIR_COLORS[1];
  const eye = EYE_COLORS.find((e) => e.id === config.eyeColor) ?? EYE_COLORS[0];

  if (isGraphite) {
    // Map skin luminance to realistic pencil/charcoal grayscale value
    const lumaMap: Record<string, { base: string; shade: string; line: string }> = {
      'fair-ivory': { base: '#E7E9EE', shade: '#C9CED8', line: '#232B38' },
      'light-peach': { base: '#DCE0E8', shade: '#B8C0CE', line: '#202836' },
      'olive-tan': { base: '#CFD5DF', shade: '#A2ACBE', line: '#1B2230' },
      'medium-warm': { base: '#BFC6D2', shade: '#8E99AD', line: '#171E2B' },
      'rich-umber': { base: '#A8B1C1', shade: '#78849A', line: '#141A26' },
      'deep-espresso': { base: '#8F99AC', shade: '#606C82', line: '#101622' },
    };
    const g = lumaMap[config.skinTone] ?? lumaMap['olive-tan'];
    const hairLuma: Record<string, { fill: string; shade: string }> = {
      'jet-black': { fill: '#1D222D', shade: '#0F131A' },
      'dark-brown': { fill: '#2B313F', shade: '#171C26' },
      'auburn': { fill: '#474F5E', shade: '#2A303B' },
      'dark-blonde': { fill: '#6D7687', shade: '#485060' },
      'silver-gray': { fill: '#97A0AF', shade: '#656E7D' },
    };
    const hg = hairLuma[config.hairColor] ?? hairLuma['dark-brown'];
    return {
      paperBg: '#F1F4F8',
      skinBase: g.base,
      skinShade: g.shade,
      stroke: g.line,
      hairFill: hg.fill,
      hairShade: hg.shade,
      irisFill: '#2B3342',
      lipFill: g.shade,
      lipLine: g.line,
    };
  }

  return {
    paperBg: '#E7ECF3',
    skinBase: skin.hex,
    skinShade: skin.shadowHex,
    stroke: '#2B1F1A',
    hairFill: hair.hex,
    hairShade: hair.shadowHex,
    irisFill: eye.hex,
    lipFill: skin.shadowHex,
    lipLine: '#4A2B26',
  };
}

function getFaceContourPath(shape: string): { outline: string; jawShadow: string; neck: string } {
  const neck = 'M 152 332 L 146 420 L 254 420 L 248 332 Z';
  switch (shape) {
    case 'square':
      return {
        neck,
        outline:
          'M 110 175 C 109 112 146 82 200 82 C 254 82 291 112 290 175 L 286 274 C 284 316 250 342 200 344 C 150 342 116 316 114 274 Z',
        jawShadow:
          'M 116 266 C 122 312 156 336 200 338 C 244 336 278 312 284 266 C 275 300 242 324 200 326 C 158 324 125 300 116 266 Z',
      };
    case 'round':
      return {
        neck,
        outline:
          'M 106 196 C 106 122 146 84 200 84 C 254 84 294 122 294 196 C 294 278 256 336 200 338 C 144 336 106 278 106 196 Z',
        jawShadow:
          'M 114 252 C 128 308 164 330 200 332 C 236 330 272 308 286 252 C 270 296 236 318 200 320 C 164 318 130 296 114 252 Z',
      };
    case 'heart':
      return {
        neck,
        outline:
          'M 106 172 C 106 112 146 82 200 82 C 254 82 294 112 294 172 C 292 246 244 328 200 344 C 156 328 108 246 106 172 Z',
        jawShadow:
          'M 122 252 C 144 306 176 334 200 340 C 224 334 256 306 278 252 C 252 298 224 324 200 328 C 176 324 148 298 122 252 Z',
      };
    case 'diamond':
      return {
        neck,
        outline:
          'M 118 158 C 124 106 156 82 200 82 C 244 82 276 106 282 158 L 294 214 L 256 304 C 236 334 218 344 200 346 C 182 344 164 334 144 304 L 106 214 Z',
        jawShadow:
          'M 118 238 C 142 304 174 334 200 340 C 226 334 258 304 282 238 C 254 294 226 322 200 326 C 174 322 146 294 118 238 Z',
      };
    case 'oblong':
      return {
        neck,
        outline:
          'M 116 174 C 116 108 148 76 200 76 C 252 76 284 108 284 174 L 280 282 C 276 328 242 354 200 356 C 158 354 124 328 120 282 Z',
        jawShadow:
          'M 124 280 C 134 326 164 348 200 350 C 236 348 266 326 276 280 C 264 316 234 336 200 338 C 166 336 136 316 124 280 Z',
      };
    case 'oval':
    default:
      return {
        neck,
        outline:
          'M 112 184 C 112 114 148 82 200 82 C 252 82 288 114 288 184 C 288 264 252 338 200 342 C 148 338 112 264 112 184 Z',
        jawShadow:
          'M 120 258 C 136 312 168 334 200 336 C 232 334 264 312 280 258 C 262 300 232 322 200 324 C 168 322 138 300 120 258 Z',
      };
  }
}

export const SketchCanvasSvg: React.FC<SketchCanvasSvgProps> = ({
  config,
  selectedLayer = null,
  onSelectLayer,
  onDragLayerOffset,
  onDropFeature,
  interactive = false,
  svgRef,
  className = '',
}) => {
  const internalRef = useRef<SVGSVGElement | null>(null);
  const activeRef = svgRef ?? internalRef;
  const palette = getTonePalette(config);

  const [dragState, setDragState] = useState<{
    layer: FeatureLayerKey;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const [isDragOver, setIsDragOver] = useState(false);

  const getTransformAttr = (layer: FeatureLayerKey, cx = 200, cy = 210) => {
    const t = config.transforms[layer] ?? { offsetX: 0, offsetY: 0, scale: 1, spacing: 0, visible: true };
    return `translate(${t.offsetX}, ${t.offsetY}) translate(${cx}, ${cy}) scale(${t.scale}) translate(${-cx}, ${-cy})`;
  };

  const handlePointerDown = (e: React.PointerEvent, layer: FeatureLayerKey) => {
    if (!interactive) return;
    e.stopPropagation();
    onSelectLayer?.(layer);
    if (!onDragLayerOffset) return;
    const t = config.transforms[layer] ?? { offsetX: 0, offsetY: 0 };
    setDragState({
      layer,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: t.offsetX,
      origY: t.offsetY,
    });
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragState || !onDragLayerOffset || !activeRef.current) return;
    const rect = activeRef.current.getBoundingClientRect();
    const scaleX = 400 / Math.max(rect.width, 1);
    const scaleY = 460 / Math.max(rect.height, 1);
    const dx = (e.clientX - dragState.startClientX) * scaleX;
    const dy = (e.clientY - dragState.startClientY) * scaleY;
    const clampedX = Math.max(-45, Math.min(45, Math.round(dragState.origX + dx)));
    const clampedY = Math.max(-45, Math.min(45, Math.round(dragState.origY + dy)));
    onDragLayerOffset(dragState.layer, clampedX, clampedY);
  };

  const handlePointerUp = () => {
    setDragState(null);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (!onDropFeature) return;
    const raw = e.dataTransfer.getData('application/forensic-feature');
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as { category: FeatureLayerKey; optionId: string };
      if (parsed.category && parsed.optionId) {
        onDropFeature(parsed.category, parsed.optionId);
      }
    } catch {
      // Ignore malformed drop payloads
    }
  };

  const renderEars = () => {
    const t = config.transforms.ears;
    if (!t.visible) return null;
    const sp = t.spacing ?? 0;
    const earShape = config.ears;
    const scaleY = earShape === 'long-lobed' ? 1.18 : earShape === 'small-rounded' ? 0.8 : 1;
    const flare = earShape === 'protruding' ? 8 : earShape === 'narrow' ? -4 : 0;

    return (
      <g
        key="ears"
        transform={getTransformAttr('ears', 200, 214)}
        onPointerDown={(e) => handlePointerDown(e, 'ears')}
        className={interactive ? 'cursor-move' : undefined}
      >
        {[-1, 1].map((side) => {
          const baseX = side === -1 ? 110 - sp - flare : 290 + sp + flare;
          return (
            <g
              key={side}
              transform={`translate(${baseX}, 212) scale(${side}, ${scaleY})`}
            >
              <path
                d="M 0 -22 C -16 -24 -20 -4 -14 14 C -10 26 -2 30 4 22 C 7 16 4 6 4 -6 Z"
                fill={palette.skinShade}
                stroke={palette.stroke}
                strokeWidth="2"
              />
              <path
                d="M -3 -14 C -11 -14 -12 0 -8 10 C -6 14 -3 16 -1 12"
                fill="none"
                stroke={palette.stroke}
                strokeWidth="1.4"
                opacity="0.7"
              />
            </g>
          );
        })}
      </g>
    );
  };

  const renderFaceShape = () => {
    const t = config.transforms.faceShape;
    if (!t.visible) return null;
    const contour = getFaceContourPath(config.faceShape);
    return (
      <g
        key="faceShape"
        transform={getTransformAttr('faceShape', 200, 220)}
        onPointerDown={(e) => handlePointerDown(e, 'faceShape')}
        className={interactive ? 'cursor-move' : undefined}
      >
        {/* Shoulders / Collar silhouette */}
        <path
          d="M 80 458 C 86 402 128 386 154 380 L 246 380 C 272 386 314 402 320 458 Z"
          fill={config.sketchMode === 'graphite' ? '#CBD2DE' : '#1E293B'}
          stroke={palette.stroke}
          strokeWidth="2"
          opacity="0.88"
        />
        {/* Neck */}
        <path d={contour.neck} fill={palette.skinShade} stroke={palette.stroke} strokeWidth="2" />
        {/* Under-chin shadow */}
        <ellipse cx="200" cy="346" rx="40" ry="14" fill={palette.stroke} opacity="0.16" />
        {/* Primary Head Contour */}
        <path
          d={contour.outline}
          fill="url(#faceRadialGrad)"
          stroke={palette.stroke}
          strokeWidth="2.4"
        />
        {/* Subtle Cheekbone & Jaw Shading */}
        <path d={contour.jawShadow} fill={palette.skinShade} opacity="0.52" />
        <path
          d="M 128 214 Q 140 246 156 264"
          fill="none"
          stroke={palette.skinShade}
          strokeWidth="4"
          strokeLinecap="round"
          opacity="0.45"
        />
        <path
          d="M 272 214 Q 260 246 244 264"
          fill="none"
          stroke={palette.skinShade}
          strokeWidth="4"
          strokeLinecap="round"
          opacity="0.45"
        />
      </g>
    );
  };

  const renderEyes = () => {
    const t = config.transforms.eyes;
    if (!t.visible) return null;
    const sp = t.spacing ?? 0;
    const eyeType = config.eyes;
    const baseSep = eyeType === 'wide-set' ? 46 : eyeType === 'narrow' ? 37 : 41;
    const sep = baseSep + sp * 0.6;
    const eyeH = eyeType === 'round' ? 11.5 : eyeType === 'narrow' ? 7 : 9;
    const eyeW = eyeType === 'narrow' ? 18 : 20;

    return (
      <g
        key="eyes"
        transform={getTransformAttr('eyes', 200, 198)}
        onPointerDown={(e) => handlePointerDown(e, 'eyes')}
        className={interactive ? 'cursor-move' : undefined}
      >
        {[-1, 1].map((side) => {
          const cx = 200 + side * sep;
          const cy = 198;
          return (
            <g key={side}>
              {/* Deep-set orbital shadow */}
              {eyeType === 'deep-set' && (
                <ellipse cx={cx} cy={cy - 3} rx={eyeW + 5} ry={eyeH + 6} fill={palette.stroke} opacity="0.16" />
              )}
              {/* Sclera */}
              <path
                d={`M ${cx - eyeW} ${cy} Q ${cx} ${cy - eyeH * 1.45} ${cx + eyeW} ${cy} Q ${cx} ${cy + eyeH * 1.3} ${cx - eyeW} ${cy} Z`}
                fill="#F8FAFC"
                stroke={palette.stroke}
                strokeWidth="1.9"
              />
              {/* Iris */}
              <circle cx={cx} cy={cy} r={eyeType === 'round' ? 7.5 : 6.8} fill={palette.irisFill} />
              {/* Pupil */}
              <circle cx={cx} cy={cy} r="3.2" fill="#0B0F17" />
              {/* Catchlight */}
              <circle cx={cx - 2.2} cy={cy - 2.2} r="1.4" fill="#FFFFFF" opacity="0.92" />
              {/* Upper eyelid crease */}
              <path
                d={
                  eyeType === 'hooded'
                    ? `M ${cx - eyeW - 2} ${cy - 4} Q ${cx} ${cy - eyeH - 2} ${cx + eyeW + 2} ${cy - 1}`
                    : `M ${cx - eyeW + 2} ${cy - 6} Q ${cx} ${cy - eyeH - 6} ${cx + eyeW - 2} ${cy - 5}`
                }
                fill="none"
                stroke={palette.stroke}
                strokeWidth={eyeType === 'hooded' ? '2.1' : '1.2'}
                opacity={eyeType === 'hooded' ? '0.85' : '0.55'}
              />
              {/* Upper lash emphasis */}
              <path
                d={`M ${cx - eyeW} ${cy} Q ${cx} ${cy - eyeH * 1.45} ${cx + eyeW} ${cy}`}
                fill="none"
                stroke={palette.stroke}
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </g>
          );
        })}
      </g>
    );
  };

  const renderEyebrows = () => {
    const t = config.transforms.eyebrows;
    if (!t.visible) return null;
    const sp = t.spacing ?? 0;
    const sep = 41 + sp * 0.6;
    const style = config.eyebrows;

    return (
      <g
        key="eyebrows"
        transform={getTransformAttr('eyebrows', 200, 174)}
        onPointerDown={(e) => handlePointerDown(e, 'eyebrows')}
        className={interactive ? 'cursor-move' : undefined}
      >
        {[-1, 1].map((side) => {
          const innerX = 200 + side * (sep - 22);
          const midX = 200 + side * sep;
          const outerX = 200 + side * (sep + 23);

          let d = `M ${innerX} 178 Q ${midX} 170 ${outerX} 176`;
          let width = 5.5;

          if (style === 'arched') {
            d = `M ${innerX} 180 Q ${midX + side * 4} 163 ${outerX} 178`;
            width = 4.2;
          } else if (style === 'heavy-furrowed') {
            d = `M ${innerX - side * 4} 181 Q ${midX} 174 ${outerX} 175`;
            width = 7.2;
          } else if (style === 'soft-curved') {
            d = `M ${innerX} 178 Q ${midX} 168 ${outerX} 178`;
            width = 4.4;
          } else if (style === 'thin-straight') {
            d = `M ${innerX} 176 L ${outerX} 175`;
            width = 2.8;
          } else if (style === 'bushy') {
            d = `M ${innerX - side * 3} 179 Q ${midX} 168 ${outerX + side * 2} 176`;
            width = 8;
          }

          return (
            <g key={side}>
              <path
                d={d}
                fill="none"
                stroke={palette.hairFill}
                strokeWidth={width}
                strokeLinecap="round"
                opacity="0.92"
              />
              {style === 'bushy' && (
                <path
                  d={`M ${innerX} 176 L ${outerX} 174`}
                  fill="none"
                  stroke={palette.stroke}
                  strokeWidth="1.5"
                  strokeDasharray="2 3"
                  opacity="0.7"
                />
              )}
            </g>
          );
        })}
        {style === 'heavy-furrowed' && (
          <path d="M 196 177 L 196 186 M 204 177 L 204 186" stroke={palette.stroke} strokeWidth="1.4" opacity="0.55" />
        )}
      </g>
    );
  };

  const renderNose = () => {
    const t = config.transforms.nose;
    if (!t.visible) return null;
    const nose = config.nose;
    const widthFactor = nose === 'broad' ? 1.35 : nose === 'narrow-upturned' ? 0.78 : 1;
    const tipY = nose === 'prominent-long' ? 258 : nose === 'narrow-upturned' ? 243 : 249;

    return (
      <g
        key="nose"
        transform={getTransformAttr('nose', 200, 232)}
        onPointerDown={(e) => handlePointerDown(e, 'nose')}
        className={interactive ? 'cursor-move' : undefined}
      >
        {/* Bridge shadow */}
        <path
          d={
            nose === 'aquiline'
              ? `M 195 196 C 192 216 190 230 192 ${tipY - 5}`
              : `M 194 198 L 192 ${tipY - 7}`
          }
          fill="none"
          stroke={palette.skinShade}
          strokeWidth="3.5"
          strokeLinecap="round"
          opacity="0.85"
        />
        <path
          d={
            nose === 'aquiline'
              ? `M 205 196 C 209 216 211 230 208 ${tipY - 5}`
              : `M 206 198 L 208 ${tipY - 7}`
          }
          fill="none"
          stroke={palette.stroke}
          strokeWidth="1.6"
          strokeLinecap="round"
          opacity="0.65"
        />
        {/* Nasal tip & alae */}
        <path
          d={`M ${200 - 15 * widthFactor} ${tipY - 2} C ${200 - 17 * widthFactor} ${tipY + 5} ${200 - 9 * widthFactor} ${tipY + 7} 200 ${tipY + 6} C ${200 + 9 * widthFactor} ${tipY + 7} ${200 + 17 * widthFactor} ${tipY + 5} ${200 + 15 * widthFactor} ${tipY - 2}`}
          fill={palette.skinShade}
          fillOpacity="0.35"
          stroke={palette.stroke}
          strokeWidth="2"
          strokeLinecap="round"
        />
        {/* Nostrils */}
        <ellipse cx={200 - 8 * widthFactor} cy={tipY + 3} rx={3.5 * widthFactor} ry="2" fill={palette.stroke} opacity="0.72" />
        <ellipse cx={200 + 8 * widthFactor} cy={tipY + 3} rx={3.5 * widthFactor} ry="2" fill={palette.stroke} opacity="0.72" />
        {nose === 'rounded' && (
          <circle cx="200" cy={tipY - 1} r="7.5" fill="none" stroke={palette.stroke} strokeWidth="1.2" opacity="0.45" />
        )}
      </g>
    );
  };

  const renderMouth = () => {
    const t = config.transforms.mouth;
    if (!t.visible) return null;
    const mouth = config.mouth;
    const halfW = mouth === 'wide' ? 35 : mouth === 'thin' ? 25 : 29;
    const upperH = mouth === 'full' ? 9 : mouth === 'thin' ? 4.5 : mouth === 'cupids-bow' ? 8 : 6.5;
    const lowerH = mouth === 'full' ? 11 : mouth === 'thin' ? 5 : 8;
    const cornerY = mouth === 'downturned' ? 289 : 284;

    return (
      <g
        key="mouth"
        transform={getTransformAttr('mouth', 200, 285)}
        onPointerDown={(e) => handlePointerDown(e, 'mouth')}
        className={interactive ? 'cursor-move' : undefined}
      >
        {/* Philtrum subtle contour */}
        <path d="M 196 263 Q 195 272 195 276 M 204 263 Q 205 272 205 276" stroke={palette.skinShade} strokeWidth="1.4" opacity="0.65" />
        {/* Upper Lip */}
        <path
          d={`M ${200 - halfW} ${cornerY} Q ${200 - halfW * 0.45} ${284 - upperH} 194 ${282 - upperH * 0.6} L 200 ${284 - upperH * 0.3} L 206 ${282 - upperH * 0.6} Q ${200 + halfW * 0.45} ${284 - upperH} ${200 + halfW} ${cornerY} Q 200 286 ${200 - halfW} ${cornerY} Z`}
          fill={palette.lipFill}
          fillOpacity="0.72"
          stroke={palette.lipLine}
          strokeWidth="1.6"
        />
        {/* Lower Lip */}
        <path
          d={`M ${200 - halfW} ${cornerY} Q 200 ${286 + lowerH * 1.4} ${200 + halfW} ${cornerY} Q 200 286 ${200 - halfW} ${cornerY} Z`}
          fill={palette.lipFill}
          fillOpacity="0.48"
          stroke={palette.lipLine}
          strokeWidth="1.6"
        />
        {/* Mouth parting line */}
        <path
          d={`M ${200 - halfW - 2} ${cornerY} Q 200 286 ${200 + halfW + 2} ${cornerY}`}
          fill="none"
          stroke={palette.stroke}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        {/* Chin crease */}
        <path d="M 186 306 Q 200 310 214 306" fill="none" stroke={palette.stroke} strokeWidth="1.2" opacity="0.45" />
      </g>
    );
  };

  const renderFacialHair = () => {
    const t = config.transforms.facialHair;
    if (!t.visible || config.facialHair === 'none') return null;
    const style = config.facialHair;

    return (
      <g
        key="facialHair"
        transform={getTransformAttr('facialHair', 200, 295)}
        onPointerDown={(e) => handlePointerDown(e, 'facialHair')}
        className={interactive ? 'cursor-move' : undefined}
      >
        {style === 'full-beard' && (
          <g opacity="0.88">
            <path
              d="M 114 222 C 114 294 148 348 200 352 C 252 348 286 294 286 222 L 274 246 C 266 284 242 308 200 308 C 158 308 134 284 126 246 Z"
              fill={palette.hairFill}
              stroke={palette.stroke}
              strokeWidth="1.8"
            />
            <path
              d="M 164 274 Q 200 264 236 274 Q 230 286 200 281 Q 170 286 164 274 Z"
              fill={palette.hairFill}
            />
            <path d="M 186 302 L 214 302 L 204 328 L 196 328 Z" fill={palette.hairFill} />
          </g>
        )}
        {style === 'short-boxed-beard' && (
          <g opacity="0.82">
            <path
              d="M 118 242 C 122 302 154 344 200 346 C 246 344 278 302 282 242 L 268 266 C 258 298 234 316 200 316 C 166 316 142 298 132 266 Z"
              fill={palette.hairFill}
              stroke={palette.stroke}
              strokeWidth="1.4"
            />
            <path d="M 168 274 Q 200 266 232 274 Q 228 282 200 278 Q 172 282 168 274 Z" fill={palette.hairFill} />
          </g>
        )}
        {style === 'chevron-mustache' && (
          <path
            d="M 162 278 C 174 262 192 263 200 267 C 208 263 226 262 238 278 C 224 275 210 274 200 276 C 190 274 176 275 162 278 Z"
            fill={palette.hairFill}
            stroke={palette.stroke}
            strokeWidth="1.4"
          />
        )}
        {style === 'goatee-stubble' && (
          <g opacity="0.72">
            <path d="M 168 275 Q 200 266 232 275 Q 226 281 200 278 Q 174 281 168 275 Z" fill={palette.hairFill} />
            <path d="M 176 314 Q 200 346 224 314 Q 212 332 200 334 Q 188 332 176 314 Z" fill={palette.hairFill} />
            <path
              d="M 124 260 C 132 308 164 338 200 340 C 236 338 268 308 276 260"
              fill="none"
              stroke={palette.hairFill}
              strokeWidth="10"
              strokeDasharray="1.5 3.5"
              opacity="0.45"
            />
          </g>
        )}
        {style === 'stubble-light' && (
          <path
            d="M 126 254 C 134 306 164 336 200 338 C 236 336 266 306 274 254 C 254 294 232 314 200 314 C 168 314 146 294 126 254 Z"
            fill={palette.hairFill}
            opacity="0.28"
          />
        )}
      </g>
    );
  };

  const renderHair = () => {
    const t = config.transforms.hair;
    if (!t.visible) return null;
    const style = config.hair;

    return (
      <g
        key="hair"
        transform={getTransformAttr('hair', 200, 118)}
        onPointerDown={(e) => handlePointerDown(e, 'hair')}
        className={interactive ? 'cursor-move' : undefined}
      >
        {style === 'bald-shaved' && (
          <path
            d="M 152 104 Q 200 84 248 104"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="4"
            strokeLinecap="round"
            opacity="0.32"
          />
        )}
        {style === 'short-cropped' && (
          <path
            d="M 108 186 C 102 120 132 58 200 56 C 268 58 298 120 292 186 C 287 148 276 122 252 108 C 224 96 176 96 148 108 C 124 122 113 148 108 186 Z"
            fill={palette.hairFill}
            stroke={palette.stroke}
            strokeWidth="2"
          />
        )}
        {style === 'buzz-cut' && (
          <path
            d="M 111 182 C 108 118 140 68 200 66 C 260 68 292 118 289 182 C 284 144 270 116 246 106 C 218 98 182 98 154 106 C 130 116 116 144 111 182 Z"
            fill={palette.hairFill}
            opacity="0.82"
            stroke={palette.stroke}
            strokeWidth="1.6"
          />
        )}
        {style === 'medium-swept' && (
          <path
            d="M 104 196 C 96 112 130 42 204 42 C 278 42 304 108 294 194 C 288 150 274 118 242 104 C 210 92 178 108 144 122 C 122 132 112 158 104 196 Z"
            fill={palette.hairFill}
            stroke={palette.stroke}
            strokeWidth="2.2"
          />
        )}
        {style === 'wavy-shoulder' && (
          <g>
            <path
              d="M 102 188 C 86 110 124 44 200 44 C 276 44 314 110 298 188 C 312 246 314 316 294 366 L 266 352 C 276 300 282 242 276 184 C 272 132 246 102 200 104 C 154 102 128 132 124 184 C 118 242 124 300 134 352 L 106 366 C 86 316 88 246 102 188 Z"
              fill={palette.hairFill}
              stroke={palette.stroke}
              strokeWidth="2.2"
            />
          </g>
        )}
        {style === 'braided-back' && (
          <g>
            <path
              d="M 108 186 C 102 116 138 62 200 62 C 262 62 298 116 292 186 C 284 142 256 106 200 100 C 144 106 116 142 108 186 Z"
              fill={palette.hairFill}
              stroke={palette.stroke}
              strokeWidth="2"
            />
            <path
              d="M 200 64 L 200 100 M 168 72 Q 158 92 146 112 M 232 72 Q 242 92 254 112 M 138 92 Q 124 122 116 146 M 262 92 Q 276 122 284 146"
              fill="none"
              stroke={palette.skinBase}
              strokeWidth="1.6"
              opacity="0.7"
            />
          </g>
        )}
        {style === 'receding-silver' && (
          <path
            d="M 108 192 C 104 134 122 92 148 84 C 138 110 138 132 122 152 L 114 190 Z M 292 192 C 296 134 278 92 252 84 C 262 110 262 132 278 152 L 286 190 Z M 148 84 Q 200 66 252 84 Q 200 78 148 84 Z"
            fill={palette.hairFill}
            stroke={palette.stroke}
            strokeWidth="1.8"
          />
        )}
        {style === 'curly-top' && (
          <path
            d="M 106 184 C 92 132 110 74 148 56 C 174 38 226 38 252 56 C 290 74 308 132 294 184 C 286 146 270 116 244 106 C 216 116 184 116 156 106 C 130 116 114 146 106 184 Z"
            fill={palette.hairFill}
            stroke={palette.stroke}
            strokeWidth="2.2"
          />
        )}
      </g>
    );
  };

  const renderLayerByKey = (key: FeatureLayerKey) => {
    switch (key) {
      case 'ears':
        return renderEars();
      case 'faceShape':
        return renderFaceShape();
      case 'eyes':
        return renderEyes();
      case 'eyebrows':
        return renderEyebrows();
      case 'nose':
        return renderNose();
      case 'mouth':
        return renderMouth();
      case 'facialHair':
        return renderFacialHair();
      case 'hair':
        return renderHair();
    }
  };

  const selectedTransform = selectedLayer ? config.transforms[selectedLayer] : null;
  const layerCenters: Record<FeatureLayerKey, { x: number; y: number; w: number; h: number }> = {
    faceShape: { x: 200, y: 215, w: 196, h: 274 },
    ears: { x: 200, y: 212, w: 224, h: 72 },
    eyes: { x: 200, y: 198, w: 148, h: 36 },
    eyebrows: { x: 200, y: 175, w: 152, h: 28 },
    nose: { x: 200, y: 228, w: 54, h: 74 },
    mouth: { x: 200, y: 286, w: 92, h: 36 },
    facialHair: { x: 200, y: 300, w: 180, h: 112 },
    hair: { x: 200, y: 112, w: 210, h: 140 },
  };

  return (
    <div
      className={`relative select-none overflow-hidden rounded-lg border transition-colors ${
        isDragOver ? 'border-blue-400 ring-2 ring-blue-500/40' : 'border-slate-800/90'
      } ${className}`}
      onDragOver={(e) => {
        if (!interactive) return;
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={handleDrop}
    >
      <svg
        ref={activeRef}
        viewBox="0 0 400 460"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full block"
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        <defs>
          <radialGradient id="faceRadialGrad" cx="50%" cy="42%" r="58%">
            <stop offset="0%" stopColor={palette.skinBase} />
            <stop offset="78%" stopColor={palette.skinBase} />
            <stop offset="100%" stopColor={palette.skinShade} />
          </radialGradient>
          <pattern id="forensicGrid" width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#94A3B8" strokeWidth="0.45" opacity="0.35" />
          </pattern>
        </defs>

        {/* Paper / Vellum Background */}
        <rect x="0" y="0" width="400" height="460" fill={palette.paperBg} />
        <rect x="0" y="0" width="400" height="460" fill="url(#forensicGrid)" opacity={config.showGuidelines ? 0.55 : 0.15} />

        {/* Forensic Proportion Guidelines */}
        {config.showGuidelines && (
          <g stroke="#3B82F6" strokeWidth="0.7" strokeDasharray="4 4" opacity="0.45">
            <line x1="200" y1="24" x2="200" y2="436" />
            <line x1="40" y1="198" x2="360" y2="198" />
            <line x1="40" y1="252" x2="360" y2="252" />
            <line x1="40" y1="286" x2="360" y2="286" />
          </g>
        )}

        {/* Ordered Facial Feature Layers */}
        {config.layerOrder.map((layerKey) => renderLayerByKey(layerKey))}

        {/* Active Layer Selection Bounding Box */}
        {interactive && selectedLayer && selectedTransform?.visible && (
          <g pointerEvents="none">
            {(() => {
              const box = layerCenters[selectedLayer];
              const cx = box.x + selectedTransform.offsetX;
              const cy = box.y + selectedTransform.offsetY;
              const w = box.w * selectedTransform.scale;
              const h = box.h * selectedTransform.scale;
              return (
                <rect
                  x={cx - w / 2}
                  y={cy - h / 2}
                  width={w}
                  height={h}
                  rx="4"
                  fill="none"
                  stroke="#2563EB"
                  strokeWidth="1.5"
                  strokeDasharray="5 3"
                />
              );
            })()}
          </g>
        )}
      </svg>

      {isDragOver && (
        <div className="pointer-events-none absolute inset-0 bg-blue-500/10 flex items-center justify-center">
          <span className="px-3 py-1.5 rounded bg-slate-950/90 text-xs font-medium text-blue-300 border border-blue-500/40">
            Drop feature to apply to composite
          </span>
        </div>
      )}
    </div>
  );
};

export async function renderSketchToPngDataUrl(svgElement: SVGSVGElement): Promise<string> {
  const clone = svgElement.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('width', '800');
  clone.setAttribute('height', '920');
  const serialized = new XMLSerializer().serializeToString(clone);
  const svgBlob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 800;
      canvas.height = 920;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error('Canvas context unavailable'));
        return;
      }
      ctx.drawImage(img, 0, 0, 800, 920);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to rasterize SVG composite'));
    };
    img.src = url;
  });
}
