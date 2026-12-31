import { filesFromDataTransfer } from "@niivue/dcm2niix";
import { FilePlus2, FolderOpen, FolderPlus, Loader2, Trash2, Upload } from "lucide-react";
import { type DragEvent, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { isTauriRuntime } from "@/adapters/filesystem/bridge";
import { Button } from "@/components/ui/button";
import type { SourceFileDescriptor } from "@/core/dicom/types";
import { useAppStore } from "@/stores/appStore";

function toBrowserDescriptors(files: File[]): SourceFileDescriptor[] {
  return files.map((file, idx) => {
    const rel =
      (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
    const parts = rel.split("/").filter(Boolean);
    const parentDir = parts.length >= 2 ? parts[parts.length - 2]! : "dropped";
    return {
      path: `${rel}::${file.size}::${idx}`,
      name: file.name,
      parentDir,
      size: file.size,
      browserFile: file,
    };
  });
}

export function DropZone() {
  const { t } = useTranslation();
  const series = useAppStore((s) => s.series);
  const scanSummary = useAppStore((s) => s.scanSummary);
  const isScanning = useAppStore((s) => s.isScanning);
  const scanProgress = useAppStore((s) => s.scanProgress);
  const isConverting = useAppStore((s) => s.isConverting);
  const browseFolders = useAppStore((s) => s.browseFolders);
  const browseFiles = useAppStore((s) => s.browseFiles);
  const clearAllSeries = useAppStore((s) => s.clearAllSeries);
  const importFromBrowserFiles = useAppStore((s) => s.importFromBrowserFiles);

  const [isDragOver, setIsDragOver] = useState(false);
  const browserFolderInputRef = useRef<HTMLInputElement>(null);
  const browserFileInputRef = useRef<HTMLInputElement>(null);

  const hasSeries = series.length > 0;
  const scanPercent =
    scanProgress.total > 0
      ? Math.min(100, Math.round((scanProgress.scanned / scanProgress.total) * 100))
      : 0;

  const handleBrowseFolders = () => {
    if (isTauriRuntime()) {
      void browseFolders();
    } else {
      browserFolderInputRef.current?.click();
    }
  };

  const handleBrowseFiles = () => {
    if (isTauriRuntime()) {
      void browseFiles();
    } else {
      browserFileInputRef.current?.click();
    }
  };

  const handleDragOver = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    if (!isConverting) setIsDragOver(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    setIsDragOver(false);
  };

  const handleDrop = async (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    if (isConverting) return;

    if (!isTauriRuntime() && e.dataTransfer?.items) {
      const files = await filesFromDataTransfer(e.dataTransfer.items);
      if (files.length > 0) {
        await importFromBrowserFiles(toBrowserDescriptors(files));
      }
    }
  };

  const hiddenBrowserInputs = !isTauriRuntime() && (
    <>
      <input
        ref={browserFolderInputRef}
        type="file"
        multiple
        className="hidden"
        {...({ webkitdirectory: "", directory: "" } as Record<string, string>)}
        onChange={(e) => {
          const list = e.target.files ? Array.from(e.target.files) : [];
          if (list.length > 0) void importFromBrowserFiles(toBrowserDescriptors(list));
          e.target.value = "";
        }}
      />
      <input
        ref={browserFileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          const list = e.target.files ? Array.from(e.target.files) : [];
          if (list.length > 0) void importFromBrowserFiles(toBrowserDescriptors(list));
          e.target.value = "";
        }}
      />
    </>
  );

  if (hasSeries) {
    return (
      <section
        aria-label={t("dropzone.addMore")}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={(e) => void handleDrop(e)}
        className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 transition-colors ${
          isDragOver
            ? "border-[var(--brand-primary)] bg-[var(--brand-soft)]"
            : "border-[var(--border-subtle)] bg-[var(--surface-card)]"
        }`}
      >
        {hiddenBrowserInputs}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          {isScanning ? (
            <span className="inline-flex items-center gap-2 font-medium text-[var(--brand-primary)]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              {scanProgress.total > 0
                ? t("dropzone.scanning", {
                    scanned: scanProgress.scanned,
                    total: scanProgress.total,
                  })
                : t("dropzone.scanningStart")}
            </span>
          ) : (
            <>
              <span className="font-semibold text-[var(--text-primary)]">
                {t("dropzone.summary", {
                  series: series.length,
                  dicom: scanSummary.dicomFilesFound,
                })}
              </span>
              {scanSummary.ignoredNonDicomCount > 0 && (
                <span className="text-[var(--text-muted)]">
                  · {t("dropzone.ignored", { count: scanSummary.ignoredNonDicomCount })}
                </span>
              )}
              {scanSummary.corruptFileCount > 0 && (
                <span className="text-[var(--status-warning)]">
                  · {t("dropzone.corrupt", { count: scanSummary.corruptFileCount })}
                </span>
              )}
              {scanSummary.duplicateInstanceCount > 0 && (
                <span className="text-[var(--text-muted)]">
                  · {t("dropzone.duplicates", { count: scanSummary.duplicateInstanceCount })}
                </span>
              )}
              {scanSummary.conflictInstanceCount > 0 && (
                <span className="font-medium text-[var(--status-warning)]">
                  · {t("dropzone.conflicts", { count: scanSummary.conflictInstanceCount })}
                </span>
              )}
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={isConverting || isScanning}
            onClick={handleBrowseFolders}
          >
            <FolderPlus className="h-3.5 w-3.5 text-[var(--brand-primary)]" aria-hidden="true" />
            {t("dropzone.addFoldersButton")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={isConverting || isScanning}
            onClick={handleBrowseFiles}
          >
            <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
            {t("dropzone.browseFiles")}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={isConverting || isScanning}
            onClick={() => void clearAllSeries()}
            className="hover:bg-[var(--status-danger-bg)] hover:text-[var(--status-danger)]"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            {t("dropzone.clearSession")}
          </Button>
        </div>
      </section>
    );
  }

  return (
    <section
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={(e) => void handleDrop(e)}
      className={`flex flex-1 flex-col items-center justify-center rounded-2xl border-2 border-dashed px-8 py-14 text-center transition-all ${
        isDragOver
          ? "border-[var(--brand-primary)] bg-[var(--brand-soft)]"
          : "border-[var(--border-strong)] bg-[var(--surface-card)] hover:border-[var(--brand-primary)]/70"
      }`}
    >
      {hiddenBrowserInputs}

      <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--brand-soft)] text-[var(--brand-primary)]">
        {isScanning ? (
          <Loader2 className="h-7 w-7 animate-spin" aria-hidden="true" />
        ) : (
          <Upload className="h-7 w-7" aria-hidden="true" />
        )}
      </div>

      {isScanning ? (
        <div className="flex w-full max-w-md flex-col items-center">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            {scanProgress.total > 0
              ? t("dropzone.scanning", {
                  scanned: scanProgress.scanned,
                  total: scanProgress.total,
                })
              : t("dropzone.scanningStart")}
          </h2>
          {scanProgress.total > 0 && (
            <div
              role="progressbar"
              aria-valuenow={scanPercent}
              aria-valuemin={0}
              aria-valuemax={100}
              className="mt-4 h-2.5 w-72 overflow-hidden rounded-full bg-[var(--surface-subtle)]"
            >
              <div
                className="h-full rounded-full bg-[var(--brand-primary)] transition-[width] duration-150 ease-out"
                style={{ width: `${scanPercent}%` }}
              />
            </div>
          )}
        </div>
      ) : (
        <>
          <h2 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            {t("dropzone.title")}
          </h2>
          <p className="mt-2 max-w-lg text-sm leading-relaxed text-[var(--text-secondary)]">
            {t("dropzone.subtitle")}
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Button size="lg" onClick={handleBrowseFolders}>
              <FolderOpen className="h-4 w-4" aria-hidden="true" />
              {t("dropzone.browseFolders")}
            </Button>
            <Button variant="outline" size="lg" onClick={handleBrowseFiles}>
              <FilePlus2 className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
              {t("dropzone.browseFiles")}
            </Button>
          </div>

          <p className="mt-8 text-xs font-medium tracking-wide text-[var(--text-muted)]">
            {t("dropzone.steps")}
          </p>
        </>
      )}
    </section>
  );
}
