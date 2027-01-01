import { defaultConversionEngine } from "@/adapters/dcm2niix/engine";
import {
  DEFAULT_SETTINGS,
  clearSessionSources,
  isTauriRuntime,
  loadAppSettings,
  pickDicomFiles,
  pickDicomFolders,
  pickOutputFolder,
  readOutputFileBytes,
  readSourceFileHead,
  saveAppSettings,
  scanAuthorizedPaths,
  validateOutputDirectory,
  writeOutputFile,
} from "@/adapters/filesystem/bridge";
import { organizeDicomSeries } from "@/core/dicom/organizer";
import { parseDicomFile } from "@/core/dicom/parser";
import type {
  AppLanguage,
  AppSettings,
  ConvertedArtifact,
  DicomSeriesItem,
  HeaderPrivacyMode,
  OutputFormat,
  ParsedDicomSummary,
  ScanSummary,
  SeriesStatus,
  SourceFileDescriptor,
  ThemePreference,
} from "@/core/dicom/types";
import {
  deduplicateBatchStems,
  formatOutputFilename,
  generateSuggestedStem,
  sanitizeFilenameStem,
} from "@/core/naming/filename";
import { sanitizeDiagnosticLines } from "@/core/nifti/sanitizer";
import {
  type BatchSummary,
  PauseController,
  runSequentialConversionBatch,
} from "@/core/queue/conversionQueue";
import { gzipSync } from "fflate";
import { create } from "zustand";

export interface ErrorLogEntry {
  id: string;
  timestamp: string;
  scope: string;
  message: string;
}

export interface HeaderToastState {
  id: number;
  variant: "success" | "warning";
  summary: BatchSummary;
}

export type LegalDocTab = "privacy" | "security" | "license";

const MAX_ERROR_LOGS = 10;

interface ScanProgress {
  scanned: number;
  total: number;
}

interface AppState {
  settings: AppSettings;
  settingsLoaded: boolean;

  parsedCache: ParsedDicomSummary[];
  series: DicomSeriesItem[];
  scanSummary: ScanSummary;
  isScanning: boolean;
  scanProgress: ScanProgress;
  outputDir: string | null;
  outputDirError: string | null;
  outputFolderFlashNonce: number;

  isConverting: boolean;
  isPaused: boolean;
  activeAbortController: AbortController | null;
  activePauseController: PauseController | null;
  lastBatchSummary: BatchSummary | null;
  headerToast: HeaderToastState | null;

  errorLogs: ErrorLogEntry[];

  settingsOpen: boolean;
  helpOpen: boolean;
  privacyDialogOpen: boolean;
  legalDocTab: LegalDocTab | null;
  metadataSeriesId: string | null;
  previewSeriesId: string | null;
  previewArtifactId: string | null;

  initSettings: () => Promise<void>;
  completeOnboarding: (language: AppLanguage) => Promise<void>;
  setLanguage: (language: AppLanguage) => Promise<void>;
  setTheme: (theme: ThemePreference) => Promise<void>;
  setOutputFormat: (format: OutputFormat) => Promise<void>;
  setIncludeSex: (enabled: boolean) => Promise<void>;
  setIncludeAge: (enabled: boolean) => Promise<void>;
  setHeaderPrivacyMode: (mode: HeaderPrivacyMode) => Promise<void>;
  resetPrivacyDefaults: () => Promise<void>;

  importFromPaths: (paths: string[]) => Promise<void>;
  importFromBrowserFiles: (files: SourceFileDescriptor[]) => Promise<void>;
  browseFolders: () => Promise<void>;
  browseFiles: () => Promise<void>;
  browseOutputFolder: () => Promise<void>;
  clearAllSeries: () => Promise<void>;

  toggleSeriesSelection: (seriesId: string) => void;
  selectAllConvertible: () => void;
  deselectAll: () => void;
  setSeriesCustomName: (seriesId: string, name: string) => void;
  resetSeriesName: (seriesId: string) => void;

  startConversion: (onlyFailed?: boolean) => Promise<void>;
  pauseConversion: () => void;
  resumeConversion: () => void;
  cancelConversion: () => void;
  dismissHeaderToast: () => void;
  exportArtifactAsNiiGz: (artifact: ConvertedArtifact) => Promise<string | null>;

  pushErrorLog: (scope: string, message: string) => void;
  clearErrorLogs: () => void;

  setSettingsOpen: (open: boolean) => void;
  setHelpOpen: (open: boolean) => void;
  setPrivacyDialogOpen: (open: boolean) => void;
  openLegalDoc: (tab: LegalDocTab | null) => void;
  openMetadataInspector: (seriesId: string | null) => void;
  openPreview: (seriesId: string, artifactId?: string) => void;
  closePreview: () => void;
}

const EMPTY_SCAN_SUMMARY: ScanSummary = {
  totalFilesScanned: 0,
  dicomFilesFound: 0,
  ignoredNonDicomCount: 0,
  corruptFileCount: 0,
  duplicateInstanceCount: 0,
  conflictInstanceCount: 0,
  skippedSymlinkCount: 0,
};

function recomputeSuggestedNames(
  series: DicomSeriesItem[],
  includeSex: boolean,
  includeAge: boolean,
): DicomSeriesItem[] {
  const subjectCounters = new Map<string, number>();
  const rawSuggested = series.map((item) => {
    const idx = (subjectCounters.get(item.subjectId) ?? 0) + 1;
    subjectCounters.set(item.subjectId, idx);
    return generateSuggestedStem({
      subjectId: item.subjectId,
      classification: item.classification,
      patientSex: item.patientSex,
      patientAge: item.patientAge,
      seriesNumber: item.seriesNumber,
      fallbackSeriesIndex: idx,
      options: { includeSex, includeAge },
    });
  });

  const deduped = deduplicateBatchStems(rawSuggested);
  return series.map((item, i) => {
    const nextSuggested = deduped[i] ?? item.suggestedName;
    return {
      ...item,
      suggestedName: nextSuggested,
      outputName: item.isCustomName ? item.outputName : nextSuggested,
    };
  });
}

async function ingestFileDescriptors(
  incomingFiles: SourceFileDescriptor[],
  skippedSymlinks: number,
  get: () => AppState,
  set: (partial: Partial<AppState> | ((state: AppState) => Partial<AppState>)) => void,
): Promise<void> {
  if (incomingFiles.length === 0) return;

  const existingPaths = new Set(get().parsedCache.map((p) => p.file.path));
  const freshFiles = incomingFiles.filter((f) => !existingPaths.has(f.path));
  if (freshFiles.length === 0) return;

  set({
    isScanning: true,
    scanProgress: { scanned: 0, total: freshFiles.length },
  });

  const newlyParsed: ParsedDicomSummary[] = [];
  let ignored = 0;
  let corrupt = 0;

  const CHUNK_SIZE = 24;
  for (let i = 0; i < freshFiles.length; i += CHUNK_SIZE) {
    const slice = freshFiles.slice(i, i + CHUNK_SIZE);
    const results = await Promise.all(
      slice.map(async (file) => {
        try {
          const head = await readSourceFileHead(file, 131_072);
          return parseDicomFile(file, head);
        } catch {
          return { ok: false as const, reason: "corrupt" as const };
        }
      }),
    );

    for (const r of results) {
      if (r.ok) newlyParsed.push(r.summary);
      else if (r.reason === "corrupt") corrupt += 1;
      else ignored += 1;
    }

    set({
      scanProgress: {
        scanned: Math.min(freshFiles.length, i + slice.length),
        total: freshFiles.length,
      },
    });
  }

  const prev = get();
  const combinedParsed = [...prev.parsedCache, ...newlyParsed];
  const prevById = new Map(prev.series.map((s) => [s.id, s]));

  const organized = organizeDicomSeries(combinedParsed, {
    includeSex: prev.settings.includeSex,
    includeAge: prev.settings.includeAge,
  });

  const mergedSeries = organized.series.map((item) => {
    const existing = prevById.get(item.id);
    if (!existing) return item;
    const sameFiles = existing.instanceCount === item.instanceCount;
    return {
      ...item,
      outputName: existing.isCustomName ? existing.outputName : item.suggestedName,
      isCustomName: existing.isCustomName,
      selected: existing.selected && item.convertible,
      status: sameFiles ? existing.status : ("ready" as SeriesStatus),
      artifacts: sameFiles ? existing.artifacts : [],
      errorMessage: sameFiles ? existing.errorMessage : undefined,
      sanitizedLog: sameFiles ? existing.sanitizedLog : undefined,
    };
  });

  set({
    parsedCache: combinedParsed,
    series: mergedSeries,
    isScanning: false,
    scanProgress: { scanned: freshFiles.length, total: freshFiles.length },
    scanSummary: {
      totalFilesScanned: prev.scanSummary.totalFilesScanned + freshFiles.length,
      dicomFilesFound: combinedParsed.length,
      ignoredNonDicomCount: prev.scanSummary.ignoredNonDicomCount + ignored,
      corruptFileCount: prev.scanSummary.corruptFileCount + corrupt,
      duplicateInstanceCount: organized.duplicateInstanceCount,
      conflictInstanceCount: organized.conflictInstanceCount,
      skippedSymlinkCount: prev.scanSummary.skippedSymlinkCount + skippedSymlinks,
    },
  });
}

let toastSeq = 0;

export const useAppStore = create<AppState>((set, get) => ({
  settings: { ...DEFAULT_SETTINGS },
  settingsLoaded: false,

  parsedCache: [],
  series: [],
  scanSummary: { ...EMPTY_SCAN_SUMMARY },
  isScanning: false,
  scanProgress: { scanned: 0, total: 0 },
  outputDir: null,
  outputDirError: null,
  outputFolderFlashNonce: 0,

  isConverting: false,
  isPaused: false,
  activeAbortController: null,
  activePauseController: null,
  lastBatchSummary: null,
  headerToast: null,

  errorLogs: [],

  settingsOpen: false,
  helpOpen: false,
  privacyDialogOpen: false,
  legalDocTab: null,
  metadataSeriesId: null,
  previewSeriesId: null,
  previewArtifactId: null,

  initSettings: async () => {
    const loaded = await loadAppSettings();
    set({
      settings: loaded,
      settingsLoaded: true,
      outputDir: loaded.lastOutputDir ?? null,
    });
  },

  completeOnboarding: async (language) => {
    const next: AppSettings = {
      ...get().settings,
      language,
      onboardingCompleted: true,
    };
    set({ settings: next });
    await saveAppSettings(next);
  },

  setLanguage: async (language) => {
    const next: AppSettings = { ...get().settings, language };
    set({ settings: next });
    await saveAppSettings(next);
  },

  setTheme: async (theme) => {
    const next: AppSettings = { ...get().settings, theme };
    set({ settings: next });
    await saveAppSettings(next);
  },

  setOutputFormat: async (outputFormat) => {
    const next: AppSettings = { ...get().settings, outputFormat };
    set({ settings: next });
    await saveAppSettings(next);
  },

  setIncludeSex: async (includeSex) => {
    const prev = get();
    const next: AppSettings = { ...prev.settings, includeSex };
    set({
      settings: next,
      series: recomputeSuggestedNames(prev.series, includeSex, next.includeAge),
    });
    await saveAppSettings(next);
  },

  setIncludeAge: async (includeAge) => {
    const prev = get();
    const next: AppSettings = { ...prev.settings, includeAge };
    set({
      settings: next,
      series: recomputeSuggestedNames(prev.series, next.includeSex, includeAge),
    });
    await saveAppSettings(next);
  },

  setHeaderPrivacyMode: async (headerPrivacyMode) => {
    const next: AppSettings = { ...get().settings, headerPrivacyMode };
    set({ settings: next });
    await saveAppSettings(next);
  },

  resetPrivacyDefaults: async () => {
    const prev = get();
    const next: AppSettings = {
      ...prev.settings,
      includeSex: true,
      includeAge: true,
      headerPrivacyMode: "strict",
    };
    set({
      settings: next,
      series: recomputeSuggestedNames(prev.series, true, true),
    });
    await saveAppSettings(next);
  },

  importFromPaths: async (paths) => {
    if (paths.length === 0 || get().isConverting) return;
    set({ isScanning: true, scanProgress: { scanned: 0, total: 0 } });
    try {
      const scanned = await scanAuthorizedPaths(paths);
      if (scanned.files.length === 0) {
        set({ isScanning: false });
        return;
      }
      await ingestFileDescriptors(scanned.files, scanned.skippedSymlinks, get, set);
    } catch (err) {
      get().pushErrorLog(
        "scan",
        err instanceof Error ? err.message : "Failed to scan selected folders.",
      );
      set({ isScanning: false });
    }
  },

  importFromBrowserFiles: async (files) => {
    if (files.length === 0 || get().isConverting) return;
    await ingestFileDescriptors(files, 0, get, set);
  },

  browseFolders: async () => {
    if (get().isConverting) return;
    const paths = await pickDicomFolders();
    if (paths.length > 0) {
      await get().importFromPaths(paths);
    }
  },

  browseFiles: async () => {
    if (get().isConverting) return;
    const paths = await pickDicomFiles();
    if (paths.length > 0) {
      await get().importFromPaths(paths);
    }
  },

  browseOutputFolder: async () => {
    try {
      const selected = await pickOutputFolder();
      if (selected) {
        const nextSettings: AppSettings = {
          ...get().settings,
          lastOutputDir: selected,
        };
        set({ outputDir: selected, outputDirError: null, settings: nextSettings });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Output folder is not writable.";
      get().pushErrorLog("output", msg);
      set((s) => ({
        outputDirError: msg,
        outputFolderFlashNonce: s.outputFolderFlashNonce + 1,
      }));
    }
  },

  clearAllSeries: async () => {
    if (get().isConverting) return;
    await clearSessionSources();
    set({
      parsedCache: [],
      series: [],
      scanSummary: { ...EMPTY_SCAN_SUMMARY },
      lastBatchSummary: null,
      headerToast: null,
      metadataSeriesId: null,
      previewSeriesId: null,
      previewArtifactId: null,
    });
  },

  toggleSeriesSelection: (seriesId) => {
    set((state) => ({
      series: state.series.map((s) =>
        s.id === seriesId && s.convertible ? { ...s, selected: !s.selected } : s,
      ),
    }));
  },

  selectAllConvertible: () => {
    set((state) => ({
      series: state.series.map((s) => (s.convertible ? { ...s, selected: true } : s)),
    }));
  },

  deselectAll: () => {
    set((state) => ({
      series: state.series.map((s) => ({ ...s, selected: false })),
    }));
  },

  setSeriesCustomName: (seriesId, name) => {
    set((state) => ({
      series: state.series.map((s) =>
        s.id === seriesId
          ? {
              ...s,
              outputName: name,
              isCustomName: name.trim() !== "" && name !== s.suggestedName,
            }
          : s,
      ),
    }));
  },

  resetSeriesName: (seriesId) => {
    set((state) => ({
      series: state.series.map((s) =>
        s.id === seriesId ? { ...s, outputName: s.suggestedName, isCustomName: false } : s,
      ),
    }));
  },

  startConversion: async (onlyFailed = false) => {
    const state = get();
    if (state.isConverting) return;
    if (!state.outputDir && isTauriRuntime()) {
      set((s) => ({
        outputDirError: "footer.selectOutputFirst",
        outputFolderFlashNonce: s.outputFolderFlashNonce + 1,
      }));
      return;
    }

    try {
      await validateOutputDirectory();
      set({ outputDirError: null });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Output folder is not writable.";
      get().pushErrorLog("output", msg);
      set((s) => ({
        outputDirError: msg,
        outputFolderFlashNonce: s.outputFolderFlashNonce + 1,
      }));
      return;
    }

    const targets = state.series.filter((s) => {
      if (!s.convertible) return false;
      if (onlyFailed) return s.status === "failed" || s.status === "cancelled";
      return s.selected;
    });

    if (targets.length === 0) return;

    const uniqueStems = deduplicateBatchStems(
      targets.map((t) => sanitizeFilenameStem(t.outputName || t.suggestedName)),
    );

    const jobs = targets.map((t, i) => ({
      seriesId: t.id,
      outputStem: uniqueStems[i] ?? sanitizeFilenameStem(t.outputName || t.suggestedName),
      files: t.files,
    }));

    const controller = new AbortController();
    const pauseCtrl = new PauseController();
    const skippedCount = state.series.filter((s) => !s.convertible || !s.selected).length;

    set({
      isConverting: true,
      isPaused: false,
      activeAbortController: controller,
      activePauseController: pauseCtrl,
      lastBatchSummary: null,
      headerToast: null,
    });

    const summary = await runSequentialConversionBatch({
      jobs,
      outputFormat: state.settings.outputFormat,
      headerPrivacyMode: state.settings.headerPrivacyMode,
      engine: defaultConversionEngine,
      signal: controller.signal,
      pauseController: pauseCtrl,
      onJobStateChange: (seriesId, patch) => {
        if (patch.status === "failed" && patch.errorMessage) {
          get().pushErrorLog("convert", patch.errorMessage);
        }
        set((curr) => ({
          series: curr.series.map((s) =>
            s.id === seriesId
              ? {
                  ...s,
                  status: patch.status,
                  progress: patch.progress !== undefined ? patch.progress : s.progress,
                  errorMessage: "errorMessage" in patch ? patch.errorMessage : s.errorMessage,
                  sanitizedLog: "sanitizedLog" in patch ? patch.sanitizedLog : s.sanitizedLog,
                  artifacts: patch.artifacts !== undefined ? patch.artifacts : s.artifacts,
                }
              : s,
          ),
        }));
      },
    });

    const fullSummary: BatchSummary = {
      ...summary,
      skipped: onlyFailed ? 0 : skippedCount,
    };
    toastSeq += 1;

    set({
      isConverting: false,
      isPaused: false,
      activeAbortController: null,
      activePauseController: null,
      lastBatchSummary: fullSummary,
      headerToast: {
        id: toastSeq,
        variant: fullSummary.failed > 0 || fullSummary.cancelled > 0 ? "warning" : "success",
        summary: fullSummary,
      },
    });
  },

  pauseConversion: () => {
    const pauseCtrl = get().activePauseController;
    if (pauseCtrl && !pauseCtrl.isPaused) {
      pauseCtrl.pause();
      set({ isPaused: true });
    }
  },

  resumeConversion: () => {
    const pauseCtrl = get().activePauseController;
    if (pauseCtrl?.isPaused) {
      pauseCtrl.resume();
      set({ isPaused: false });
    }
  },

  cancelConversion: () => {
    const pauseCtrl = get().activePauseController;
    const ctrl = get().activeAbortController;
    pauseCtrl?.resume();
    ctrl?.abort();
    set({ isPaused: false });
  },

  dismissHeaderToast: () => set({ headerToast: null }),

  exportArtifactAsNiiGz: async (artifact) => {
    try {
      const rawBytes =
        artifact.previewBytes ??
        (isTauriRuntime() ? await readOutputFileBytes(artifact.path) : null);
      if (!rawBytes || rawBytes.byteLength === 0) {
        throw new Error("Could not read converted .nii file for compression.");
      }

      const gzBytes = gzipSync(rawBytes, { level: 6 });
      const targetName = formatOutputFilename(sanitizeFilenameStem(artifact.filename), "nii.gz");

      if (isTauriRuntime()) {
        const res = await writeOutputFile(targetName, gzBytes);
        return res.finalFilename;
      }

      const ab = new ArrayBuffer(gzBytes.byteLength);
      new Uint8Array(ab).set(gzBytes);
      const blob = new Blob([ab], { type: "application/gzip" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = targetName;
      a.click();
      URL.revokeObjectURL(url);
      return targetName;
    } catch (err) {
      get().pushErrorLog(
        "export",
        err instanceof Error ? err.message : "Failed to save .nii.gz copy.",
      );
      return null;
    }
  },

  pushErrorLog: (scope, message) => {
    const cleaned = sanitizeDiagnosticLines([message])[0] ?? "Unexpected error";
    const entry: ErrorLogEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString().replace("T", " ").slice(0, 19),
      scope,
      message: cleaned,
    };
    set((s) => ({
      errorLogs: [entry, ...s.errorLogs].slice(0, MAX_ERROR_LOGS),
    }));
  },

  clearErrorLogs: () => set({ errorLogs: [] }),

  setSettingsOpen: (open) => set({ settingsOpen: open }),
  setHelpOpen: (open) => set({ helpOpen: open }),
  setPrivacyDialogOpen: (open) => set({ privacyDialogOpen: open }),
  openLegalDoc: (tab) => set({ legalDocTab: tab }),
  openMetadataInspector: (seriesId) => set({ metadataSeriesId: seriesId }),
  openPreview: (seriesId, artifactId) => {
    const found = get().series.find((s) => s.id === seriesId);
    const chosen: ConvertedArtifact | undefined = artifactId
      ? found?.artifacts.find((a) => a.id === artifactId)
      : found?.artifacts[0];
    if (!found || !chosen) return;
    set({ previewSeriesId: seriesId, previewArtifactId: chosen.id });
  },
  closePreview: () => set({ previewSeriesId: null, previewArtifactId: null }),
}));
