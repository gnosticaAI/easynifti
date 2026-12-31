import { describe, expect, it } from "vitest";
import {
  deduplicateBatchStems,
  extractMultiOutputSuffix,
  formatAgeToken,
  formatOutputFilename,
  generateSuggestedStem,
  sanitizeFilenameStem,
} from "@/core/naming/filename";

describe("research filename generator & sanitizer", () => {
  it("generates default privacy-safe filenames without sex or age", () => {
    const stem = generateSuggestedStem({
      subjectId: "SUB-001",
      classification: {
        modality: "MR",
        sequence: "T1",
        acquisition: "3D",
        region: "Brain",
        evidence: [],
      },
      patientSex: "F",
      patientAge: "064Y",
      seriesNumber: 4,
      fallbackSeriesIndex: 1,
      options: { includeSex: false, includeAge: false },
    });
    expect(stem).toBe("SUB-001_MR_T1_3D_Brain_S004");
  });

  it("includes Sex and Age when explicitly enabled and preserves non-year age units", () => {
    const adult = generateSuggestedStem({
      subjectId: "SUB-002",
      classification: {
        modality: "MR",
        sequence: "FLAIR",
        acquisition: "3D",
        region: "Brain",
        evidence: [],
      },
      patientSex: "F",
      patientAge: "064Y",
      seriesNumber: 3,
      fallbackSeriesIndex: 1,
      options: { includeSex: true, includeAge: true },
    });
    expect(adult).toBe("SUB-002_MR_FLAIR_3D_Brain_F_Age064_S003");

    expect(formatAgeToken("008M")).toBe("Age008M");
    expect(formatAgeToken("012W")).toBe("Age012W");
    expect(formatAgeToken("005D")).toBe("Age005D");
    expect(formatAgeToken("")).toBeNull();
  });

  it("sanitizes path traversal, invalid characters, and Windows reserved device names", () => {
    expect(sanitizeFilenameStem("../../etc/passwd")).toBe("etc_passwd");
    expect(sanitizeFilenameStem("CON")).toBe("_CON");
    expect(sanitizeFilenameStem("SUB-001_T1.nii.gz")).toBe("SUB-001_T1");
    expect(sanitizeFilenameStem("   ///   ")).toBe("series");
    expect(formatOutputFilename("SUB-001_MR_T1_S001", "nii.gz")).toBe(
      "SUB-001_MR_T1_S001.nii.gz",
    );
  });

  it("deduplicates colliding stems within a batch with _2, _3", () => {
    expect(deduplicateBatchStems(["SUB-001_T1", "SUB-001_T1", "SUB-001_T1"])).toEqual([
      "SUB-001_T1",
      "SUB-001_T1_2",
      "SUB-001_T1_3",
    ]);
  });

  it("extracts multi-echo/multi-output suffixes cleanly", () => {
    expect(extractMultiOutputSuffix("volume_e1", "volume", 0, 2)).toBe("e1");
    expect(extractMultiOutputSuffix("volume_e2_ph", "volume", 1, 2)).toBe("e2_ph");
    expect(extractMultiOutputSuffix("volume", "volume", 0, 1)).toBe("");
  });
});
