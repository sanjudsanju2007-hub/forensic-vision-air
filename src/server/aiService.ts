import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI, Type } from '@google/genai';
import {
  EYE_COLORS,
  EYE_OPTIONS,
  EYEBROW_OPTIONS,
  EAR_OPTIONS,
  FACE_SHAPES,
  FACIAL_HAIR_OPTIONS,
  HAIR_COLORS,
  HAIR_OPTIONS,
  MOUTH_OPTIONS,
  NOSE_OPTIONS,
  SKIN_TONES,
} from '../lib/facialCatalog.ts';
import type { MatchCandidate, ReferenceRecord, SketchConfig } from '../types.ts';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface SuggestedFeaturePayload {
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
}

export async function suggestFeaturesFromDescription(
  description: string
): Promise<SuggestedFeaturePayload> {
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error(
      'GEMINI_API_KEY is not configured in Secrets. Add a Gemini API key in Settings > Secrets to enable AI witness-to-composite suggestions.'
    );
  }

  const catalogPrompt = `
You are a forensic composite artist assistant. Map the witness description below into exact feature IDs from the catalog.
Only return IDs that exist in the lists below.

faceShape: ${FACE_SHAPES.map((o) => o.id).join(', ')}
eyes: ${EYE_OPTIONS.map((o) => o.id).join(', ')}
eyebrows: ${EYEBROW_OPTIONS.map((o) => o.id).join(', ')}
nose: ${NOSE_OPTIONS.map((o) => o.id).join(', ')}
mouth: ${MOUTH_OPTIONS.map((o) => o.id).join(', ')}
ears: ${EAR_OPTIONS.map((o) => o.id).join(', ')}
hair: ${HAIR_OPTIONS.map((o) => o.id).join(', ')}
facialHair: ${FACIAL_HAIR_OPTIONS.map((o) => o.id).join(', ')}
skinTone: ${SKIN_TONES.map((o) => o.id).join(', ')}
hairColor: ${HAIR_COLORS.map((o) => o.id).join(', ')}
eyeColor: ${EYE_COLORS.map((o) => o.id).join(', ')}

Witness description: "${description}"
`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: catalogPrompt,
    config: {
      systemInstruction:
        'Map forensic witness observations conservatively to structured composite feature IDs. Provide brief, objective reasoning.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          faceShape: { type: Type.STRING },
          eyes: { type: Type.STRING },
          eyebrows: { type: Type.STRING },
          nose: { type: Type.STRING },
          mouth: { type: Type.STRING },
          ears: { type: Type.STRING },
          hair: { type: Type.STRING },
          facialHair: { type: Type.STRING },
          skinTone: { type: Type.STRING },
          hairColor: { type: Type.STRING },
          eyeColor: { type: Type.STRING },
          reasoning: { type: Type.STRING },
        },
        required: [
          'faceShape',
          'eyes',
          'eyebrows',
          'nose',
          'mouth',
          'ears',
          'hair',
          'facialHair',
          'skinTone',
          'hairColor',
          'eyeColor',
          'reasoning',
        ],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as Partial<SuggestedFeaturePayload>;
  const pickValid = (val: string | undefined, valid: { id: string }[], fallback: string) =>
    val && valid.some((v) => v.id === val) ? val : fallback;

  return {
    faceShape: pickValid(parsed.faceShape, FACE_SHAPES, 'oval'),
    eyes: pickValid(parsed.eyes, EYE_OPTIONS, 'almond'),
    eyebrows: pickValid(parsed.eyebrows, EYEBROW_OPTIONS, 'straight-thick'),
    nose: pickValid(parsed.nose, NOSE_OPTIONS, 'straight'),
    mouth: pickValid(parsed.mouth, MOUTH_OPTIONS, 'medium-neutral'),
    ears: pickValid(parsed.ears, EAR_OPTIONS, 'medium-close'),
    hair: pickValid(parsed.hair, HAIR_OPTIONS, 'short-cropped'),
    facialHair: pickValid(parsed.facialHair, FACIAL_HAIR_OPTIONS, 'none'),
    skinTone: pickValid(parsed.skinTone, SKIN_TONES, 'olive-tan'),
    hairColor: pickValid(parsed.hairColor, HAIR_COLORS, 'dark-brown'),
    eyeColor: pickValid(parsed.eyeColor, EYE_COLORS, 'dark-brown'),
    reasoning:
      parsed.reasoning ||
      'Mapped witness descriptors to closest available composite catalog layers.',
    provider: 'Gemini Multimodal Feature Assistant (gemini-4-hydrogen)',
  };
}

function scoreTraitPair(a: string, b: string, relatedGroups: string[][]): number {
  if (a === b) return 1.0;
  for (const grp of relatedGroups) {
    if (grp.includes(a) && grp.includes(b)) return 0.62;
  }
  return 0.18;
}

export function runStructuralDemoMatcher(
  sketchConfig: SketchConfig | null,
  references: ReferenceRecord[]
): {
  methodUsed: string;
  aiNotice: string;
  results: MatchCandidate[];
} {
  const faceGroups = [
    ['oval', 'oblong'],
    ['square', 'diamond'],
    ['round', 'heart'],
  ];
  const hairGroups = [
    ['short-cropped', 'buzz-cut', 'receding-silver'],
    ['bald-shaved', 'receding-silver'],
    ['wavy-shoulder', 'medium-swept', 'curly-top'],
  ];
  const facialHairGroups = [
    ['full-beard', 'short-boxed-beard'],
    ['goatee-stubble', 'stubble-light'],
    ['chevron-mustache', 'goatee-stubble'],
  ];
  const noseGroups = [
    ['straight', 'narrow-upturned'],
    ['broad', 'rounded'],
    ['aquiline', 'prominent-long'],
  ];
  const browGroups = [
    ['straight-thick', 'heavy-furrowed', 'bushy'],
    ['arched', 'soft-curved', 'thin-straight'],
  ];

  const results: MatchCandidate[] = references.map((ref, idx) => {
    if (!sketchConfig) {
      // Uploaded external sketch without structured metadata: deterministic visual-demo baseline
      const base = Math.max(38, 76 - idx * 9);
      return {
        referenceId: ref.id,
        recordCode: ref.recordCode,
        subjectLabel: ref.subjectLabel,
        ageRange: ref.ageRange,
        genderPresentation: ref.genderPresentation,
        sourceType: ref.sourceType,
        imageUrl: ref.imageUrl,
        similarityScore: Number(base.toFixed(1)),
        breakdown: {
          structure: Math.round(base + 2),
          upperFace: Math.round(base - 3),
          midFace: Math.round(base + 1),
          lowerFaceAndHair: Math.round(base - 2),
        },
        alignmentNotes:
          'Demo baseline alignment for uploaded image without vector layer tags. Switch to Gemini Multimodal Analysis for visual image comparison.',
        traits: ref.traits,
      };
    }

    const structureScore =
      (scoreTraitPair(sketchConfig.faceShape, ref.traits.faceShape, faceGroups) * 0.72 +
        scoreTraitPair(sketchConfig.skinTone, ref.traits.skinTone, [
          ['fair-ivory', 'light-peach'],
          ['olive-tan', 'medium-warm'],
          ['rich-umber', 'deep-espresso'],
        ]) *
          0.28) *
      100;

    const upperScore =
      (scoreTraitPair(sketchConfig.eyes, ref.traits.eyes, [
        ['almond', 'wide-set'],
        ['deep-set', 'hooded', 'narrow'],
      ]) *
        0.52 +
        scoreTraitPair(sketchConfig.eyebrows, ref.traits.eyebrows, browGroups) * 0.48) *
      100;

    const midScore =
      (scoreTraitPair(sketchConfig.nose, ref.traits.nose, noseGroups) * 0.68 +
        scoreTraitPair(sketchConfig.ears, ref.traits.ears, [['medium-close', 'small-rounded']]) *
          0.32) *
      100;

    const lowerScore =
      (scoreTraitPair(sketchConfig.mouth, ref.traits.mouth, [
        ['medium-neutral', 'cupids-bow', 'full'],
        ['thin', 'downturned'],
      ]) *
        0.3 +
        scoreTraitPair(sketchConfig.hair, ref.traits.hair, hairGroups) * 0.35 +
        scoreTraitPair(sketchConfig.facialHair, ref.traits.facialHair, facialHairGroups) * 0.25 +
        scoreTraitPair(sketchConfig.hairColor, ref.traits.hairColor, [
          ['jet-black', 'dark-brown'],
          ['auburn', 'dark-blonde'],
        ]) *
          0.1) *
      100;

    const overall = structureScore * 0.24 + upperScore * 0.24 + midScore * 0.2 + lowerScore * 0.32;

    const matches: string[] = [];
    const diffs: string[] = [];
    if (sketchConfig.faceShape === ref.traits.faceShape) matches.push(`${ref.traits.faceShape} jawline`);
    else diffs.push(`face shape (${ref.traits.faceShape})`);
    if (sketchConfig.hair === ref.traits.hair) matches.push(`${ref.traits.hair.replace('-', ' ')} hair`);
    else diffs.push(`hairstyle (${ref.traits.hair.replace('-', ' ')})`);
    if (sketchConfig.facialHair === ref.traits.facialHair) {
      if (ref.traits.facialHair !== 'none') matches.push(ref.traits.facialHair.replace('-', ' '));
    } else {
      diffs.push(`facial hair (${ref.traits.facialHair})`);
    }
    if (sketchConfig.nose === ref.traits.nose) matches.push(`${ref.traits.nose} nose`);

    const alignmentNotes =
      matches.length > 0
        ? `Matches ${matches.join(', ')}${diffs.length ? `; differs in ${diffs.slice(0, 2).join(', ')}` : '.'}`
        : `Structural divergence across ${diffs.slice(0, 3).join(', ')}.`;

    return {
      referenceId: ref.id,
      recordCode: ref.recordCode,
      subjectLabel: ref.subjectLabel,
      ageRange: ref.ageRange,
      genderPresentation: ref.genderPresentation,
      sourceType: ref.sourceType,
      imageUrl: ref.imageUrl,
      similarityScore: Number(overall.toFixed(1)),
      breakdown: {
        structure: Math.round(structureScore),
        upperFace: Math.round(upperScore),
        midFace: Math.round(midScore),
        lowerFaceAndHair: Math.round(lowerScore),
      },
      alignmentNotes,
      traits: ref.traits,
    };
  });

  results.sort((a, b) => b.similarityScore - a.similarityScore);

  return {
    methodUsed: 'Synthetic Structural Feature Demo Matcher (Weighted Trait Vectors)',
    aiNotice:
      'Demonstration similarity scoring computed from synthetic structural feature descriptors. Similarity scores are investigative leads only and never constitute proof of identity.',
    results,
  };
}

function loadLocalAssetBase64(imageUrl: string): { mimeType: string; data: string } | null {
  try {
    if (imageUrl.startsWith('data:image/')) {
      const commaIdx = imageUrl.indexOf(',');
      const meta = imageUrl.slice(5, commaIdx);
      const mimeType = meta.split(';')[0] || 'image/jpeg';
      const data = imageUrl.slice(commaIdx + 1);
      return { mimeType, data };
    }
    if (imageUrl.startsWith('/src/assets/images/')) {
      const safeName = path.basename(imageUrl);
      const fullPath = path.resolve(process.cwd(), 'src', 'assets', 'images', safeName);
      const baseDir = path.resolve(process.cwd(), 'src', 'assets', 'images');
      if (!fullPath.startsWith(baseDir + path.sep) || !fs.existsSync(fullPath)) {
        return null;
      }
      const buf = fs.readFileSync(fullPath);
      const ext = path.extname(safeName).toLowerCase();
      const mimeType = ext === '.png' ? 'image/png' : 'image/jpeg';
      return { mimeType, data: buf.toString('base64') };
    }
  } catch {
    return null;
  }
  return null;
}

export async function runGeminiMultimodalMatcher(
  sketchDataUrl: string,
  sketchConfig: SketchConfig | null,
  references: ReferenceRecord[]
): Promise<{
  methodUsed: string;
  aiNotice: string;
  results: MatchCandidate[];
}> {
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error(
      'GEMINI_API_KEY is not configured in Secrets. Add a key in Settings > Secrets or select the Structural Feature Demo Matcher.'
    );
  }

  const sketchPart = loadLocalAssetBase64(sketchDataUrl);
  if (!sketchPart) {
    throw new Error('Composite sketch image data is invalid or missing for multimodal comparison.');
  }

  const targetRefs = references.slice(0, 8);
  const parts: Array<{ inlineData?: { mimeType: string; data: string }; text?: string }> = [
    {
      text: `You are a forensic facial composite comparison assistant.
Compare the FIRST image (the witness composite sketch) against each of the subsequent authorized synthetic reference portraits.
For each reference recordCode listed below, output calibrated visual similarity scores (0 to 100) across:
- similarityScore (overall visual correspondence)
- structure (face shape, jawline, proportions)
- upperFace (eyes, eyebrows, brow spacing)
- midFace (nose bridge/tip, cheekbones, ears)
- lowerFaceAndHair (mouth, hairline, hair style, facial hair)
- alignmentNotes (1 concise sentence summarizing visual correspondences and differences; never claim positive identification).

Composite sketch metadata: ${sketchConfig ? JSON.stringify({
        faceShape: sketchConfig.faceShape,
        eyes: sketchConfig.eyes,
        eyebrows: sketchConfig.eyebrows,
        nose: sketchConfig.nose,
        mouth: sketchConfig.mouth,
        hair: sketchConfig.hair,
        facialHair: sketchConfig.facialHair,
      }) : 'Uploaded external composite image'}
`,
    },
    { inlineData: sketchPart },
  ];

  for (const ref of targetRefs) {
    const refPart = loadLocalAssetBase64(ref.imageUrl);
    parts.push({
      text: `Reference Record: ${ref.recordCode} | Label: ${ref.subjectLabel} | Age: ${ref.ageRange} | Traits: ${JSON.stringify(ref.traits)}`,
    });
    if (refPart) {
      parts.push({ inlineData: refPart });
    }
  }

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: { parts },
    config: {
      systemInstruction:
        'Evaluate visual facial structure similarity objectively as an investigative aid. Never declare identity confirmation.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          candidates: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                recordCode: { type: Type.STRING },
                similarityScore: { type: Type.NUMBER },
                structure: { type: Type.NUMBER },
                upperFace: { type: Type.NUMBER },
                midFace: { type: Type.NUMBER },
                lowerFaceAndHair: { type: Type.NUMBER },
                alignmentNotes: { type: Type.STRING },
              },
              required: [
                'recordCode',
                'similarityScore',
                'structure',
                'upperFace',
                'midFace',
                'lowerFaceAndHair',
                'alignmentNotes',
              ],
            },
          },
        },
        required: ['candidates'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{"candidates":[]}').trim()) as {
    candidates: Array<{
      recordCode: string;
      similarityScore: number;
      structure: number;
      upperFace: number;
      midFace: number;
      lowerFaceAndHair: number;
      alignmentNotes: string;
    }>;
  };

  const byCode = new Map(parsed.candidates.map((c) => [c.recordCode, c]));
  const baseline = runStructuralDemoMatcher(sketchConfig, references).results;
  const baselineMap = new Map(baseline.map((b) => [b.recordCode, b]));

  const results: MatchCandidate[] = references.map((ref) => {
    const aiItem = byCode.get(ref.recordCode);
    const baseItem = baselineMap.get(ref.recordCode)!;
    if (!aiItem) return baseItem;
    const clamp = (n: number) => Math.max(0, Math.min(99.5, Number(n.toFixed(1))));
    return {
      ...baseItem,
      similarityScore: clamp(aiItem.similarityScore),
      breakdown: {
        structure: Math.round(clamp(aiItem.structure)),
        upperFace: Math.round(clamp(aiItem.upperFace)),
        midFace: Math.round(clamp(aiItem.midFace)),
        lowerFaceAndHair: Math.round(clamp(aiItem.lowerFaceAndHair)),
      },
      alignmentNotes: aiItem.alignmentNotes,
    };
  });

  results.sort((a, b) => b.similarityScore - a.similarityScore);

  return {
    methodUsed: 'Gemini Multimodal Visual Comparison (gemini-4-hydrogen)',
    aiNotice:
      'AI-assisted visual similarity comparison against synthetic/authorized profiles. Similarity scores are investigative leads only and require trained human verification.',
    results,
  };
}
