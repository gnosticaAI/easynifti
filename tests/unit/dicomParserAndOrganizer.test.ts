import { organizeDicomSeries } from "@/core/dicom/organizer";
import { deriveAgeAtAcquisition, parseDicomFile } from "@/core/dicom/parser";
import type { ParsedDicomSummary } from "@/core/dicom/types";
import { describe, expect, it } from "vitest";
import { buildSyntheticDicom } from "../fixtures/syntheticDicom";

describe("DICOM parser and series organizer", () => {
  it("parses synthetic DICOM, tags PHI accurately, and never leaks PHI into suggested names", () => {
    const bytes = buildSyntheticDicom({
      patientName: "SENSITIVE^PATIENT",
      patientId: "HOSPITAL-MRN-12345",
      institutionName: "Private Medical Center",
      seriesDescription: "t1_mprage_sag_p2_iso",
    });

    const parsed = parseDicomFile(
      { path: "/data/f1.dcm", name: "f1.dcm", parentDir: "folderA", size: bytes.length },
      bytes,
    );

    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const nameTag = parsed.summary.headerTags.find((t) => t.keyword === "PatientName");
    expect(nameTag?.sensitivity).toBe("phi");
    expect(nameTag?.value).toBe("SENSITIVE^PATIENT");

    const organized = organizeDicomSeries([parsed.summary], {
      includeSex: false,
      includeAge: false,
    });
    expect(organized.series).toHaveLength(1);
    const s = organized.series[0];
    expect(s).toBeDefined();
    expect(s?.suggestedName).toBe("SUB-001_MR_T1_3D_Brain_S004");
    expect(s?.suggestedName).not.toContain("SENSITIVE");
    expect(s?.suggestedName).not.toContain("HOSPITAL");
    expect(s?.suggestedName).not.toContain("Private");
  });

  it("ignores non-DICOM files cleanly", () => {
    const pngBytes = new Uint8Array([
      0x89,
      0x50,
      0x4e,
      0x47,
      0x0d,
      0x0a,
      0x1a,
      0x0a,
      ...new Array(40).fill(0),
    ]);
    const res = parseDicomFile(
      { path: "/data/image.png", name: "image.png", parentDir: "data", size: pngBytes.length },
      pngBytes,
    );
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("not_dicom");
  });

  it("merges slices across nested folders, deduplicates identical SOPs, and flags conflicting SOPs", () => {
    const slice1 = buildSyntheticDicom({
      studyUid: "1.2.100",
      seriesUid: "1.2.100.1",
      sopUid: "1.2.100.1.1",
      instanceNumber: "1",
      rows: 16,
      cols: 16,
    });
    const slice1Duplicate = buildSyntheticDicom({
      studyUid: "1.2.100",
      seriesUid: "1.2.100.1",
      sopUid: "1.2.100.1.1",
      instanceNumber: "1",
      rows: 16,
      cols: 16,
    });
    const slice1Conflict = buildSyntheticDicom({
      studyUid: "1.2.100",
      seriesUid: "1.2.100.1",
      sopUid: "1.2.100.1.1",
      instanceNumber: "2",
      rows: 32,
      cols: 32,
    });

    const summaries: ParsedDicomSummary[] = [];
    for (const [idx, buf] of [slice1, slice1Duplicate, slice1Conflict].entries()) {
      const r = parseDicomFile(
        {
          path: `/data/sub${idx}/img_${idx}.dcm`,
          name: `img_${idx}.dcm`,
          parentDir: `sub${idx}`,
          size: buf.length,
        },
        buf,
      );
      if (r.ok) summaries.push(r.summary);
    }

    const org = organizeDicomSeries(summaries, { includeSex: false, includeAge: false });
    expect(org.series).toHaveLength(1);
    expect(org.duplicateInstanceCount).toBe(1);
    expect(org.conflictInstanceCount).toBe(1);
    expect(org.series[0]?.warnings.some((w) => w.code === "duplicate_sop_dropped")).toBe(true);
    expect(org.series[0]?.warnings.some((w) => w.code === "conflicting_sop_uid")).toBe(true);
  });

  it("marks Structured Reports (SR) as non-convertible and unselected by default", () => {
    const srBytes = buildSyntheticDicom({
      modality: "SR",
      includePixelData: false,
    });
    const parsed = parseDicomFile(
      { path: "/data/sr.dcm", name: "sr.dcm", parentDir: "data", size: srBytes.length },
      srBytes,
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const org = organizeDicomSeries([parsed.summary], { includeSex: false, includeAge: false });
    expect(org.series[0]?.convertible).toBe(false);
    expect(org.series[0]?.selected).toBe(false);
  });

  it("derives age at acquisition date cleanly and never guesses missing data", () => {
    expect(deriveAgeAtAcquisition("042Y", "19800101", "20260601", "")).toBe("042Y");
    expect(deriveAgeAtAcquisition("", "19850615", "20260614", "")).toBe("040Y");
    expect(deriveAgeAtAcquisition("", "19850615", "20260615", "")).toBe("041Y");
    expect(deriveAgeAtAcquisition("", "20260110", "", "20260915")).toBe("008M");
    expect(deriveAgeAtAcquisition("", "20260601", "20260612", "")).toBe("011D");
    expect(deriveAgeAtAcquisition("", "19850615", "", "")).toBe("");
    expect(deriveAgeAtAcquisition("", "", "20260615", "")).toBe("");
    expect(deriveAgeAtAcquisition("", "20270101", "20260615", "")).toBe("");
  });
});
