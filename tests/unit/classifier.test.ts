import { classifySeries } from "@/core/classification/classifier";
import type { ParsedDicomSummary } from "@/core/dicom/types";
import { describe, expect, it } from "vitest";

function makeSummary(overrides: Partial<ParsedDicomSummary>): ParsedDicomSummary {
  return {
    file: { path: "/tmp/a.dcm", name: "a.dcm", parentDir: "study", size: 1024 },
    studyInstanceUid: "1.2.3",
    seriesInstanceUid: "1.2.3.4",
    sopInstanceUid: "1.2.3.4.5",
    sopClassUid: "1.2.840.10008.5.1.4.1.1.4",
    transferSyntaxUid: "1.2.840.10008.1.2.1",
    instanceNumber: 1,
    seriesNumber: 1,
    patientIdKey: "P1",
    patientSex: "F",
    patientAge: "042Y",
    modality: "MR",
    seriesDescription: "",
    protocolName: "",
    sequenceName: "",
    scanningSequence: "",
    sequenceVariant: "",
    imageType: "",
    mrAcquisitionType: "",
    bodyPartExamined: "",
    manufacturer: "SIEMENS",
    manufacturerModelName: "Prisma",
    repetitionTime: null,
    echoTime: null,
    inversionTime: null,
    magneticFieldStrength: 3,
    flipAngle: null,
    sliceThickness: null,
    rows: 256,
    columns: 256,
    numberOfFrames: null,
    hasPixelData: true,
    headerTags: [],
    ...overrides,
  };
}

describe("classifySeries", () => {
  it("classifies Siemens MPRAGE T1 3D Brain accurately", () => {
    const res = classifySeries(
      makeSummary({
        seriesDescription: "t1_mprage_sag_p2_iso",
        mrAcquisitionType: "3D",
        bodyPartExamined: "BRAIN",
      }),
    );
    expect(res.modality).toBe("MR");
    expect(res.sequence).toBe("T1");
    expect(res.acquisition).toBe("3D");
    expect(res.region).toBe("Brain");
  });

  it("classifies FLAIR before generic T2 when both words appear", () => {
    const res = classifySeries(
      makeSummary({
        seriesDescription: "Ax T2 FLAIR 3D SPACE",
        bodyPartExamined: "HEAD",
      }),
    );
    expect(res.sequence).toBe("FLAIR");
    expect(res.acquisition).toBe("3D");
    expect(res.region).toBe("Brain");
  });

  it("classifies ADC separately from DWI", () => {
    const adc = classifySeries(makeSummary({ seriesDescription: "ep2d_diff_3scan_trace_ADC" }));
    const dwi = classifySeries(makeSummary({ seriesDescription: "ep2d_diff_3scan_trace_b1000" }));
    expect(adc.sequence).toBe("ADC");
    expect(dwi.sequence).toBe("DWI");
  });

  it("classifies SWI, TOF, PD, and Localizer", () => {
    expect(classifySeries(makeSummary({ seriesDescription: "SWI_Images" })).sequence).toBe("SWI");
    expect(classifySeries(makeSummary({ seriesDescription: "3D_TOF_MRA_Brain" })).sequence).toBe(
      "TOF",
    );
    expect(classifySeries(makeSummary({ seriesDescription: "Ax PD TSE" })).sequence).toBe("PD");
    expect(classifySeries(makeSummary({ seriesDescription: "AAHScout_MPR" })).sequence).toBe(
      "Localizer",
    );
  });

  it("uses TR/TE/TI physics fallback when text description is cryptic", () => {
    const flair = classifySeries(
      makeSummary({
        seriesDescription: "Series 7",
        repetitionTime: 9000,
        echoTime: 89,
        inversionTime: 2500,
      }),
    );
    expect(flair.sequence).toBe("FLAIR");

    const t1 = classifySeries(
      makeSummary({
        seriesDescription: "Series 2",
        repetitionTime: 500,
        echoTime: 10,
      }),
    );
    expect(t1.sequence).toBe("T1");
  });

  it("returns Unknown rather than fabricating a label when evidence is absent", () => {
    const res = classifySeries(makeSummary({ seriesDescription: "Custom_Scan_01" }));
    expect(res.sequence).toBe("Unknown");
    expect(res.region).toBeNull();
    expect(res.acquisition).toBeNull();
  });

  it("does not force MR sequence labels onto CT series", () => {
    const res = classifySeries(
      makeSummary({
        modality: "CT",
        seriesDescription: "Head Routine 5.0mm",
        bodyPartExamined: "HEAD",
      }),
    );
    expect(res.modality).toBe("CT");
    expect(res.sequence).toBeNull();
    expect(res.region).toBe("Brain");
  });
});
