import { describe, expect, it } from "vitest";
import type { ConversionEngine } from "@/adapters/dcm2niix/engine";
import { PauseController, runSequentialConversionBatch } from "@/core/queue/conversionQueue";
import { buildSyntheticDicom, buildSyntheticNifti1 } from "../fixtures/syntheticDicom";

describe("sequential async conversion queue", () => {
  it("converts valid series, isolates per-series failures, and emits no JSON sidecar", async () => {
    const dicomBytes = buildSyntheticDicom();
    const makeBrowserFile = (name: string) => {
      const ab = new ArrayBuffer(dicomBytes.byteLength);
      new Uint8Array(ab).set(dicomBytes);
      return new File([ab], name);
    };

    const callOrder: string[] = [];
    const fakeEngine: ConversionEngine = {
      id: "mock",
      async convertFiles(files) {
        callOrder.push(`start:${files.length}`);
        if (files.length === 2) {
          return {
            volumes: [],
            exitCode: 4,
            partial: false,
            sanitizedLog: ["Corrupt file detected"],
            errorMessage: "Simulated corrupt series",
          };
        }
        return {
          volumes: [
            {
              stem: "volume",
              imageBytes: buildSyntheticNifti1({
                dims: [4, 4, 4],
                descrip: "TE=2.9;Patient=HIDDEN",
              }),
              bvalBytes: new TextEncoder().encode("0 1000\n"),
              bvecBytes: new TextEncoder().encode("0 1\n0 0\n0 0\n"),
            },
          ],
          exitCode: 0,
          partial: false,
          sanitizedLog: ["Converted 1 volume"],
        };
      },
    };

    const statuses = new Map<string, string>();
    const artifactMap = new Map<string, string[]>();

    const summary = await runSequentialConversionBatch({
      jobs: [
        {
          seriesId: "s1",
          outputStem: "SUB-001_MR_T1_3D_Brain_S001",
          files: [
            {
              path: "s1/1.dcm",
              name: "1.dcm",
              parentDir: "s1",
              size: dicomBytes.length,
              browserFile: makeBrowserFile("1.dcm"),
            },
          ],
        },
        {
          seriesId: "s2",
          outputStem: "SUB-001_MR_T2_2D_Brain_S002",
          files: [
            {
              path: "s2/1.dcm",
              name: "1.dcm",
              parentDir: "s2",
              size: dicomBytes.length,
              browserFile: makeBrowserFile("1.dcm"),
            },
            {
              path: "s2/2.dcm",
              name: "2.dcm",
              parentDir: "s2",
              size: dicomBytes.length,
              browserFile: makeBrowserFile("2.dcm"),
            },
          ],
        },
        {
          seriesId: "s3",
          outputStem: "SUB-001_MR_DWI_2D_Brain_S003",
          files: [
            {
              path: "s3/1.dcm",
              name: "1.dcm",
              parentDir: "s3",
              size: dicomBytes.length,
              browserFile: makeBrowserFile("1.dcm"),
            },
          ],
        },
      ],
      outputFormat: "nii.gz",
      headerPrivacyMode: "strict",
      engine: fakeEngine,
      signal: new AbortController().signal,
      onJobStateChange: (id, patch) => {
        statuses.set(id, patch.status);
        if (patch.artifacts) {
          artifactMap.set(
            id,
            patch.artifacts.flatMap((a) => [a.filename, ...a.companions.map((c) => c.filename)]),
          );
        }
      },
    });

    expect(summary.succeeded).toBe(2);
    expect(summary.failed).toBe(1);
    expect(statuses.get("s1")).toBe("completed");
    expect(statuses.get("s2")).toBe("failed");
    expect(statuses.get("s3")).toBe("completed");
    expect(callOrder).toEqual(["start:1", "start:2", "start:1"]);

    // Verify companions match exact stem and ZERO .json files exist
    const s1Files = artifactMap.get("s1") ?? [];
    expect(s1Files).toContain("SUB-001_MR_T1_3D_Brain_S001.nii.gz");
    expect(s1Files).toContain("SUB-001_MR_T1_3D_Brain_S001.bval");
    expect(s1Files).toContain("SUB-001_MR_T1_3D_Brain_S001.bvec");
    expect(s1Files.some((f) => f.endsWith(".json"))).toBe(false);
  });

  it("cancels queued jobs cleanly when AbortSignal fires", async () => {
    const controller = new AbortController();
    controller.abort();

    const fakeEngine: ConversionEngine = {
      id: "mock",
      async convertFiles() {
        throw new Error("Should not run after abort");
      },
    };

    const statuses = new Map<string, string>();
    const summary = await runSequentialConversionBatch({
      jobs: [
        {
          seriesId: "s1",
          outputStem: "SUB-001_MR_T1_S001",
          files: [],
        },
      ],
      outputFormat: "nii.gz",
      headerPrivacyMode: "strict",
      engine: fakeEngine,
      signal: controller.signal,
      onJobStateChange: (id, patch) => statuses.set(id, patch.status),
    });

    expect(summary.cancelled).toBe(1);
    expect(statuses.get("s1")).toBe("cancelled");
  });

  it("pauses and resumes cleanly between queued jobs", async () => {
    const pauseCtrl = new PauseController();
    pauseCtrl.pause();
    const dicomBytes = buildSyntheticDicom();
    const makeBrowserFile = (name: string) => {
      const ab = new ArrayBuffer(dicomBytes.byteLength);
      new Uint8Array(ab).set(dicomBytes);
      return new File([ab], name);
    };

    let ran = false;
    const fakeEngine: ConversionEngine = {
      id: "mock",
      async convertFiles() {
        ran = true;
        return {
          volumes: [{ stem: "volume", imageBytes: buildSyntheticNifti1({ dims: [4, 4, 4] }) }],
          exitCode: 0,
          partial: false,
          sanitizedLog: [],
        };
      },
    };

    const runPromise = runSequentialConversionBatch({
      jobs: [
        {
          seriesId: "s1",
          outputStem: "SUB-001_MR_T1_S001",
          files: [
            {
              path: "s1/1.dcm",
              name: "1.dcm",
              parentDir: "s1",
              size: dicomBytes.length,
              browserFile: makeBrowserFile("1.dcm"),
            },
          ],
        },
      ],
      outputFormat: "nii.gz",
      headerPrivacyMode: "strict",
      engine: fakeEngine,
      signal: new AbortController().signal,
      pauseController: pauseCtrl,
      onJobStateChange: () => {},
    });

    await new Promise((r) => setTimeout(r, 20));
    expect(ran).toBe(false);
    pauseCtrl.resume();
    const summary = await runPromise;
    expect(ran).toBe(true);
    expect(summary.succeeded).toBe(1);
  });
});
