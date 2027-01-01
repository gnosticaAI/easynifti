import dicomParser from "dicom-parser";
import { formatDicomTag, isPrivateTag, lookupDicomTag } from "./dictionary";
import type { DicomTagEntry, ParsedDicomSummary, SourceFileDescriptor } from "./types";

const BINARY_VRS = new Set(["OB", "OW", "OF", "OD", "OL", "OV", "UN"]);
const MAX_SEQUENCE_DEPTH = 4;
const MAX_SEQUENCE_ITEMS_SHOWN = 20;
const MAX_STRING_PREVIEW_LEN = 256;

const EXPLICIT_TS_UIDS = new Set([
  "1.2.840.10008.1.2.1", // Explicit VR Little Endian
  "1.2.840.10008.1.2.2", // Explicit VR Big Endian
]);

export function hasDicomPart10Preamble(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 132 &&
    bytes[128] === 0x44 && // D
    bytes[129] === 0x49 && // I
    bytes[130] === 0x43 && // C
    bytes[131] === 0x4d // M
  );
}

/**
 * Quick check to reject obvious non-DICOM files (PNG, JPEG, PDF, ZIP, GZIP, text, JSON, XML)
 * before attempting a DICOM parse.
 */
export function isLikelyNonDicom(bytes: Uint8Array): boolean {
  if (bytes.length < 32) return true;
  if (hasDicomPart10Preamble(bytes)) return false;

  // Common magic signatures that are definitely not DICOM
  // PNG
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return true;
  // JPEG
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return true;
  // GZIP
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) return true;
  // ZIP
  if (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) return true;
  // PDF
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) return true;
  // NIfTI-1 (.nii)
  if (
    bytes.length >= 348 &&
    bytes[344] === 0x6e && // n
    (bytes[345] === 0x2b || bytes[345] === 0x69) && // + or i
    bytes[346] === 0x31 && // 1
    bytes[347] === 0x00
  ) {
    return true;
  }

  // Legacy Part-10-less DICOM usually starts with group 0x0008 (little endian: 08 00) or 0x0002
  const b0 = bytes[0] ?? 0;
  const b1 = bytes[1] ?? 0;
  const firstGroupLE = b0 | (b1 << 8);
  if (firstGroupLE === 0x0008 || firstGroupLE === 0x0002 || firstGroupLE === 0x0010) {
    return false;
  }
  return true;
}

function readSafeString(dataSet: dicomParser.DataSet, tag: string): string {
  try {
    const val = dataSet.string(tag);
    return val ? val.replace(/\0/g, "").trim() : "";
  } catch {
    return "";
  }
}

function readSafeNumber(dataSet: dicomParser.DataSet, tag: string): number | null {
  try {
    const el = dataSet.elements[tag];
    if (!el) return null;
    if (el.vr === "US" && el.length >= 2) return dataSet.uint16(tag) ?? null;
    if (el.vr === "SS" && el.length >= 2) return dataSet.int16(tag) ?? null;
    if (el.vr === "UL" && el.length >= 4) return dataSet.uint32(tag) ?? null;
    if (el.vr === "SL" && el.length >= 4) return dataSet.int32(tag) ?? null;
    if (el.vr === "FL" && el.length >= 4) return dataSet.float(tag) ?? null;
    if (el.vr === "FD" && el.length >= 8) return dataSet.double(tag) ?? null;
    const str = readSafeString(dataSet, tag);
    if (!str) return null;
    const first = str.split("\\")[0]?.trim() ?? "";
    const parsed = Number(first);
    return Number.isFinite(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function formatElementValue(
  dataSet: dicomParser.DataSet,
  tag: string,
  el: dicomParser.Element,
  vr: string,
): { value: string; isBinarySummary?: boolean } {
  if (tag === "x7fe00010") {
    const kb = (el.length / 1024).toFixed(1);
    return {
      value: `[Pixel Data · ${el.length.toLocaleString()} bytes (${kb} KB)]`,
      isBinarySummary: true,
    };
  }

  if (el.items && el.items.length > 0) {
    return {
      value: `[Sequence · ${el.items.length} item${el.items.length === 1 ? "" : "s"}]`,
    };
  }

  if (BINARY_VRS.has(vr)) {
    // Attempt readable ASCII decode only for short private/UN fields
    if (el.length > 0 && el.length <= 64) {
      try {
        const raw = dataSet.string(tag) ?? "";
        if (raw.length > 0 && /^[\x20-\x7e\r\n\t]+$/.test(raw)) {
          return { value: raw.trim() };
        }
      } catch {
        // Fall through to binary summary
      }
    }
    return {
      value: `[Binary ${vr} · ${el.length.toLocaleString()} bytes]`,
      isBinarySummary: true,
    };
  }

  try {
    switch (vr) {
      case "US": {
        const count = Math.min(Math.floor(el.length / 2), 8);
        const vals: number[] = [];
        for (let i = 0; i < count; i++) {
          const v = dataSet.uint16(tag, i);
          if (v !== undefined) vals.push(v);
        }
        return { value: vals.join("\\") };
      }
      case "SS": {
        const count = Math.min(Math.floor(el.length / 2), 8);
        const vals: number[] = [];
        for (let i = 0; i < count; i++) {
          const v = dataSet.int16(tag, i);
          if (v !== undefined) vals.push(v);
        }
        return { value: vals.join("\\") };
      }
      case "UL": {
        const v = dataSet.uint32(tag);
        return { value: v !== undefined ? String(v) : "" };
      }
      case "SL": {
        const v = dataSet.int32(tag);
        return { value: v !== undefined ? String(v) : "" };
      }
      case "FL": {
        const count = Math.min(Math.floor(el.length / 4), 8);
        const vals: string[] = [];
        for (let i = 0; i < count; i++) {
          const v = dataSet.float(tag, i);
          if (v !== undefined) vals.push(Number(v.toPrecision(6)).toString());
        }
        return { value: vals.join("\\") };
      }
      case "FD": {
        const count = Math.min(Math.floor(el.length / 8), 8);
        const vals: string[] = [];
        for (let i = 0; i < count; i++) {
          const v = dataSet.double(tag, i);
          if (v !== undefined) vals.push(Number(v.toPrecision(7)).toString());
        }
        return { value: vals.join("\\") };
      }
      default: {
        const s = readSafeString(dataSet, tag);
        if (s.length > MAX_STRING_PREVIEW_LEN) {
          return { value: `${s.slice(0, MAX_STRING_PREVIEW_LEN)}…` };
        }
        return { value: s };
      }
    }
  } catch {
    return { value: `[Unreadable ${vr} · ${el.length} bytes]`, isBinarySummary: true };
  }
}

function extractTagsRecursive(
  dataSet: dicomParser.DataSet,
  depth: number,
  out: DicomTagEntry[],
): void {
  const keys = Object.keys(dataSet.elements).sort();
  for (const rawTag of keys) {
    const el = dataSet.elements[rawTag];
    if (!el) continue;

    const dict = lookupDicomTag(rawTag);
    const vr = el.vr || dict.vr || "UN";
    const isSeq = Boolean(el.items) || vr === "SQ";
    const formatted = formatElementValue(dataSet, rawTag, el, vr);

    out.push({
      tag: formatDicomTag(rawTag),
      rawTag,
      keyword: dict.keyword,
      vr,
      value: formatted.value,
      length: el.length,
      sensitivity: dict.sensitivity,
      depth,
      isSequence: isSeq,
      isPrivate: isPrivateTag(rawTag),
      isBinarySummary: formatted.isBinarySummary,
    });

    if (isSeq && el.items && depth < MAX_SEQUENCE_DEPTH) {
      const limit = Math.min(el.items.length, MAX_SEQUENCE_ITEMS_SHOWN);
      for (let i = 0; i < limit; i++) {
        const item = el.items[i];
        if (item?.dataSet) {
          extractTagsRecursive(item.dataSet, depth + 1, out);
        }
      }
      if (el.items.length > limit) {
        out.push({
          tag: "(FFFE,E000)",
          rawTag: "xfffe0000",
          keyword: "SequenceItemsTruncated",
          vr: "SQ",
          value: `… +${el.items.length - limit} more sequence items`,
          length: 0,
          sensitivity: "technical",
          depth: depth + 1,
        });
      }
    }
  }
}

export function parseDicomTags(bytes: Uint8Array, stopAtPixelData = true): DicomTagEntry[] {
  const dataSet = parseRawDataSet(bytes, stopAtPixelData);
  const tags: DicomTagEntry[] = [];
  extractTagsRecursive(dataSet, 0, tags);
  return tags;
}

function parseRawDataSet(bytes: Uint8Array, stopAtPixelData: boolean): dicomParser.DataSet {
  const options: { untilTag?: string; TransferSyntaxUID?: string } = {};
  if (stopAtPixelData) {
    options.untilTag = "x7fe00010";
  }

  if (hasDicomPart10Preamble(bytes)) {
    return dicomParser.parseDicom(bytes, options);
  }

  // Fallback for legacy Part-10-less DICOM files
  try {
    return dicomParser.parseDicom(bytes, {
      ...options,
      TransferSyntaxUID: "1.2.840.10008.1.2.1",
    });
  } catch {
    return dicomParser.parseDicom(bytes, {
      ...options,
      TransferSyntaxUID: "1.2.840.10008.1.2",
    });
  }
}

export type ParseDicomFileResult =
  | { ok: true; summary: ParsedDicomSummary }
  | { ok: false; reason: "not_dicom" | "corrupt" };

function parseDicomDateYmd(raw: string): { y: number; m: number; d: number } | null {
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(raw.trim());
  if (!m?.[1] || !m[2] || !m[3]) return null;
  const y = Number.parseInt(m[1], 10);
  const mo = Number.parseInt(m[2], 10);
  const d = Number.parseInt(m[3], 10);
  if (y < 1850 || y > 2200 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const check = new Date(Date.UTC(y, mo - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) {
    return null;
  }
  return { y, m: mo, d };
}

/**
 * Deterministically derives age at acquisition date (in DICOM AS format: nnnY/nnnM/nnnD)
 * when PatientAge (0010,1010) is absent but both PatientBirthDate and AcquisitionDate/StudyDate
 * are explicitly present. Never exports birth dates and never estimates missing data.
 */
export function deriveAgeAtAcquisition(
  patientAgeTag: string,
  birthDateTag: string,
  acquisitionDateTag: string,
  studyDateTag: string,
): string {
  const direct = patientAgeTag.trim().toUpperCase();
  if (/^\d{1,3}[DWMY]$/.test(direct)) {
    return direct;
  }

  const birth = parseDicomDateYmd(birthDateTag);
  const ref = parseDicomDateYmd(acquisitionDateTag) ?? parseDicomDateYmd(studyDateTag);
  if (!birth || !ref) return "";

  const birthMs = Date.UTC(birth.y, birth.m - 1, birth.d);
  const refMs = Date.UTC(ref.y, ref.m - 1, ref.d);
  if (refMs < birthMs) return "";

  let years = ref.y - birth.y;
  if (ref.m < birth.m || (ref.m === birth.m && ref.d < birth.d)) {
    years -= 1;
  }
  if (years >= 1) {
    return `${String(Math.min(999, years)).padStart(3, "0")}Y`;
  }

  let months = (ref.y - birth.y) * 12 + (ref.m - birth.m);
  if (ref.d < birth.d) {
    months -= 1;
  }
  if (months >= 1) {
    return `${String(Math.min(999, months)).padStart(3, "0")}M`;
  }

  const days = Math.floor((refMs - birthMs) / 86_400_000);
  return `${String(Math.min(999, days)).padStart(3, "0")}D`;
}

export function parseDicomFile(
  file: SourceFileDescriptor,
  bytes: Uint8Array,
): ParseDicomFileResult {
  if (isLikelyNonDicom(bytes)) {
    return { ok: false, reason: "not_dicom" };
  }

  let dataSet: dicomParser.DataSet;
  try {
    dataSet = parseRawDataSet(bytes, true);
  } catch {
    return {
      ok: false,
      reason: hasDicomPart10Preamble(bytes) ? "corrupt" : "not_dicom",
    };
  }

  const sopClassUid = readSafeString(dataSet, "x00080016") || readSafeString(dataSet, "x00020002");
  const modality = readSafeString(dataSet, "x00080060").toUpperCase();
  const studyInstanceUid = readSafeString(dataSet, "x0020000d");
  const seriesInstanceUid = readSafeString(dataSet, "x0020000e");
  const sopInstanceUid =
    readSafeString(dataSet, "x00080018") || readSafeString(dataSet, "x00020003");

  // Confirm we actually parsed a DICOM object (must have at least modality or a core UID)
  if (!modality && !studyInstanceUid && !seriesInstanceUid && !sopClassUid) {
    return { ok: false, reason: "not_dicom" };
  }

  // Extract tags (skipping pixel data bytes)
  const headerTags: DicomTagEntry[] = [];
  extractTagsRecursive(dataSet, 0, headerTags);

  const transferSyntaxUid = readSafeString(dataSet, "x00020010") || "1.2.840.10008.1.2";
  const rows = readSafeNumber(dataSet, "x00280010");
  const columns = readSafeNumber(dataSet, "x00280011");
  const hasPixelData =
    Boolean(dataSet.elements.x7fe00010) ||
    (rows !== null && rows > 0 && columns !== null && columns > 0);

  // Also check SharedFunctionalGroupsSequence (5200,9229) for enhanced multi-frame TR/TE/TI
  let tr = readSafeNumber(dataSet, "x00180080");
  let te = readSafeNumber(dataSet, "x00180081");
  const ti = readSafeNumber(dataSet, "x00180082");
  let sliceThickness = readSafeNumber(dataSet, "x00180050");

  const sharedSeq = dataSet.elements.x52009229?.items?.[0]?.dataSet;
  if (sharedSeq) {
    const timing = sharedSeq.elements.x00189112?.items?.[0]?.dataSet;
    if (timing && tr === null) tr = readSafeNumber(timing, "x00180080");
    const echo = sharedSeq.elements.x00189114?.items?.[0]?.dataSet;
    if (echo && te === null) te = readSafeNumber(echo, "x00189082");
    const pixelMeasures = sharedSeq.elements.x00289110?.items?.[0]?.dataSet;
    if (pixelMeasures && sliceThickness === null) {
      sliceThickness = readSafeNumber(pixelMeasures, "x00180050");
    }
  }

  const rawSex = readSafeString(dataSet, "x00100040").toUpperCase();
  const patientSex = rawSex === "M" || rawSex === "F" || rawSex === "O" ? rawSex : "";

  const patientAge = deriveAgeAtAcquisition(
    readSafeString(dataSet, "x00101010"),
    readSafeString(dataSet, "x00100030"),
    readSafeString(dataSet, "x00080022"),
    readSafeString(dataSet, "x00080020"),
  );

  const patientIdKey = readSafeString(dataSet, "x00100020").trim();
  const explicitTransfer = EXPLICIT_TS_UIDS.has(transferSyntaxUid);
  void explicitTransfer;

  return {
    ok: true,
    summary: {
      file,
      studyInstanceUid,
      seriesInstanceUid,
      sopInstanceUid,
      sopClassUid,
      transferSyntaxUid,
      instanceNumber: readSafeNumber(dataSet, "x00200013"),
      seriesNumber: readSafeNumber(dataSet, "x00200011"),
      patientIdKey,
      patientSex,
      patientAge,
      modality: modality || "OT",
      seriesDescription: readSafeString(dataSet, "x0008103e"),
      protocolName: readSafeString(dataSet, "x00181030"),
      sequenceName: readSafeString(dataSet, "x00180024"),
      scanningSequence: readSafeString(dataSet, "x00180020"),
      sequenceVariant: readSafeString(dataSet, "x00180021"),
      imageType: readSafeString(dataSet, "x00080008"),
      mrAcquisitionType: readSafeString(dataSet, "x00180023").toUpperCase(),
      bodyPartExamined: readSafeString(dataSet, "x00180015"),
      manufacturer: readSafeString(dataSet, "x00080070"),
      manufacturerModelName: readSafeString(dataSet, "x00081090"),
      repetitionTime: tr,
      echoTime: te,
      inversionTime: ti,
      magneticFieldStrength: readSafeNumber(dataSet, "x00180087"),
      flipAngle: readSafeNumber(dataSet, "x00181314"),
      sliceThickness,
      rows,
      columns,
      numberOfFrames: readSafeNumber(dataSet, "x00280008"),
      hasPixelData,
      headerTags,
    },
  };
}
