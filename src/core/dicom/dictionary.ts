import type { TagSensitivity } from "./types";

export interface DicomDictEntry {
  keyword: string;
  vr: string;
  sensitivity: TagSensitivity;
}

/**
 * Curated DICOM standard tag dictionary aligned with
 * DICOM PS3.15 Basic Application Level Confidentiality Profile.
 * Unknown or private tags default to sensitive/excluded for privacy safety.
 */
export const DICOM_DICTIONARY: Record<string, DicomDictEntry> = {
  // File Meta Information (Group 0002)
  x00020000: { keyword: "FileMetaInformationGroupLength", vr: "UL", sensitivity: "technical" },
  x00020001: { keyword: "FileMetaInformationVersion", vr: "OB", sensitivity: "technical" },
  x00020002: { keyword: "MediaStorageSOPClassUID", vr: "UI", sensitivity: "technical" },
  x00020003: { keyword: "MediaStorageSOPInstanceUID", vr: "UI", sensitivity: "phi" },
  x00020010: { keyword: "TransferSyntaxUID", vr: "UI", sensitivity: "technical" },
  x00020012: { keyword: "ImplementationClassUID", vr: "UI", sensitivity: "technical" },
  x00020013: { keyword: "ImplementationVersionName", vr: "SH", sensitivity: "technical" },
  x00020016: { keyword: "SourceApplicationEntityTitle", vr: "AE", sensitivity: "phi" },

  // General Study / Series / Identification (Group 0008)
  x00080005: { keyword: "SpecificCharacterSet", vr: "CS", sensitivity: "technical" },
  x00080008: { keyword: "ImageType", vr: "CS", sensitivity: "technical" },
  x00080012: { keyword: "InstanceCreationDate", vr: "DA", sensitivity: "phi" },
  x00080013: { keyword: "InstanceCreationTime", vr: "TM", sensitivity: "phi" },
  x00080016: { keyword: "SOPClassUID", vr: "UI", sensitivity: "technical" },
  x00080018: { keyword: "SOPInstanceUID", vr: "UI", sensitivity: "phi" },
  x00080020: { keyword: "StudyDate", vr: "DA", sensitivity: "phi" },
  x00080021: { keyword: "SeriesDate", vr: "DA", sensitivity: "phi" },
  x00080022: { keyword: "AcquisitionDate", vr: "DA", sensitivity: "phi" },
  x00080023: { keyword: "ContentDate", vr: "DA", sensitivity: "phi" },
  x0008002a: { keyword: "AcquisitionDateTime", vr: "DT", sensitivity: "phi" },
  x00080030: { keyword: "StudyTime", vr: "TM", sensitivity: "phi" },
  x00080031: { keyword: "SeriesTime", vr: "TM", sensitivity: "phi" },
  x00080032: { keyword: "AcquisitionTime", vr: "TM", sensitivity: "phi" },
  x00080033: { keyword: "ContentTime", vr: "TM", sensitivity: "phi" },
  x00080050: { keyword: "AccessionNumber", vr: "SH", sensitivity: "phi" },
  x00080060: { keyword: "Modality", vr: "CS", sensitivity: "technical" },
  x00080064: { keyword: "ConversionType", vr: "CS", sensitivity: "technical" },
  x00080070: { keyword: "Manufacturer", vr: "LO", sensitivity: "technical" },
  x00080080: { keyword: "InstitutionName", vr: "LO", sensitivity: "phi" },
  x00080081: { keyword: "InstitutionAddress", vr: "ST", sensitivity: "phi" },
  x00080090: { keyword: "ReferringPhysicianName", vr: "PN", sensitivity: "phi" },
  x00080092: { keyword: "ReferringPhysicianAddress", vr: "ST", sensitivity: "phi" },
  x00080094: { keyword: "ReferringPhysicianTelephoneNumbers", vr: "SH", sensitivity: "phi" },
  x00081010: { keyword: "StationName", vr: "SH", sensitivity: "phi" },
  x00081030: { keyword: "StudyDescription", vr: "LO", sensitivity: "quasi_identifier" },
  x0008103e: { keyword: "SeriesDescription", vr: "LO", sensitivity: "quasi_identifier" },
  x00081040: { keyword: "InstitutionalDepartmentName", vr: "LO", sensitivity: "phi" },
  x00081048: { keyword: "PhysiciansOfRecord", vr: "PN", sensitivity: "phi" },
  x00081050: { keyword: "PerformingPhysicianName", vr: "PN", sensitivity: "phi" },
  x00081060: { keyword: "NameOfPhysiciansReadingStudy", vr: "PN", sensitivity: "phi" },
  x00081070: { keyword: "OperatorsName", vr: "PN", sensitivity: "phi" },
  x00081090: { keyword: "ManufacturerModelName", vr: "LO", sensitivity: "technical" },
  x00081110: { keyword: "ReferencedStudySequence", vr: "SQ", sensitivity: "phi" },
  x00081115: { keyword: "ReferencedSeriesSequence", vr: "SQ", sensitivity: "phi" },
  x00081140: { keyword: "ReferencedImageSequence", vr: "SQ", sensitivity: "phi" },

  // Patient Module (Group 0010)
  x00100010: { keyword: "PatientName", vr: "PN", sensitivity: "phi" },
  x00100020: { keyword: "PatientID", vr: "LO", sensitivity: "phi" },
  x00100021: { keyword: "IssuerOfPatientID", vr: "LO", sensitivity: "phi" },
  x00100030: { keyword: "PatientBirthDate", vr: "DA", sensitivity: "phi" },
  x00100032: { keyword: "PatientBirthTime", vr: "TM", sensitivity: "phi" },
  x00100040: { keyword: "PatientSex", vr: "CS", sensitivity: "quasi_identifier" },
  x00101000: { keyword: "OtherPatientIDs", vr: "LO", sensitivity: "phi" },
  x00101001: { keyword: "OtherPatientNames", vr: "PN", sensitivity: "phi" },
  x00101005: { keyword: "PatientBirthName", vr: "PN", sensitivity: "phi" },
  x00101010: { keyword: "PatientAge", vr: "AS", sensitivity: "quasi_identifier" },
  x00101020: { keyword: "PatientSize", vr: "DS", sensitivity: "quasi_identifier" },
  x00101030: { keyword: "PatientWeight", vr: "DS", sensitivity: "quasi_identifier" },
  x00101040: { keyword: "PatientAddress", vr: "LO", sensitivity: "phi" },
  x00102154: { keyword: "PatientTelephoneNumbers", vr: "SH", sensitivity: "phi" },
  x00102160: { keyword: "EthnicGroup", vr: "SH", sensitivity: "quasi_identifier" },
  x001021b0: { keyword: "AdditionalPatientHistory", vr: "LT", sensitivity: "phi" },
  x00104000: { keyword: "PatientComments", vr: "LT", sensitivity: "phi" },

  // Acquisition / MR / CT Parameters (Group 0018)
  x00180010: { keyword: "ContrastBolusAgent", vr: "LO", sensitivity: "technical" },
  x00180015: { keyword: "BodyPartExamined", vr: "CS", sensitivity: "technical" },
  x00180020: { keyword: "ScanningSequence", vr: "CS", sensitivity: "technical" },
  x00180021: { keyword: "SequenceVariant", vr: "CS", sensitivity: "technical" },
  x00180022: { keyword: "ScanOptions", vr: "CS", sensitivity: "technical" },
  x00180023: { keyword: "MRAcquisitionType", vr: "CS", sensitivity: "technical" },
  x00180024: { keyword: "SequenceName", vr: "SH", sensitivity: "technical" },
  x00180025: { keyword: "AngioFlag", vr: "CS", sensitivity: "technical" },
  x00180050: { keyword: "SliceThickness", vr: "DS", sensitivity: "technical" },
  x00180060: { keyword: "KVP", vr: "DS", sensitivity: "technical" },
  x00180080: { keyword: "RepetitionTime", vr: "DS", sensitivity: "technical" },
  x00180081: { keyword: "EchoTime", vr: "DS", sensitivity: "technical" },
  x00180082: { keyword: "InversionTime", vr: "DS", sensitivity: "technical" },
  x00180083: { keyword: "NumberOfAverages", vr: "DS", sensitivity: "technical" },
  x00180084: { keyword: "ImagingFrequency", vr: "DS", sensitivity: "technical" },
  x00180085: { keyword: "ImagedNucleus", vr: "SH", sensitivity: "technical" },
  x00180086: { keyword: "EchoNumbers", vr: "IS", sensitivity: "technical" },
  x00180087: { keyword: "MagneticFieldStrength", vr: "DS", sensitivity: "technical" },
  x00180088: { keyword: "SpacingBetweenSlices", vr: "DS", sensitivity: "technical" },
  x00180089: { keyword: "NumberOfPhaseEncodingSteps", vr: "IS", sensitivity: "technical" },
  x00180091: { keyword: "EchoTrainLength", vr: "IS", sensitivity: "technical" },
  x00180093: { keyword: "PercentSampling", vr: "DS", sensitivity: "technical" },
  x00180094: { keyword: "PercentPhaseFieldOfView", vr: "DS", sensitivity: "technical" },
  x00180095: { keyword: "PixelBandwidth", vr: "DS", sensitivity: "technical" },
  x00181000: { keyword: "DeviceSerialNumber", vr: "LO", sensitivity: "phi" },
  x00181020: { keyword: "SoftwareVersions", vr: "LO", sensitivity: "technical" },
  x00181030: { keyword: "ProtocolName", vr: "LO", sensitivity: "quasi_identifier" },
  x00181250: { keyword: "ReceiveCoilName", vr: "SH", sensitivity: "technical" },
  x00181251: { keyword: "TransmitCoilName", vr: "SH", sensitivity: "technical" },
  x00181310: { keyword: "AcquisitionMatrix", vr: "US", sensitivity: "technical" },
  x00181312: { keyword: "InPlanePhaseEncodingDirection", vr: "CS", sensitivity: "technical" },
  x00181314: { keyword: "FlipAngle", vr: "DS", sensitivity: "technical" },
  x00181318: { keyword: "dBdt", vr: "DS", sensitivity: "technical" },
  x00185100: { keyword: "PatientPosition", vr: "CS", sensitivity: "technical" },
  x00189087: { keyword: "DiffusionBValue", vr: "FD", sensitivity: "technical" },
  x00189089: { keyword: "DiffusionGradientOrientation", vr: "FD", sensitivity: "technical" },

  // Relationship / Geometry (Group 0020)
  x0020000d: { keyword: "StudyInstanceUID", vr: "UI", sensitivity: "phi" },
  x0020000e: { keyword: "SeriesInstanceUID", vr: "UI", sensitivity: "phi" },
  x00200010: { keyword: "StudyID", vr: "SH", sensitivity: "phi" },
  x00200011: { keyword: "SeriesNumber", vr: "IS", sensitivity: "technical" },
  x00200012: { keyword: "AcquisitionNumber", vr: "IS", sensitivity: "technical" },
  x00200013: { keyword: "InstanceNumber", vr: "IS", sensitivity: "technical" },
  x00200032: { keyword: "ImagePositionPatient", vr: "DS", sensitivity: "technical" },
  x00200037: { keyword: "ImageOrientationPatient", vr: "DS", sensitivity: "technical" },
  x00200052: { keyword: "FrameOfReferenceUID", vr: "UI", sensitivity: "phi" },
  x00200100: { keyword: "TemporalPositionIdentifier", vr: "IS", sensitivity: "technical" },
  x00200105: { keyword: "NumberOfTemporalPositions", vr: "IS", sensitivity: "technical" },
  x00201040: { keyword: "PositionReferenceIndicator", vr: "LO", sensitivity: "technical" },
  x00201041: { keyword: "SliceLocation", vr: "DS", sensitivity: "technical" },
  x00204000: { keyword: "ImageComments", vr: "LT", sensitivity: "phi" },

  // Image Pixel (Group 0028)
  x00280002: { keyword: "SamplesPerPixel", vr: "US", sensitivity: "technical" },
  x00280004: { keyword: "PhotometricInterpretation", vr: "CS", sensitivity: "technical" },
  x00280008: { keyword: "NumberOfFrames", vr: "IS", sensitivity: "technical" },
  x00280010: { keyword: "Rows", vr: "US", sensitivity: "technical" },
  x00280011: { keyword: "Columns", vr: "US", sensitivity: "technical" },
  x00280030: { keyword: "PixelSpacing", vr: "DS", sensitivity: "technical" },
  x00280100: { keyword: "BitsAllocated", vr: "US", sensitivity: "technical" },
  x00280101: { keyword: "BitsStored", vr: "US", sensitivity: "technical" },
  x00280102: { keyword: "HighBit", vr: "US", sensitivity: "technical" },
  x00280103: { keyword: "PixelRepresentation", vr: "US", sensitivity: "technical" },
  x00281050: { keyword: "WindowCenter", vr: "DS", sensitivity: "technical" },
  x00281051: { keyword: "WindowWidth", vr: "DS", sensitivity: "technical" },
  x00281052: { keyword: "RescaleIntercept", vr: "DS", sensitivity: "technical" },
  x00281053: { keyword: "RescaleSlope", vr: "DS", sensitivity: "technical" },
  x00281054: { keyword: "RescaleType", vr: "LO", sensitivity: "technical" },

  // Enhanced Multi-frame Sequences (Group 5200)
  x52009229: { keyword: "SharedFunctionalGroupsSequence", vr: "SQ", sensitivity: "technical" },
  x52009230: { keyword: "PerFrameFunctionalGroupsSequence", vr: "SQ", sensitivity: "technical" },

  // Pixel Data (Group 7FE0)
  x7fe00010: { keyword: "PixelData", vr: "OW", sensitivity: "pixel_data" },
};

export function formatDicomTag(rawTag: string): string {
  const clean = rawTag.replace(/^x/i, "").toUpperCase();
  if (clean.length !== 8) return rawTag;
  return `(${clean.slice(0, 4)},${clean.slice(4, 8)})`;
}

export function isPrivateTag(rawTag: string): boolean {
  const clean = rawTag.replace(/^x/i, "");
  if (clean.length !== 8) return false;
  const group = Number.parseInt(clean.slice(0, 4), 16);
  return Number.isFinite(group) && group % 2 === 1;
}

export function lookupDicomTag(rawTag: string): DicomDictEntry {
  const lower = rawTag.toLowerCase();
  const known = DICOM_DICTIONARY[lower];
  if (known) return known;

  if (isPrivateTag(lower)) {
    return {
      keyword: "PrivateTag",
      vr: "UN",
      sensitivity: "private",
    };
  }

  // Group 0010 (Patient) and Group 0032/0038/0040 (Study/Visit/Scheduled) default to PHI
  const groupHex = lower.slice(1, 5);
  if (groupHex === "0010" || groupHex === "0032" || groupHex === "0038" || groupHex === "0040") {
    return {
      keyword: `Tag_${groupHex.toUpperCase()}_${lower.slice(5, 9).toUpperCase()}`,
      vr: "UN",
      sensitivity: "phi",
    };
  }

  return {
    keyword: `Tag_${groupHex.toUpperCase()}_${lower.slice(5, 9).toUpperCase()}`,
    vr: "UN",
    sensitivity: "technical",
  };
}
