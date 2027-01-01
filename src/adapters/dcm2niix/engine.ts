import type { HeaderPrivacyMode, OutputFormat } from "@/core/dicom/types";
import { sanitizeDiagnosticLines } from "@/core/nifti/sanitizer";
import { convert, exitCodes } from "@niivue/dcm2niix";

export interface RawEngineVolume {
  stem: string;
  imageBytes: Uint8Array;
  bvalBytes?: Uint8Array;
  bvecBytes?: Uint8Array;
}

export interface EngineConversionResult {
  volumes: RawEngineVolume[];
  exitCode: number;
  partial: boolean;
  sanitizedLog: string[];
  errorMessage?: string;
}

export interface EngineConversionOptions {
  outputFormat: OutputFormat;
  headerPrivacyMode: HeaderPrivacyMode;
  signal?: AbortSignal;
  onProgress?: (fraction: number) => void;
}

export interface ConversionEngine {
  readonly id: string;
  convertFiles(files: File[], options: EngineConversionOptions): Promise<EngineConversionResult>;
}

function createDcm2niixWorker(): Worker {
  const url = new URL("/dcm2niix/worker.jpeg.js", window.location.origin);
  return new Worker(url, { type: "module" });
}

function describeExitCode(code: number): string {
  switch (code) {
    case exitCodes.noValidFiles:
      return "No convertible DICOM image files were recognized in this series.";
    case exitCodes.corruptFile:
      return "One or more DICOM files in this series appear corrupted or unreadable.";
    case exitCodes.someOkSomeBad:
      return "Only part of this series could be converted (partial output is not marked complete).";
    case exitCodes.incompleteVolumes:
      return "Missing or inconsistent slices detected; volume reconstruction is incomplete.";
    case exitCodes.invalidParam:
      return "Unsupported DICOM parameters or transfer syntax.";
    default:
      return `Conversion engine exited with code ${code}.`;
  }
}

/**
 * Browser/WebView WASM implementation backed by pinned @niivue/dcm2niix.
 * - Passes `-b n` so no BIDS JSON sidecar is ever emitted.
 * - Passes `-x n` so 3D volumes are never cropped (preserving full-brain FOV for pipelines like volBrain).
 * - Passes `-z n` so we validate & sanitize the raw NIfTI header in-place
 *   and compress once with fflate when `.nii.gz` is selected.
 */
export class Dcm2niixWasmEngine implements ConversionEngine {
  readonly id = "dcm2niix-wasm";

  async convertFiles(
    files: File[],
    options: EngineConversionOptions,
  ): Promise<EngineConversionResult> {
    if (files.length === 0) {
      return {
        volumes: [],
        exitCode: exitCodes.noValidFiles,
        partial: false,
        sanitizedLog: [],
        errorMessage: "Series contains no files.",
      };
    }

    const result = await convert(files, {
      args: ["-z", "n", "-b", "n", "-x", "n", "-f", "volume"],
      signal: options.signal,
      timeoutMs: 10 * 60 * 1000,
      onProgress: options.onProgress,
      createWorker: createDcm2niixWorker,
    });

    const sanitizedLog = sanitizeDiagnosticLines(result.log);

    const volumes: RawEngineVolume[] = [];
    for (const s of result.series) {
      if (!s.image) continue;
      const imageBytes = new Uint8Array(await s.image.arrayBuffer());
      const bvalBytes = s.bval ? new Uint8Array(await s.bval.arrayBuffer()) : undefined;
      const bvecBytes = s.bvec ? new Uint8Array(await s.bvec.arrayBuffer()) : undefined;
      volumes.push({
        stem: s.stem,
        imageBytes,
        bvalBytes,
        bvecBytes,
      });
    }

    const isPartial =
      result.exitCode === exitCodes.someOkSomeBad ||
      result.exitCode === exitCodes.incompleteVolumes;

    if (result.exitCode !== exitCodes.ok) {
      return {
        volumes,
        exitCode: result.exitCode,
        partial: isPartial,
        sanitizedLog,
        errorMessage: describeExitCode(result.exitCode),
      };
    }

    if (volumes.length === 0) {
      return {
        volumes: [],
        exitCode: exitCodes.noValidFiles,
        partial: false,
        sanitizedLog,
        errorMessage: "No NIfTI volume was produced for this series.",
      };
    }

    return {
      volumes,
      exitCode: result.exitCode,
      partial: false,
      sanitizedLog,
    };
  }
}

export const defaultConversionEngine: ConversionEngine = new Dcm2niixWasmEngine();
