export type OutputFormat = "nii.gz" | "nii";

export type HeaderPrivacyMode = "strict" | "keep_technical";

export type ThemePreference = "light" | "dark" | "system";

export type AppLanguage = "en" | "tr";

export type TagSensitivity = "phi" | "quasi_identifier" | "technical" | "pixel_data" | "private";

export interface AppSettings {
  language: AppLanguage;
  theme: ThemePreference;
  outputFormat: OutputFormat;
  includeSex: boolean;
  includeAge: boolean;
  headerPrivacyMode: HeaderPrivacyMode;
  onboardingCompleted: boolean;
  lastInputDir?: string | null;
  lastOutputDir?: string | null;
}

export interface SourceFileDescriptor {
  path: string;
  name: string;
  parentDir: string;
  size: number;
  /** Present in browser/test mode when File objects come directly from DOM input/drop */
  browserFile?: File;
}

export interface DicomTagEntry {
  tag: string; // e.g. "(0010,0010)"
  rawTag: string; // e.g. "x00100010"
  keyword: string;
  vr: string;
  value: string;
  length: number;
  sensitivity: TagSensitivity;
  depth: number;
  isSequence?: boolean;
  isPrivate?: boolean;
  isBinarySummary?: boolean;
}

export interface ParsedDicomSummary {
  file: SourceFileDescriptor;
  studyInstanceUid: string;
  seriesInstanceUid: string;
  sopInstanceUid: string;
  sopClassUid: string;
  transferSyntaxUid: string;
  instanceNumber: number | null;
  seriesNumber: number | null;
  patientIdKey: string; // Ephemeral in-memory grouping key only; NEVER written to filenames/settings
  patientSex: string; // M | F | O | ""
  patientAge: string; // DICOM AS format e.g. "064Y", "008M", "012W", "005D"
  modality: string;
  seriesDescription: string;
  protocolName: string;
  sequenceName: string;
  scanningSequence: string;
  sequenceVariant: string;
  imageType: string;
  mrAcquisitionType: string; // "2D" | "3D" | ""
  bodyPartExamined: string;
  manufacturer: string;
  manufacturerModelName: string;
  repetitionTime: number | null;
  echoTime: number | null;
  inversionTime: number | null;
  magneticFieldStrength: number | null;
  flipAngle: number | null;
  sliceThickness: number | null;
  rows: number | null;
  columns: number | null;
  numberOfFrames: number | null;
  hasPixelData: boolean;
  headerTags: DicomTagEntry[];
}

export type MRSequenceLabel =
  | "T1"
  | "T2"
  | "FLAIR"
  | "DWI"
  | "ADC"
  | "SWI"
  | "TOF"
  | "PD"
  | "Localizer"
  | "Unknown";

export interface SeriesClassification {
  modality: string;
  sequence: MRSequenceLabel | null; // null for non-MR (e.g. CT)
  acquisition: "2D" | "3D" | null;
  region: string | null;
  evidence: string[];
}

export type SeriesStatus =
  | "scanning"
  | "ready"
  | "queued"
  | "converting"
  | "saving"
  | "completed"
  | "failed"
  | "cancelled";

export interface NiftiMetadataSummary {
  dims: number[];
  pixdim: number[];
  datatype: number;
  bitpix: number;
  qformCode: number;
  sformCode: number;
  hasSpatialOrientation: boolean;
  is4D: boolean;
  volumeCount: number;
  compressed: boolean;
  byteLength: number;
  descrip: string;
}

export interface ConvertedArtifact {
  id: string;
  filename: string;
  path: string;
  format: OutputFormat;
  bytesWritten: number;
  collided: boolean;
  niftiMeta: NiftiMetadataSummary;
  companions: Array<{
    kind: "bval" | "bvec";
    filename: string;
    path: string;
  }>;
  /** In browser fallback mode without Tauri FS, store in-memory Blob URL for quick preview */
  previewBytes?: Uint8Array;
}

export interface SeriesWarning {
  code:
    | "duplicate_sop_dropped"
    | "conflicting_sop_uid"
    | "non_convertible_modality"
    | "missing_pixel_data"
    | "unsupported_transfer_syntax"
    | "partial_conversion";
  messageKey: string;
  count?: number;
}

export interface DicomSeriesItem {
  id: string;
  subjectId: string; // Session-scoped e.g. "SUB-001"
  studyInstanceUid: string;
  seriesInstanceUid: string;
  seriesNumber: number | null;
  modality: string;
  classification: SeriesClassification;
  patientSex: string;
  patientAge: string;
  instanceCount: number;
  totalBytes: number;
  rows: number | null;
  columns: number | null;
  numberOfFrames: number | null;
  tr: number | null;
  te: number | null;
  ti: number | null;
  fieldStrength: number | null;
  sliceThickness: number | null;
  manufacturer: string;
  transferSyntaxUid: string;
  files: SourceFileDescriptor[];
  representativeFile: SourceFileDescriptor;
  convertible: boolean;
  nonConvertibleReason?: string;
  warnings: SeriesWarning[];
  suggestedName: string;
  outputName: string;
  isCustomName: boolean;
  selected: boolean;
  status: SeriesStatus;
  progress: number | null; // 0..1 when real progress is emitted, null otherwise
  errorMessage?: string;
  sanitizedLog?: string[];
  artifacts: ConvertedArtifact[];
}

export interface ScanSummary {
  totalFilesScanned: number;
  dicomFilesFound: number;
  ignoredNonDicomCount: number;
  corruptFileCount: number;
  duplicateInstanceCount: number;
  conflictInstanceCount: number;
  skippedSymlinkCount: number;
}
