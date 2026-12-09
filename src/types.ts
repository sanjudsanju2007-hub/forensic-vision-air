export type UserRole = 'ROLE_ANALYST' | 'ROLE_INVESTIGATOR' | 'ROLE_SUPERVISOR';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  badgeNumber: string;
  department: string;
}

export type FeatureLayerKey =
  | 'faceShape'
  | 'ears'
  | 'eyes'
  | 'eyebrows'
  | 'nose'
  | 'mouth'
  | 'facialHair'
  | 'hair';

export interface LayerTransform {
  offsetX: number;
  offsetY: number;
  scale: number;
  spacing: number;
  visible: boolean;
}

export interface SketchConfig {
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
  sketchMode: 'graphite' | 'tinted';
  showGuidelines: boolean;
  transforms: Record<FeatureLayerKey, LayerTransform>;
  layerOrder: FeatureLayerKey[];
}

export interface SavedSketch {
  id: string;
  investigationId: string;
  title: string;
  notes: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  config: SketchConfig;
  thumbnailDataUrl: string;
}

export interface ReferenceTraits {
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
}

export interface ReferenceRecord {
  id: string;
  recordCode: string;
  subjectLabel: string;
  ageRange: string;
  genderPresentation: string;
  build: string;
  sourceType: 'synthetic' | 'authorized_upload';
  authorizedBy: string;
  imageUrl: string;
  notes: string;
  traits: ReferenceTraits;
  createdAt: string;
}

export interface Investigation {
  id: string;
  caseCode: string;
  title: string;
  status: 'Active' | 'Pending Review' | 'Archived';
  priority: 'Standard' | 'High' | 'Urgent';
  leadInvestigator: string;
  witnessSummary: string;
  createdAt: string;
  updatedAt: string;
  sketchCount?: number;
  searchCount?: number;
  leadCount?: number;
}

export interface MatchCandidate {
  referenceId: string;
  recordCode: string;
  subjectLabel: string;
  ageRange: string;
  genderPresentation: string;
  sourceType: 'synthetic' | 'authorized_upload';
  imageUrl: string;
  similarityScore: number;
  breakdown: {
    structure: number;
    upperFace: number;
    midFace: number;
    lowerFaceAndHair: number;
  };
  alignmentNotes: string;
  traits: ReferenceTraits;
}

export interface MatchSearchRun {
  id: string;
  investigationId: string;
  sketchId: string | null;
  sketchTitle: string;
  methodUsed: string;
  aiNotice: string;
  performedBy: string;
  createdAt: string;
  results: MatchCandidate[];
}

export interface RecordedLead {
  id: string;
  investigationId: string;
  searchRunId: string;
  referenceId: string;
  recordCode: string;
  similarityScore: number;
  reviewerNotes: string;
  reviewStatus: 'Pending Examiner Review' | 'Corroborated Lead' | 'Excluded After Review';
  recordedBy: string;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorEmail: string;
  actorRole: UserRole;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  createdAt: string;
}

export interface DashboardStats {
  totalSketches: number;
  totalReferences: number;
  totalSearches: number;
  activeInvestigations: number;
  totalLeads: number;
  activitySeries: Array<{
    label: string;
    sketches: number;
    searches: number;
  }>;
  featureDistribution: Array<{
    label: string;
    count: number;
  }>;
  recentInvestigations: Investigation[];
  recentAuditLogs: AuditLogEntry[];
}
