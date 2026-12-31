import type { OutputFormat, SeriesClassification } from "../dicom/types";

export interface FilenameOptions {
  includeSex: boolean;
  includeAge: boolean;
}

const RESERVED_WINDOWS_NAMES = new Set([
  "CON",
  "PRN",
  "AUX",
  "NUL",
  "COM1",
  "COM2",
  "COM3",
  "COM4",
  "COM5",
  "COM6",
  "COM7",
  "COM8",
  "COM9",
  "LPT1",
  "LPT2",
  "LPT3",
  "LPT4",
  "LPT5",
  "LPT6",
  "LPT7",
  "LPT8",
  "LPT9",
]);

/**
 * Formats DICOM PatientAge (AS VR: nnnD, nnnW, nnnM, nnnY) safely without
 * misrepresenting non-year infant ages as years.
 * Examples:
 *  - "064Y" -> "Age064"
 *  - "008M" -> "Age008M"
 *  - "012W" -> "Age012W"
 *  - "005D" -> "Age005D"
 */
export function formatAgeToken(dicomAge: string): string | null {
  const cleaned = dicomAge.trim().toUpperCase();
  const match = /^(\d{1,3})([DWMY])$/.exec(cleaned);
  if (!match?.[1] || !match[2]) return null;
  const numeric = Number.parseInt(match[1], 10);
  const unit = match[2];
  if (!Number.isFinite(numeric) || numeric < 0) return null;
  const padded = String(numeric).padStart(3, "0");
  return unit === "Y" ? `Age${padded}` : `Age${padded}${unit}`;
}

export function formatSexToken(dicomSex: string): string | null {
  const s = dicomSex.trim().toUpperCase();
  if (s === "M" || s === "F" || s === "O") return s;
  return null;
}

export function formatSeriesNumberToken(
  seriesNumber: number | null,
  fallbackIndex: number,
): string {
  const n = seriesNumber !== null && seriesNumber >= 0 ? Math.floor(seriesNumber) : fallbackIndex;
  return `S${String(n).padStart(3, "0")}`;
}

/**
 * Generates deterministic, privacy-safe research filename stem (without extension):
 * {subject}_{modality}_{sequence?}_{acquisition?}_{region?}_{sex?}_{age?}_{series}
 *
 * Never uses PatientName, raw PatientID, InstitutionName, BirthDate, or free text.
 */
export function generateSuggestedStem(params: {
  subjectId: string;
  classification: SeriesClassification;
  patientSex: string;
  patientAge: string;
  seriesNumber: number | null;
  fallbackSeriesIndex: number;
  options: FilenameOptions;
}): string {
  const tokens: string[] = [
    sanitizeToken(params.subjectId) || "SUB-001",
    sanitizeToken(params.classification.modality) || "IMG",
  ];

  if (params.classification.sequence) {
    tokens.push(sanitizeToken(params.classification.sequence));
  }
  if (params.classification.acquisition) {
    tokens.push(params.classification.acquisition);
  }
  if (params.classification.region) {
    tokens.push(sanitizeToken(params.classification.region));
  }

  if (params.options.includeSex) {
    const sex = formatSexToken(params.patientSex);
    if (sex) tokens.push(sex);
  }

  if (params.options.includeAge) {
    const age = formatAgeToken(params.patientAge);
    if (age) tokens.push(age);
  }

  tokens.push(formatSeriesNumberToken(params.seriesNumber, params.fallbackSeriesIndex));

  return sanitizeFilenameStem(tokens.filter(Boolean).join("_"));
}

function sanitizeToken(token: string): string {
  return token.replace(/[^A-Za-z0-9-]/g, "");
}

/**
 * Sanitizes a user-edited or generated filename stem:
 * - Strips extensions (.nii.gz, .nii)
 * - Removes path traversal, slashes, control chars, invalid OS characters
 * - Prevents reserved Windows device names
 */
export function sanitizeFilenameStem(input: string): string {
  let stem = input
    .trim()
    .replace(/\.(nii\.gz|nii)$/i, "")
    .replace(/[\\/:*?"<>|\0\r\n\t]/g, "_")
    .replace(/\.\.+/g, "_")
    .replace(/[^A-Za-z0-9._-]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^[._-]+|[._-]+$/g, "");

  if (!stem) {
    stem = "series";
  }

  if (stem.length > 180) {
    stem = stem.slice(0, 180).replace(/[._-]+$/, "") || "series";
  }

  if (RESERVED_WINDOWS_NAMES.has(stem.toUpperCase())) {
    stem = `_${stem}`;
  }

  return stem;
}

export function formatOutputFilename(stem: string, format: OutputFormat, suffix = ""): string {
  const safeStem = sanitizeFilenameStem(stem);
  const safeSuffix = suffix ? `_${sanitizeFilenameStem(suffix)}` : "";
  return `${safeStem}${safeSuffix}.${format}`;
}

/**
 * Deduplicates a list of output stems within a batch so two series never collide.
 */
export function deduplicateBatchStems(stems: string[]): string[] {
  const seen = new Map<string, number>();
  return stems.map((raw) => {
    const base = sanitizeFilenameStem(raw);
    const key = base.toLowerCase();
    const count = seen.get(key) ?? 0;
    seen.set(key, count + 1);
    if (count === 0) return base;
    return `${base}_${count + 1}`;
  });
}

/**
 * Extract clear suffix when dcm2niix emits multiple volumes for one series
 * (e.g. multi-echo _e1/_e2, phase _ph, real/imaginary, split parts).
 */
export function extractMultiOutputSuffix(
  dcm2niixStem: string,
  basePrefix: string,
  index: number,
  totalCount: number,
): string {
  if (totalCount <= 1) return "";
  let remainder = dcm2niixStem;
  if (remainder.toLowerCase().startsWith(basePrefix.toLowerCase())) {
    remainder = remainder.slice(basePrefix.length);
  }
  const cleaned = remainder.replace(/^[_-]+/, "").trim();
  if (cleaned) {
    return sanitizeFilenameStem(cleaned);
  }
  return `part${index + 1}`;
}
