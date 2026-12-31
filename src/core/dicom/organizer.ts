import { classifySeries } from "../classification/classifier";
import {
  type FilenameOptions,
  deduplicateBatchStems,
  generateSuggestedStem,
} from "../naming/filename";
import type {
  DicomSeriesItem,
  ParsedDicomSummary,
  SeriesWarning,
  SourceFileDescriptor,
} from "./types";

const NON_CONVERTIBLE_MODALITIES = new Set([
  "SR", // Structured Report
  "PR", // Presentation State
  "KO", // Key Object Selection
  "DOC", // Encapsulated Document
  "AU", // Audio
  "ECG", // Waveform
  "RTSTRUCT",
  "RTPLAN",
  "RTDOSE",
]);

const UNSUPPORTED_TRANSFER_SYNTAXES = new Set([
  "1.2.840.10008.1.2.4.100", // MPEG2
  "1.2.840.10008.1.2.4.102", // MPEG4 AVC/H.264
  "1.2.840.10008.1.2.4.103", // MPEG4 BD
]);

interface SeriesBucket {
  studyInstanceUid: string;
  seriesInstanceUid: string;
  subjectGroupingKey: string;
  instances: ParsedDicomSummary[];
  sopMap: Map<string, ParsedDicomSummary>;
  duplicateCount: number;
  conflictCount: number;
}

export interface OrganizeResult {
  series: DicomSeriesItem[];
  duplicateInstanceCount: number;
  conflictInstanceCount: number;
}

/**
 * Groups parsed DICOM instances across arbitrarily nested folders by
 * StudyInstanceUID + SeriesInstanceUID, detects duplicate/conflicting SOPInstanceUIDs,
 * assigns deterministic session-scoped subject IDs (SUB-001, SUB-002, ...),
 * classifies each series, and generates safe editable filenames.
 */
export function organizeDicomSeries(
  parsedInstances: ParsedDicomSummary[],
  namingOptions: FilenameOptions,
  existingSubjectMap?: Map<string, string>,
): OrganizeResult {
  const buckets = new Map<string, SeriesBucket>();
  let totalDuplicates = 0;
  let totalConflicts = 0;

  for (const inst of parsedInstances) {
    const studyUid = inst.studyInstanceUid || `nostudy::${inst.file.parentDir}`;
    const seriesUid =
      inst.seriesInstanceUid || `noseries::${inst.file.parentDir}::${inst.modality}`;
    const bucketKey = `${studyUid}::${seriesUid}`;

    // Subject grouping priority: PatientID (ephemeral key) -> StudyInstanceUID -> parentDir
    const subjectGroupingKey = inst.patientIdKey
      ? `pid::${inst.patientIdKey}`
      : inst.studyInstanceUid
        ? `study::${inst.studyInstanceUid}`
        : `dir::${inst.file.parentDir}`;

    let bucket = buckets.get(bucketKey);
    if (!bucket) {
      bucket = {
        studyInstanceUid: studyUid,
        seriesInstanceUid: seriesUid,
        subjectGroupingKey,
        instances: [],
        sopMap: new Map(),
        duplicateCount: 0,
        conflictCount: 0,
      };
      buckets.set(bucketKey, bucket);
    }

    if (inst.sopInstanceUid) {
      const existing = bucket.sopMap.get(inst.sopInstanceUid);
      if (existing) {
        // Same SOPInstanceUID: check if identical file size & geometry or conflicting data
        const sameSize = existing.file.size === inst.file.size;
        const sameDims = existing.rows === inst.rows && existing.columns === inst.columns;
        const sameInstanceNum = existing.instanceNumber === inst.instanceNumber;
        if (sameSize && sameDims && sameInstanceNum) {
          bucket.duplicateCount += 1;
          totalDuplicates += 1;
          continue; // Deduplicate identical copy
        }
        // Conflicting same-UID instance: flag explicitly and keep distinct entry visible
        bucket.conflictCount += 1;
        totalConflicts += 1;
      } else {
        bucket.sopMap.set(inst.sopInstanceUid, inst);
      }
    }

    bucket.instances.push(inst);
  }

  // Deterministic ordering of buckets before subject assignment
  const sortedBuckets = [...buckets.values()].sort((a, b) => {
    if (a.subjectGroupingKey !== b.subjectGroupingKey) {
      return a.subjectGroupingKey.localeCompare(b.subjectGroupingKey);
    }
    const sa = a.instances[0]?.seriesNumber ?? Number.MAX_SAFE_INTEGER;
    const sb = b.instances[0]?.seriesNumber ?? Number.MAX_SAFE_INTEGER;
    if (sa !== sb) return sa - sb;
    return a.seriesInstanceUid.localeCompare(b.seriesInstanceUid);
  });

  const subjectMap = existingSubjectMap ? new Map(existingSubjectMap) : new Map<string, string>();
  let nextSubjectNum = subjectMap.size + 1;

  const subjectSeriesCounters = new Map<string, number>();

  const draftItems: DicomSeriesItem[] = [];
  for (const bucket of sortedBuckets) {
    // Sort slices by InstanceNumber then filename
    bucket.instances.sort((a, b) => {
      const ia = a.instanceNumber ?? Number.MAX_SAFE_INTEGER;
      const ib = b.instanceNumber ?? Number.MAX_SAFE_INTEGER;
      if (ia !== ib) return ia - ib;
      return a.file.name.localeCompare(b.file.name);
    });

    const rep = bucket.instances[0];
    if (!rep) continue;

    let subjectId = subjectMap.get(bucket.subjectGroupingKey);
    if (!subjectId) {
      subjectId = `SUB-${String(nextSubjectNum).padStart(3, "0")}`;
      nextSubjectNum += 1;
      subjectMap.set(bucket.subjectGroupingKey, subjectId);
    }

    const fallbackIndex = (subjectSeriesCounters.get(subjectId) ?? 0) + 1;
    subjectSeriesCounters.set(subjectId, fallbackIndex);

    const classification = classifySeries(rep);
    const warnings: SeriesWarning[] = [];

    if (bucket.duplicateCount > 0) {
      warnings.push({
        code: "duplicate_sop_dropped",
        messageKey: "warnings.duplicateSopDropped",
        count: bucket.duplicateCount,
      });
    }
    if (bucket.conflictCount > 0) {
      warnings.push({
        code: "conflicting_sop_uid",
        messageKey: "warnings.conflictingSopUid",
        count: bucket.conflictCount,
      });
    }

    let convertible = true;
    let nonConvertibleReason: string | undefined;

    if (NON_CONVERTIBLE_MODALITIES.has(rep.modality)) {
      convertible = false;
      nonConvertibleReason = "warnings.nonConvertibleModality";
      warnings.push({
        code: "non_convertible_modality",
        messageKey: "warnings.nonConvertibleModality",
      });
    } else if (!rep.hasPixelData) {
      convertible = false;
      nonConvertibleReason = "warnings.missingPixelData";
      warnings.push({
        code: "missing_pixel_data",
        messageKey: "warnings.missingPixelData",
      });
    } else if (UNSUPPORTED_TRANSFER_SYNTAXES.has(rep.transferSyntaxUid)) {
      convertible = false;
      nonConvertibleReason = "warnings.unsupportedTransferSyntax";
      warnings.push({
        code: "unsupported_transfer_syntax",
        messageKey: "warnings.unsupportedTransferSyntax",
      });
    }

    const suggestedName = generateSuggestedStem({
      subjectId,
      classification,
      patientSex: rep.patientSex,
      patientAge: rep.patientAge,
      seriesNumber: rep.seriesNumber,
      fallbackSeriesIndex: fallbackIndex,
      options: namingOptions,
    });

    const files: SourceFileDescriptor[] = bucket.instances.map((i) => i.file);
    const totalBytes = files.reduce((acc, f) => acc + f.size, 0);

    draftItems.push({
      id: `${bucket.studyInstanceUid}::${bucket.seriesInstanceUid}`,
      subjectId,
      studyInstanceUid: bucket.studyInstanceUid,
      seriesInstanceUid: bucket.seriesInstanceUid,
      seriesNumber: rep.seriesNumber,
      modality: classification.modality,
      classification,
      patientSex: rep.patientSex,
      patientAge: rep.patientAge,
      instanceCount: files.length,
      totalBytes,
      rows: rep.rows,
      columns: rep.columns,
      numberOfFrames: rep.numberOfFrames,
      tr: rep.repetitionTime,
      te: rep.echoTime,
      ti: rep.inversionTime,
      fieldStrength: rep.magneticFieldStrength,
      sliceThickness: rep.sliceThickness,
      manufacturer: rep.manufacturer,
      transferSyntaxUid: rep.transferSyntaxUid,
      files,
      representativeFile: rep.file,
      convertible,
      nonConvertibleReason,
      warnings,
      suggestedName,
      outputName: suggestedName,
      isCustomName: false,
      selected: convertible,
      status: "ready",
      progress: null,
      artifacts: [],
    });
  }

  // Deduplicate suggested names across the batch
  const dedupedStems = deduplicateBatchStems(draftItems.map((s) => s.suggestedName));
  for (let i = 0; i < draftItems.length; i++) {
    const item = draftItems[i];
    const uniqueStem = dedupedStems[i];
    if (!item || !uniqueStem) continue;
    item.suggestedName = uniqueStem;
    item.outputName = uniqueStem;
  }

  return {
    series: draftItems,
    duplicateInstanceCount: totalDuplicates,
    conflictInstanceCount: totalConflicts,
  };
}
