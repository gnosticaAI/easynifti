export interface SyntheticDicomOptions {
  studyUid?: string;
  seriesUid?: string;
  sopUid?: string;
  patientName?: string;
  patientId?: string;
  patientBirthDate?: string;
  patientSex?: string;
  patientAge?: string;
  institutionName?: string;
  modality?: string;
  seriesDescription?: string;
  protocolName?: string;
  mrAcquisitionType?: string;
  bodyPartExamined?: string;
  seriesNumber?: string;
  instanceNumber?: string;
  tr?: string;
  te?: string;
  ti?: string;
  rows?: number;
  cols?: number;
  includePixelData?: boolean;
}

function encodeAscii(text: string): Uint8Array {
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) {
    bytes[i] = text.charCodeAt(i) & 0x7f;
  }
  return bytes;
}

function makeExplicitElement(
  group: number,
  element: number,
  vr: string,
  valueBytes: Uint8Array,
): Uint8Array {
  const longVrs = new Set(["OB", "OW", "OF", "SQ", "UC", "UR", "UT", "UN"]);
  const padByte = vr === "UI" || vr === "OB" || vr === "OW" ? 0x00 : 0x20;
  const paddedLen = valueBytes.length % 2 === 0 ? valueBytes.length : valueBytes.length + 1;
  const isLong = longVrs.has(vr);
  const headerLen = isLong ? 12 : 8;
  const out = new Uint8Array(headerLen + paddedLen);
  const view = new DataView(out.buffer);

  view.setUint16(0, group, true);
  view.setUint16(2, element, true);
  out[4] = vr.charCodeAt(0);
  out[5] = vr.charCodeAt(1);

  if (isLong) {
    view.setUint16(6, 0, true);
    view.setUint32(8, paddedLen, true);
  } else {
    view.setUint16(6, paddedLen, true);
  }

  out.set(valueBytes, headerLen);
  if (paddedLen > valueBytes.length) {
    out[headerLen + valueBytes.length] = padByte;
  }
  return out;
}

function makeStringElement(group: number, element: number, vr: string, val: string): Uint8Array {
  return makeExplicitElement(group, element, vr, encodeAscii(val));
}

function makeUint16Element(group: number, element: number, val: number): Uint8Array {
  const b = new Uint8Array(2);
  new DataView(b.buffer).setUint16(0, val, true);
  return makeExplicitElement(group, element, "US", b);
}

function concatBytes(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((acc, c) => acc + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

/**
 * Generates a valid DICOM Part 10 Explicit VR Little Endian binary buffer
 * with synthetic PHI and imaging geometry for automated unit tests.
 */
export function buildSyntheticDicom(opts: SyntheticDicomOptions = {}): Uint8Array {
  const preamble = new Uint8Array(132);
  preamble[128] = 0x44; // D
  preamble[129] = 0x49; // I
  preamble[130] = 0x43; // C
  preamble[131] = 0x4d; // M

  // Group 0002 Meta Header
  const tsEl = makeStringElement(0x0002, 0x0010, "UI", "1.2.840.10008.1.2.1");
  const metaLenBuf = new Uint8Array(4);
  new DataView(metaLenBuf.buffer).setUint32(0, tsEl.length, true);
  const metaLenEl = makeExplicitElement(0x0002, 0x0000, "UL", metaLenBuf);

  const elements: Uint8Array[] = [
    preamble,
    metaLenEl,
    tsEl,
    makeStringElement(0x0008, 0x0016, "UI", "1.2.840.10008.5.1.4.1.1.4"),
    makeStringElement(0x0008, 0x0018, "UI", opts.sopUid ?? "1.2.826.0.1.3680043.8.498.1001"),
    makeStringElement(0x0008, 0x0020, "DA", "20260401"),
    makeStringElement(0x0008, 0x0060, "CS", opts.modality ?? "MR"),
    makeStringElement(0x0008, 0x0070, "LO", "SIEMENS"),
    makeStringElement(0x0008, 0x0080, "LO", opts.institutionName ?? "Synthetic Research Hospital"),
    makeStringElement(0x0008, 0x103e, "LO", opts.seriesDescription ?? "t1_mprage_sag_p2_iso"),
    makeStringElement(0x0010, 0x0010, "PN", opts.patientName ?? "DOE^JANE"),
    makeStringElement(0x0010, 0x0020, "LO", opts.patientId ?? "MRN-998877"),
    makeStringElement(0x0010, 0x0030, "DA", opts.patientBirthDate ?? "19620514"),
    makeStringElement(0x0010, 0x0040, "CS", opts.patientSex ?? "F"),
    makeStringElement(0x0010, 0x1010, "AS", opts.patientAge ?? "064Y"),
    makeStringElement(0x0018, 0x0015, "CS", opts.bodyPartExamined ?? "BRAIN"),
    makeStringElement(0x0018, 0x0023, "CS", opts.mrAcquisitionType ?? "3D"),
    makeStringElement(0x0018, 0x0080, "DS", opts.tr ?? "2300"),
    makeStringElement(0x0018, 0x0081, "DS", opts.te ?? "2.98"),
  ];

  if (opts.ti) {
    elements.push(makeStringElement(0x0018, 0x0082, "DS", opts.ti));
  }
  if (opts.protocolName) {
    elements.push(makeStringElement(0x0018, 0x1030, "LO", opts.protocolName));
  }

  elements.push(
    makeStringElement(0x0020, 0x000d, "UI", opts.studyUid ?? "1.2.826.0.1.3680043.8.498.100"),
    makeStringElement(0x0020, 0x000e, "UI", opts.seriesUid ?? "1.2.826.0.1.3680043.8.498.200"),
    makeStringElement(0x0020, 0x0011, "IS", opts.seriesNumber ?? "4"),
    makeStringElement(0x0020, 0x0013, "IS", opts.instanceNumber ?? "1"),
  );

  const rows = opts.rows ?? 16;
  const cols = opts.cols ?? 16;
  if (opts.includePixelData !== false) {
    elements.push(
      makeUint16Element(0x0028, 0x0002, 1),
      makeStringElement(0x0028, 0x0004, "CS", "MONOCHROME2"),
      makeUint16Element(0x0028, 0x0010, rows),
      makeUint16Element(0x0028, 0x0011, cols),
      makeUint16Element(0x0028, 0x0100, 16),
      makeUint16Element(0x0028, 0x0101, 16),
      makeUint16Element(0x0028, 0x0102, 15),
      makeUint16Element(0x0028, 0x0103, 0),
    );
    const pixels = new Uint8Array(rows * cols * 2);
    for (let i = 0; i < rows * cols; i++) {
      new DataView(pixels.buffer).setUint16(i * 2, (i * 17) % 4096, true);
    }
    elements.push(makeExplicitElement(0x7fe0, 0x0010, "OW", pixels));
  }

  return concatBytes(elements);
}

/**
 * Generates a valid binary NIfTI-1 (.nii) buffer with optional synthetic PHI in
 * descrip, aux_file, db_name, and NIfTI header extensions for sanitizer testing.
 */
export function buildSyntheticNifti1(opts?: {
  dims?: [number, number, number] | [number, number, number, number];
  descrip?: string;
  auxFile?: string;
  dbName?: string;
  extensionPayload?: string;
}): Uint8Array {
  const dims = opts?.dims ?? [4, 4, 4];
  const ndim = dims.length;
  const voxelCount = dims.reduce((a, b) => a * b, 1);
  const extBytes = opts?.extensionPayload ? encodeAscii(opts.extensionPayload) : new Uint8Array(0);
  const extPaddedLen =
    extBytes.length > 0 ? Math.ceil((extBytes.length + 8) / 16) * 16 : 0;
  const voxOffset = 352 + extPaddedLen;
  const payloadBytes = voxelCount * 2; // INT16 (bitpix = 16)

  const buf = new Uint8Array(voxOffset + payloadBytes);
  const view = new DataView(buf.buffer);

  view.setInt32(0, 348, true); // sizeof_hdr
  if (opts?.dbName) {
    buf.set(encodeAscii(opts.dbName).subarray(0, 17), 14);
  }
  view.setInt16(40, ndim, true);
  for (let i = 0; i < ndim; i++) {
    view.setInt16(40 + (i + 1) * 2, dims[i]!, true);
  }
  view.setInt16(70, 4, true); // DT_INT16
  view.setInt16(72, 16, true); // bitpix
  view.setFloat32(76, 1.0, true);
  view.setFloat32(80, 1.0, true);
  view.setFloat32(84, 1.0, true);
  view.setFloat32(88, 1.2, true);
  view.setFloat32(108, voxOffset, true);
  view.setFloat32(112, 1.0, true); // scl_slope

  if (opts?.descrip) {
    buf.set(encodeAscii(opts.descrip).subarray(0, 79), 148);
  }
  if (opts?.auxFile) {
    buf.set(encodeAscii(opts.auxFile).subarray(0, 23), 228);
  }

  // Magic "n+1\0"
  buf[344] = 0x6e;
  buf[345] = 0x2b;
  buf[346] = 0x31;
  buf[347] = 0x00;

  if (extPaddedLen > 0) {
    buf[348] = 1; // extension present
    view.setInt32(352, extPaddedLen, true);
    view.setInt32(356, 6, true); // ecode = comment
    buf.set(extBytes, 360);
  }

  // Fill voxel payload with deterministic non-zero pattern
  for (let i = 0; i < voxelCount; i++) {
    view.setInt16(voxOffset + i * 2, (i * 31) % 2000, true);
  }

  return buf;
}
