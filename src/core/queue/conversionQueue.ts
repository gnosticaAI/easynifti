import type { ConversionEngine } from "@/adapters/dcm2niix/engine";
import { isTauriRuntime, readSourceFileBytes, writeOutputFile } from "@/adapters/filesystem/bridge";
import type {
  ConvertedArtifact,
  DicomSeriesItem,
  HeaderPrivacyMode,
  OutputFormat,
  SeriesStatus,
} from "@/core/dicom/types";
import {
  extractMultiOutputSuffix,
  formatOutputFilename,
  sanitizeFilenameStem,
} from "@/core/naming/filename";
import { validateAndSanitizeNifti } from "@/core/nifti/sanitizer";

export interface BatchJobSnapshot {
  seriesId: string;
  outputStem: string;
  files: DicomSeriesItem["files"];
}

export class PauseController {
  private paused = false;
  private waiters: Array<() => void> = [];

  get isPaused(): boolean {
    return this.paused;
  }

  pause(): void {
    this.paused = true;
  }

  resume(): void {
    this.paused = false;
    const pending = this.waiters.splice(0, this.waiters.length);
    for (const wake of pending) wake();
  }

  async waitIfPaused(signal: AbortSignal): Promise<void> {
    if (!this.paused || signal.aborted) return;
    await new Promise<void>((resolve) => {
      const onAbort = () => {
        this.waiters = this.waiters.filter((w) => w !== done);
        resolve();
      };
      const done = () => {
        signal.removeEventListener("abort", onAbort);
        resolve();
      };
      this.waiters.push(done);
      signal.addEventListener("abort", onAbort, { once: true });
    });
  }
}

export interface BatchRunConfig {
  jobs: BatchJobSnapshot[];
  outputFormat: OutputFormat;
  headerPrivacyMode: HeaderPrivacyMode;
  engine: ConversionEngine;
  signal: AbortSignal;
  pauseController?: PauseController;
  onJobStateChange: (
    seriesId: string,
    patch: {
      status: SeriesStatus;
      progress?: number | null;
      errorMessage?: string;
      sanitizedLog?: string[];
      artifacts?: ConvertedArtifact[];
    },
  ) => void;
}

export interface BatchSummary {
  succeeded: number;
  failed: number;
  cancelled: number;
  skipped: number;
}

function isAbortError(err: unknown): boolean {
  if (err instanceof DOMException && err.name === "AbortError") return true;
  if (err instanceof Error && err.name === "AbortError") return true;
  return false;
}

/**
 * Runs conversion sequentially (concurrency = 1):
 * supports Pause/Resume and Cancel cleanly without leaving partial outputs marked complete.
 */
export async function runSequentialConversionBatch(config: BatchRunConfig): Promise<BatchSummary> {
  const {
    jobs,
    outputFormat,
    headerPrivacyMode,
    engine,
    signal,
    pauseController,
    onJobStateChange,
  } = config;

  for (const job of jobs) {
    onJobStateChange(job.seriesId, {
      status: "queued",
      progress: null,
      errorMessage: undefined,
      sanitizedLog: undefined,
      artifacts: [],
    });
  }

  let succeeded = 0;
  let failed = 0;
  let cancelled = 0;

  for (const job of jobs) {
    if (pauseController) {
      await pauseController.waitIfPaused(signal);
    }

    if (signal.aborted) {
      cancelled += 1;
      onJobStateChange(job.seriesId, { status: "cancelled", progress: null });
      continue;
    }

    onJobStateChange(job.seriesId, { status: "converting", progress: null });

    try {
      const memoryFiles: File[] = [];
      for (let i = 0; i < job.files.length; i++) {
        if (signal.aborted) {
          throw new DOMException("Conversion cancelled", "AbortError");
        }
        const desc = job.files[i];
        if (!desc) continue;
        const bytes = await readSourceFileBytes(desc);
        const safeVirtualName = `img_${String(i + 1).padStart(5, "0")}.dcm`;
        const buffer = new ArrayBuffer(bytes.byteLength);
        new Uint8Array(buffer).set(bytes);
        memoryFiles.push(new File([buffer], safeVirtualName, { type: "application/dicom" }));
      }

      const engineResult = await engine.convertFiles(memoryFiles, {
        outputFormat,
        headerPrivacyMode,
        signal,
        onProgress: (fraction) => {
          if (!signal.aborted && Number.isFinite(fraction)) {
            onJobStateChange(job.seriesId, {
              status: "converting",
              progress: Math.max(0, Math.min(1, fraction)),
            });
          }
        },
      });

      memoryFiles.length = 0;

      if (signal.aborted) {
        throw new DOMException("Conversion cancelled", "AbortError");
      }

      if (engineResult.errorMessage || engineResult.volumes.length === 0 || engineResult.partial) {
        failed += 1;
        onJobStateChange(job.seriesId, {
          status: "failed",
          progress: null,
          errorMessage:
            engineResult.errorMessage ?? "Conversion did not produce valid NIfTI output.",
          sanitizedLog: engineResult.sanitizedLog,
        });
        continue;
      }

      onJobStateChange(job.seriesId, { status: "saving", progress: 1 });

      const writtenArtifacts: ConvertedArtifact[] = [];
      const totalVolumes = engineResult.volumes.length;

      for (let vIdx = 0; vIdx < totalVolumes; vIdx++) {
        if (signal.aborted) {
          throw new DOMException("Conversion cancelled", "AbortError");
        }
        const vol = engineResult.volumes[vIdx];
        if (!vol) continue;
        const sanitized = validateAndSanitizeNifti(vol.imageBytes, outputFormat, headerPrivacyMode);

        const suffix = extractMultiOutputSuffix(vol.stem, "volume", vIdx, totalVolumes);
        const targetFilename = formatOutputFilename(job.outputStem, outputFormat, suffix);
        const writeRes = await writeOutputFile(targetFilename, sanitized.bytes);

        if (writeRes.bytesWritten !== sanitized.bytes.byteLength) {
          throw new Error("Written file size did not match validated NIfTI payload.");
        }

        const finalStem = sanitizeFilenameStem(writeRes.finalFilename);
        const companions: ConvertedArtifact["companions"] = [];

        if (vol.bvalBytes && vol.bvalBytes.byteLength > 0) {
          const bvalWrite = await writeOutputFile(`${finalStem}.bval`, vol.bvalBytes);
          companions.push({
            kind: "bval",
            filename: bvalWrite.finalFilename,
            path: bvalWrite.finalPath,
          });
        }
        if (vol.bvecBytes && vol.bvecBytes.byteLength > 0) {
          const bvecWrite = await writeOutputFile(`${finalStem}.bvec`, vol.bvecBytes);
          companions.push({
            kind: "bvec",
            filename: bvecWrite.finalFilename,
            path: bvecWrite.finalPath,
          });
        }

        writtenArtifacts.push({
          id: `${job.seriesId}::${vIdx}`,
          filename: writeRes.finalFilename,
          path: writeRes.finalPath,
          format: outputFormat,
          bytesWritten: writeRes.bytesWritten,
          collided: writeRes.collided,
          niftiMeta: sanitized.metadata,
          companions,
          previewBytes: isTauriRuntime() ? undefined : sanitized.bytes,
        });
      }

      succeeded += 1;
      onJobStateChange(job.seriesId, {
        status: "completed",
        progress: 1,
        artifacts: writtenArtifacts,
        sanitizedLog: engineResult.sanitizedLog,
        errorMessage: undefined,
      });
    } catch (err) {
      if (isAbortError(err) || signal.aborted) {
        cancelled += 1;
        onJobStateChange(job.seriesId, {
          status: "cancelled",
          progress: null,
        });
      } else {
        failed += 1;
        const msg = err instanceof Error ? err.message : "Unexpected conversion error.";
        onJobStateChange(job.seriesId, {
          status: "failed",
          progress: null,
          errorMessage: msg,
        });
      }
    }
  }

  return { succeeded, failed, cancelled, skipped: 0 };
}
