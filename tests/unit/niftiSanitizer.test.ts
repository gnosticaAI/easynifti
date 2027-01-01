import { sanitizeDiagnosticLines, validateAndSanitizeNifti } from "@/core/nifti/sanitizer";
import { gunzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { buildSyntheticNifti1 } from "../fixtures/syntheticDicom";

describe("NIfTI validator and header privacy sanitizer", () => {
  it("strips all identifying header fields and NIfTI extensions in strict mode while preserving voxel data", () => {
    const dirtyNifti = buildSyntheticNifti1({
      dims: [4, 4, 4],
      descrip: "TE=3.2;Time=142530.123;Patient=DOE^JANE",
      auxFile: "JANE_DOE_AUX",
      dbName: "SECRET_DB_123",
      extensionPayload: "SENSITIVE_EXTENSION_TEXT_MRN_998877",
    });

    const result = validateAndSanitizeNifti(dirtyNifti, "nii.gz", "strict");
    expect(result.metadata.dims).toEqual([4, 4, 4]);
    expect(result.metadata.compressed).toBe(true);
    expect(result.metadata.descrip).toBe("");

    const decompressed = gunzipSync(result.bytes);
    const asText = new TextDecoder("latin1").decode(decompressed.subarray(0, 352));
    expect(asText).not.toContain("DOE");
    expect(asText).not.toContain("JANE");
    expect(asText).not.toContain("SECRET_DB");
    expect(asText).not.toContain("SENSITIVE_EXTENSION");
    expect(asText).not.toContain("Time=");

    // Extension flag must be cleared and vox_offset reset to 352
    expect(decompressed[348]).toBe(0);
    const view = new DataView(
      decompressed.buffer,
      decompressed.byteOffset,
      decompressed.byteLength,
    );
    expect(view.getFloat32(108, true)).toBe(352);

    // Verify voxel data integrity (4*4*4 = 64 INT16 voxels = 128 bytes)
    expect(decompressed.length).toBe(352 + 128);
    expect(view.getInt16(352 + 2, true)).toBe(31);
  });

  it("keeps only numeric technical parameters in keep_technical mode and strips Time/PHI", () => {
    const dirtyNifti = buildSyntheticNifti1({
      dims: [4, 4, 4],
      descrip: "TE=3.2;TR=2300;Time=142530.000;phase=1;Patient=Secret",
      auxFile: "SECRET_AUX",
    });

    const result = validateAndSanitizeNifti(dirtyNifti, "nii", "keep_technical");
    expect(result.metadata.compressed).toBe(false);
    expect(result.metadata.descrip).toBe("TE=3.2;TR=2300");

    const headerText = new TextDecoder("latin1").decode(result.bytes.subarray(0, 352));
    expect(headerText).not.toContain("142530");
    expect(headerText).not.toContain("Secret");
    expect(headerText).not.toContain("SECRET_AUX");
  });

  it("rejects truncated or corrupted NIfTI payloads", () => {
    const broken = new Uint8Array(100);
    expect(() => validateAndSanitizeNifti(broken, "nii.gz", "strict")).toThrow();

    const valid = buildSyntheticNifti1({ dims: [4, 4, 4] });
    const truncated = valid.subarray(0, 360);
    expect(() => validateAndSanitizeNifti(truncated, "nii", "strict")).toThrow();
  });

  it("sanitizes filesystem paths and DICOM UIDs from diagnostic logs", () => {
    const lines = sanitizeDiagnosticLines([
      "Warning: /Users/drsmith/patients/JaneDoe/scan.dcm has UID 1.2.840.113619.2.55.3.123456",
      "PatientName: DOE^JANE",
    ]);
    expect(lines[0]).not.toContain("drsmith");
    expect(lines[0]).not.toContain("JaneDoe");
    expect(lines[0]).not.toContain("1.2.840.113619");
    expect(lines[1]).not.toContain("DOE^JANE");
  });

  it("detects valid vs missing qform/sform spatial orientation headers", () => {
    const withOrientation = buildSyntheticNifti1({ dims: [4, 4, 4] });
    const view1 = new DataView(withOrientation.buffer);
    view1.setInt16(252, 1, true); // qform_code = 1
    view1.setInt16(254, 1, true); // sform_code = 1
    const res1 = validateAndSanitizeNifti(withOrientation, "nii", "strict");
    expect(res1.metadata.qformCode).toBe(1);
    expect(res1.metadata.sformCode).toBe(1);
    expect(res1.metadata.hasSpatialOrientation).toBe(true);

    const withoutOrientation = buildSyntheticNifti1({ dims: [4, 4, 4] });
    const view0 = new DataView(withoutOrientation.buffer);
    view0.setInt16(252, 0, true);
    view0.setInt16(254, 0, true);
    const res0 = validateAndSanitizeNifti(withoutOrientation, "nii", "strict");
    expect(res0.metadata.qformCode).toBe(0);
    expect(res0.metadata.sformCode).toBe(0);
    expect(res0.metadata.hasSpatialOrientation).toBe(false);
  });
});
