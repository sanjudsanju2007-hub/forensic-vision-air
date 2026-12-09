import type { FeatureLayerKey, LayerTransform, SketchConfig } from '../types.ts';

export interface FeatureOption {
  id: string;
  label: string;
  descriptor: string;
}

export interface ColorOption {
  id: string;
  label: string;
  hex: string;
  shadowHex: string;
}

export const FACE_SHAPES: FeatureOption[] = [
  { id: 'oval', label: 'Oval', descriptor: 'Balanced cheekbones, gently tapered chin' },
  { id: 'square', label: 'Square', descriptor: 'Broad forehead and pronounced angular jaw' },
  { id: 'round', label: 'Round', descriptor: 'Full cheeks with soft curved chin' },
  { id: 'heart', label: 'Heart', descriptor: 'Wider brow narrowing to a pointed chin' },
  { id: 'diamond', label: 'Diamond', descriptor: 'High angular cheekbones, narrow jaw' },
  { id: 'oblong', label: 'Oblong', descriptor: 'Elongated vertical profile, straight jaw' },
];

export const EYE_OPTIONS: FeatureOption[] = [
  { id: 'almond', label: 'Almond', descriptor: 'Balanced tapered corners' },
  { id: 'wide-set', label: 'Wide-Set', descriptor: 'Open horizontal spacing' },
  { id: 'deep-set', label: 'Deep-Set', descriptor: 'Pronounced orbital brow shadow' },
  { id: 'hooded', label: 'Hooded', descriptor: 'Heavy upper eyelid fold' },
  { id: 'narrow', label: 'Narrow', descriptor: 'Compact horizontal aperture' },
  { id: 'round', label: 'Round', descriptor: 'Visible sclera above/below iris' },
];

export const EYEBROW_OPTIONS: FeatureOption[] = [
  { id: 'straight-thick', label: 'Straight Thick', descriptor: 'Dense horizontal brow line' },
  { id: 'arched', label: 'Arched', descriptor: 'Defined outer peak curve' },
  { id: 'heavy-furrowed', label: 'Heavy Furrowed', descriptor: 'Low-set dense inner bridge' },
  { id: 'soft-curved', label: 'Soft Curved', descriptor: 'Gentle natural arch' },
  { id: 'thin-straight', label: 'Thin Straight', descriptor: 'Fine linear brow profile' },
  { id: 'bushy', label: 'Bushy', descriptor: 'Coarse textured brow volume' },
];

export const NOSE_OPTIONS: FeatureOption[] = [
  { id: 'straight', label: 'Straight Bridge', descriptor: 'Symmetric classic bridge' },
  { id: 'narrow-upturned', label: 'Narrow Upturned', descriptor: 'Slender bridge, lifted tip' },
  { id: 'broad', label: 'Broad', descriptor: 'Wide nasal alae and bridge' },
  { id: 'rounded', label: 'Rounded Tip', descriptor: 'Soft bulbous tip contour' },
  { id: 'aquiline', label: 'Aquiline', descriptor: 'Prominent angled bridge' },
  { id: 'prominent-long', label: 'Prominent Long', descriptor: 'Extended vertical bridge' },
];

export const MOUTH_OPTIONS: FeatureOption[] = [
  { id: 'medium-neutral', label: 'Medium Neutral', descriptor: 'Balanced upper and lower lips' },
  { id: 'full', label: 'Full', descriptor: 'Voluminous upper and lower curve' },
  { id: 'thin', label: 'Thin', descriptor: 'Compressed narrow lip line' },
  { id: 'downturned', label: 'Downturned', descriptor: 'Subtle downward corners' },
  { id: 'wide', label: 'Wide', descriptor: 'Extended horizontal commissure' },
  { id: 'cupids-bow', label: 'Defined Bow', descriptor: 'Sharp philtrum peak' },
];

export const EAR_OPTIONS: FeatureOption[] = [
  { id: 'medium-close', label: 'Close-Set', descriptor: 'Tucked close to cranial side' },
  { id: 'protruding', label: 'Protruding', descriptor: 'Outward auricle flare' },
  { id: 'small-rounded', label: 'Small Rounded', descriptor: 'Compact upper/lower lobe' },
  { id: 'long-lobed', label: 'Long Lobed', descriptor: 'Extended lower ear lobe' },
  { id: 'narrow', label: 'Narrow Vertical', descriptor: 'Elongated slim helix' },
];

export const HAIR_OPTIONS: FeatureOption[] = [
  { id: 'short-cropped', label: 'Short Cropped', descriptor: 'Close tapered sides and top' },
  { id: 'wavy-shoulder', label: 'Wavy Shoulder', descriptor: 'Layered medium-long waves' },
  { id: 'bald-shaved', label: 'Bald / Shaved', descriptor: 'Clean cranial dome' },
  { id: 'braided-back', label: 'Braided Back', descriptor: 'Neat sectioned rows pulled back' },
  { id: 'medium-swept', label: 'Medium Swept', descriptor: 'Full side-swept top volume' },
  { id: 'receding-silver', label: 'Receding Side-Part', descriptor: 'High temples with side trim' },
  { id: 'buzz-cut', label: 'Uniform Buzz', descriptor: 'Even ultra-short contour' },
  { id: 'curly-top', label: 'Textured Curly', descriptor: 'Dense coiled crown volume' },
];

export const FACIAL_HAIR_OPTIONS: FeatureOption[] = [
  { id: 'none', label: 'Clean Shaven', descriptor: 'No facial hair' },
  { id: 'full-beard', label: 'Full Trimmed Beard', descriptor: 'Dense mustache and full jaw beard' },
  { id: 'goatee-stubble', label: 'Goatee & Stubble', descriptor: 'Chin/lip shadow with cheek stubble' },
  { id: 'chevron-mustache', label: 'Chevron Mustache', descriptor: 'Prominent upper-lip mustache only' },
  { id: 'short-boxed-beard', label: 'Short Boxed Beard', descriptor: 'Neatly edged jawline beard' },
  { id: 'stubble-light', label: 'Light Stubble', descriptor: 'Sparse lower-face stubble' },
];

export const SKIN_TONES: ColorOption[] = [
  { id: 'fair-ivory', label: 'Fair Ivory', hex: '#F3D8C7', shadowHex: '#D8B19B' },
  { id: 'light-peach', label: 'Light Peach', hex: '#E8C1A8', shadowHex: '#C89B7E' },
  { id: 'olive-tan', label: 'Olive Tan', hex: '#CF9E7C', shadowHex: '#A67757' },
  { id: 'medium-warm', label: 'Medium Warm', hex: '#B47D59', shadowHex: '#89593B' },
  { id: 'rich-umber', label: 'Rich Umber', hex: '#88563A', shadowHex: '#623A24' },
  { id: 'deep-espresso', label: 'Deep Espresso', hex: '#593624', shadowHex: '#3B2114' },
];

export const HAIR_COLORS: ColorOption[] = [
  { id: 'jet-black', label: 'Jet Black', hex: '#1B1D22', shadowHex: '#0D0E11' },
  { id: 'dark-brown', label: 'Dark Brown', hex: '#38271E', shadowHex: '#221610' },
  { id: 'auburn', label: 'Auburn Red', hex: '#6E2D1E', shadowHex: '#4A1B11' },
  { id: 'dark-blonde', label: 'Dark Blonde', hex: '#8C704D', shadowHex: '#634D33' },
  { id: 'silver-gray', label: 'Silver Gray', hex: '#949BA6', shadowHex: '#646B75' },
];

export const EYE_COLORS: ColorOption[] = [
  { id: 'dark-brown', label: 'Dark Brown', hex: '#3B2316', shadowHex: '#1D1009' },
  { id: 'hazel-green', label: 'Hazel Green', hex: '#5C6F47', shadowHex: '#39462B' },
  { id: 'steel-blue', label: 'Steel Blue', hex: '#4B7496', shadowHex: '#2D4961' },
  { id: 'amber-brown', label: 'Amber', hex: '#7A4C24', shadowHex: '#4E2E14' },
];

export const DEFAULT_LAYER_TRANSFORMS = (): Record<FeatureLayerKey, LayerTransform> => ({
  faceShape: { offsetX: 0, offsetY: 0, scale: 1, spacing: 0, visible: true },
  ears: { offsetX: 0, offsetY: 0, scale: 1, spacing: 0, visible: true },
  eyes: { offsetX: 0, offsetY: 0, scale: 1, spacing: 0, visible: true },
  eyebrows: { offsetX: 0, offsetY: 0, scale: 1, spacing: 0, visible: true },
  nose: { offsetX: 0, offsetY: 0, scale: 1, spacing: 0, visible: true },
  mouth: { offsetX: 0, offsetY: 0, scale: 1, spacing: 0, visible: true },
  facialHair: { offsetX: 0, offsetY: 0, scale: 1, spacing: 0, visible: true },
  hair: { offsetX: 0, offsetY: 0, scale: 1, spacing: 0, visible: true },
});

export const DEFAULT_LAYER_ORDER: FeatureLayerKey[] = [
  'ears',
  'faceShape',
  'eyes',
  'eyebrows',
  'nose',
  'mouth',
  'facialHair',
  'hair',
];

export function createDefaultSketchConfig(): SketchConfig {
  return {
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
    eyeColor: 'dark-brown',
    sketchMode: 'graphite',
    showGuidelines: true,
    transforms: DEFAULT_LAYER_TRANSFORMS(),
    layerOrder: [...DEFAULT_LAYER_ORDER],
  };
}

export const LAYER_LABELS: Record<FeatureLayerKey, string> = {
  faceShape: 'Face Shape',
  ears: 'Ears',
  eyes: 'Eyes',
  eyebrows: 'Eyebrows',
  nose: 'Nose',
  mouth: 'Lips & Mouth',
  facialHair: 'Facial Hair',
  hair: 'Hair & Crown',
};
