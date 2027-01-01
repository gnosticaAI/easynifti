import { gunzipSync, gzipSync } from "fflate";
import type { HeaderPrivacyMode, NiftiMetadataSummary, OutputFormat } from "../dicom/types";

const NIFTI1_HEADER_SIZE = 348;
const NIFTI1_EXT_HEADER_SIZE = 352;
const NIFTI2_HEADER_SIZE = 540;

const VALID_NIFTI_DATATYPES = new Set([
  2, // UINT8
  4, // INT16
  8, // INT32
  16, // FLOAT32
  32, // COMPLEX64
  64, // FLOAT64
  128, // RGB24
  256, // INT8
  512, // UINT16
  768, // UINT32
  1024, // INT64
  1280, // UINT64
  1536, // FLOAT128
  1792, // COMPLEX128
  2048, // COMPLEX256
  2304, // RGBA32
]);

function isGzipBuffer(bytes: Uint8Array): boolean {
  return bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
}

function readAsciiZ(bytes: Uint8Array, offset: number, length: number): string {
  const end = Math.min(bytes.length, offset + length);
  let out = "";
  for (let i = offset; i < end; i++) {
    const b = bytes[i] ?? 0;
    if (b === 0) break;
    if (b >= 32 && b <= 126) {
      out += String.fromCharCode(b);
    }
  }
  return out.trim();
}

function writeAsciiZ(bytes: Uint8Array, offset: number, length: number, text: string): void {
  bytes.fill(0, offset, offset + length);
  const maxChars = Math.min(length - 1, text.length);
  for (let i = 0; i < maxChars; i++) {
    const code = text.charCodeAt(i);
    bytes[offset + i] = code >= 32 && code <= 126 ? code : 0x20;
  }
}

/**
 * Keeps only strictly safe numeric acquisition tokens (TE, TR, TI, FA) in descrip
 * and strips all timestamps (Time=...), dates, names, and free text.
 */
function sanitizeTechnicalDescrip(rawDescrip: string): string {
  const parts = rawDescrip
    .split(";")
    .map((p) => p.trim())
    .filter(Boolean);
  const safeParts: string[] = [];
  for (const part of parts) {
    if (/^(TE|TR|TI|FA)=[0-9]+(?:\.[0-9]+)?$/i.test(part)) {
      safeParts.push(part);
    }
  }
  return safeParts.join(";");
}

export interface SanitizedNiftiResult {
  bytes: Uint8Array;
  metadata: NiftiMetadataSummary;
}

/**
 * Validates NIfTI-1 / NIfTI-2 header & voxel payload integrity,
 * strips identifying header fields & NIfTI extensions according to batch privacy mode,
 * and outputs either uncompressed (.nii) or gzip-compressed (.nii.gz) bytes.
 */
export function validateAndSanitizeNifti(
  inputBytes: Uint8Array,
  targetFormat: OutputFormat,
  privacyMode: HeaderPrivacyMode,
): SanitizedNiftiResult {
  if (inputBytes.length < NIFTI1_HEADER_SIZE) {
    throw new Error("Output NIfTI buffer is truncated or empty.");
  }

  let raw = isGzipBuffer(inputBytes) ? gunzipSync(inputBytes) : new Uint8Array(inputBytes);

  if (raw.length < NIFTI1_HEADER_SIZE) {
    throw new Error("Decompressed NIfTI file is smaller than a valid NIfTI header.");
  }

  const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  const sizeofLE = view.getInt32(0, true);
  const sizeofBE = view.getInt32(0, false);

  let isNifti2 = false;
  let littleEndian = true;

  if (sizeofLE === NIFTI1_HEADER_SIZE) {
    littleEndian = true;
  } else if (sizeofBE === NIFTI1_HEADER_SIZE) {
    littleEndian = false;
  } else if (sizeofLE === NIFTI2_HEADER_SIZE) {
    isNifti2 = true;
    littleEndian = true;
  } else if (sizeofBE === NIFTI2_HEADER_SIZE) {
    isNifti2 = true;
    littleEndian = false;
  } else {
    throw new Error(`Invalid NIfTI sizeof_hdr (${sizeofLE}).`);
  }

  if (isNifti2) {
    // Validate NIfTI-2 magic at bytes 4..8 ("n+2\0" or "ni2\0")
    const magic2 = readAsciiZ(raw, 4, 4);
    if (magic2 !== "n+2" && magic2 !== "ni2") {
      throw new Error(`Invalid NIfTI-2 magic signature ("${magic2}").`);
    }
    const datatype = view.getInt16(12, littleEndian);
    const bitpix = view.getInt16(14, littleEndian);
    const ndim = Number(view.getBigInt64(16, littleEndian));
    if (ndim < 1 || ndim > 7 || !VALID_NIFTI_DATATYPES.has(datatype) || bitpix <= 0) {
      throw new Error("Invalid NIfTI-2 dimensions or datatype.");
    }
    const dims: number[] = [];
    const pixdim: number[] = [];
    let voxelCount = 1;
    for (let i = 1; i <= ndim; i++) {
      const d = Number(view.getBigInt64(16 + i * 8, littleEndian));
      if (d <= 0) throw new Error(`Invalid NIfTI-2 dimension at axis ${i}.`);
      dims.push(d);
      voxelCount *= d;
      pixdim.push(view.getFloat64(104 + i * 8, littleEndian));
    }
    const voxOffset = Number(view.getBigInt64(168, littleEndian));
    const qformCode = view.getInt32(344, littleEndian);
    const sformCode = view.getInt32(348, littleEndian);
    const expectedMinBytes = voxOffset + Math.ceil((voxelCount * bitpix) / 8);
    if (raw.length < expectedMinBytes) {
      throw new Error("NIfTI-2 voxel payload is incomplete.");
    }

    // Sanitize NIfTI-2 descrip (bytes 240..320), aux_file (320..344), intent_name (504..520)
    const rawDescrip = readAsciiZ(raw, 240, 80);
    const cleanDescrip =
      privacyMode === "keep_technical" ? sanitizeTechnicalDescrip(rawDescrip) : "";
    writeAsciiZ(raw, 240, 80, cleanDescrip);
    raw.fill(0, 320, 344);
    raw.fill(0, 504, 520);

    // Strip extensions if present
    if (voxOffset > 544 || (raw.length >= 544 && raw[540] !== 0)) {
      const payload = raw.subarray(voxOffset);
      const rebuilt = new Uint8Array(544 + payload.length);
      rebuilt.set(raw.subarray(0, 540), 0);
      rebuilt.fill(0, 540, 544);
      const rebuiltView = new DataView(rebuilt.buffer);
      rebuiltView.setBigInt64(168, BigInt(544), littleEndian);
      rebuilt.set(payload, 544);
      raw = rebuilt;
    }

    const finalBytes = targetFormat === "nii.gz" ? gzipSync(raw, { level: 6 }) : raw;
    return {
      bytes: finalBytes,
      metadata: {
        dims,
        pixdim,
        datatype,
        bitpix,
        qformCode,
        sformCode,
        hasSpatialOrientation: qformCode > 0 || sformCode > 0,
        is4D: dims.length >= 4 && (dims[3] ?? 1) > 1,
        volumeCount: dims.length >= 4 ? (dims[3] ?? 1) : 1,
        compressed: targetFormat === "nii.gz",
        byteLength: finalBytes.length,
        descrip: cleanDescrip,
      },
    };
  }

  // NIfTI-1 validation
  const magic = readAsciiZ(raw, 344, 4);
  if (magic !== "n+1" && magic !== "ni1") {
    throw new Error(`Invalid NIfTI-1 magic signature ("${magic}").`);
  }

  const ndim = view.getInt16(40, littleEndian);
  const datatype = view.getInt16(70, littleEndian);
  const bitpix = view.getInt16(72, littleEndian);
  const qformCode = view.getInt16(252, littleEndian);
  const sformCode = view.getInt16(254, littleEndian);
  const voxOffset = Math.max(
    NIFTI1_EXT_HEADER_SIZE,
    Math.floor(view.getFloat32(108, littleEndian)),
  );

  if (ndim < 1 || ndim > 7) {
    throw new Error(`Invalid NIfTI-1 dimension rank (${ndim}).`);
  }
  if (!VALID_NIFTI_DATATYPES.has(datatype) || bitpix <= 0) {
    throw new Error(`Invalid NIfTI-1 datatype (${datatype}) or bitpix (${bitpix}).`);
  }

  const dims: number[] = [];
  const pixdim: number[] = [];
  let voxelCount = 1;
  for (let i = 1; i <= ndim; i++) {
    const d = view.getInt16(40 + i * 2, littleEndian);
    if (d <= 0) {
      throw new Error(`Invalid NIfTI-1 dimension size (${d}) at axis ${i}.`);
    }
    dims.push(d);
    voxelCount *= d;
    pixdim.push(Number(view.getFloat32(76 + i * 4, littleEndian).toFixed(4)));
  }

  const expectedPayloadBytes = Math.ceil((voxelCount * bitpix) / 8);
  if (magic === "n+1" && raw.length < voxOffset + expectedPayloadBytes) {
    throw new Error(
      `NIfTI-1 payload truncated (expected at least ${voxOffset + expectedPayloadBytes} bytes, got ${raw.length}).`,
    );
  }

  // Privacy sanitization of NIfTI-1 header text fields:
  // data_type[10] (4..14), db_name[18] (14..32), descrip[80] (148..228),
  // aux_file[24] (228..252), intent_name[16] (328..344)
  raw.fill(0, 4, 14);
  raw.fill(0, 14, 32);

  const rawDescrip = readAsciiZ(raw, 148, 80);
  const cleanDescrip = privacyMode === "keep_technical" ? sanitizeTechnicalDescrip(rawDescrip) : "";
  writeAsciiZ(raw, 148, 80, cleanDescrip);
  raw.fill(0, 228, 252);
  raw.fill(0, 328, 344);

  // Strip NIfTI-1 header extensions (bytes 348..voxOffset) if any exist
  const hasExtension = raw.length >= NIFTI1_EXT_HEADER_SIZE && raw[348] !== 0;
  if (magic === "n+1" && (hasExtension || voxOffset > NIFTI1_EXT_HEADER_SIZE)) {
    const payload = raw.subarray(voxOffset);
    const rebuilt = new Uint8Array(NIFTI1_EXT_HEADER_SIZE + payload.length);
    rebuilt.set(raw.subarray(0, NIFTI1_HEADER_SIZE), 0);
    rebuilt.fill(0, NIFTI1_HEADER_SIZE, NIFTI1_EXT_HEADER_SIZE);
    const rebuiltView = new DataView(rebuilt.buffer);
    rebuiltView.setFloat32(108, NIFTI1_EXT_HEADER_SIZE, littleEndian);
    rebuilt.set(payload, NIFTI1_EXT_HEADER_SIZE);
    raw = rebuilt;
  } else if (raw.length >= NIFTI1_EXT_HEADER_SIZE) {
    raw.fill(0, NIFTI1_HEADER_SIZE, NIFTI1_EXT_HEADER_SIZE);
  }

  const finalBytes = targetFormat === "nii.gz" ? gzipSync(raw, { level: 6 }) : raw;

  return {
    bytes: finalBytes,
    metadata: {
      dims,
      pixdim,
      datatype,
      bitpix,
      qformCode,
      sformCode,
      hasSpatialOrientation: qformCode > 0 || sformCode > 0,
      is4D: dims.length >= 4 && (dims[3] ?? 1) > 1,
      volumeCount: dims.length >= 4 ? (dims[3] ?? 1) : 1,
      compressed: targetFormat === "nii.gz",
      byteLength: finalBytes.length,
      descrip: cleanDescrip,
    },
  };
}

/**
 * Redacts absolute filesystem paths, DICOM UIDs, and common identifying patterns
 * from dcm2niix log lines before displaying diagnostics to the user.
 */
export function sanitizeDiagnosticLines(lines: string[]): string[] {
  return lines
    .map((line) =>
      line
        // Redact Unix/Windows paths
        .replace(
          /([A-Za-z]:\\[^\s"']+|\/(?:Users|home|Volumes|tmp|var|mnt|input|output)[^\s"']*)/g,
          "[path]",
        )
        // Redact DICOM UIDs
        .replace(/\b\d+(?:\.\d+){4,}\b/g, "[uid]")
        // Redact PatientName / PatientID lines if echoed
        .replace(
          /(Patient(?:Name|ID|BirthDate)|InstitutionName)\s*[:=]\s*[^\n,;]+/gi,
          "$1: [redacted]",
        )
        .trim(),
    )
    .filter(Boolean)
    .slice(-40);
}
