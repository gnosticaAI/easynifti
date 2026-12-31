import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type { AppSettings, SourceFileDescriptor } from "@/core/dicom/types";

export const DEFAULT_SETTINGS: AppSettings = {
  language: "en",
  theme: "light",
  outputFormat: "nii.gz",
  includeSex: true,
  includeAge: true,
  headerPrivacyMode: "strict",
  onboardingCompleted: false,
  lastInputDir: null,
  lastOutputDir: null,
};

export interface ScanPathsResponse {
  files: SourceFileDescriptor[];
  skippedSymlinks: number;
  truncated: boolean;
  errors: number;
}

export interface WriteOutputResponse {
  finalPath: string;
  finalFilename: string;
  bytesWritten: number;
  collided: boolean;
}

export interface UpdateCheckResponse {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseUrl: string;
  releaseNotes: string;
  publishedAt: string;
}

export interface MachineInfoResponse {
  appVersion: string;
  os: string;
  osVersion: string;
  arch: string;
  cpuCores: number;
}

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

const LOCAL_SETTINGS_KEY = "easynifti_ui_settings_v1";

export async function loadAppSettings(): Promise<AppSettings> {
  if (isTauriRuntime()) {
    try {
      const loaded = await invoke<AppSettings>("load_settings");
      return { ...DEFAULT_SETTINGS, ...loaded };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }
  try {
    const raw = window.localStorage.getItem(LOCAL_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveAppSettings(settings: AppSettings): Promise<void> {
  if (isTauriRuntime()) {
    await invoke("save_settings", { settings });
    return;
  }
  try {
    window.localStorage.setItem(LOCAL_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota issues in browser preview
  }
}

export async function pickDicomFolders(): Promise<string[]> {
  if (!isTauriRuntime()) return [];
  return invoke<string[]>("pick_dicom_folders");
}

export async function pickDicomFiles(): Promise<string[]> {
  if (!isTauriRuntime()) return [];
  return invoke<string[]>("pick_dicom_files");
}

export async function pickOutputFolder(): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  return invoke<string | null>("pick_output_folder");
}

export async function validateOutputDirectory(): Promise<boolean> {
  if (!isTauriRuntime()) return true;
  return invoke<boolean>("validate_output_dir");
}

export async function clearSessionSources(): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("clear_session_sources");
}

export async function scanAuthorizedPaths(paths: string[]): Promise<ScanPathsResponse> {
  if (!isTauriRuntime()) {
    return { files: [], skippedSymlinks: 0, truncated: false, errors: 0 };
  }
  return invoke<ScanPathsResponse>("scan_paths", { paths });
}

/**
 * Zero-copy binary IPC head read (returns ArrayBuffer directly from Rust).
 */
export async function readSourceFileHead(
  file: SourceFileDescriptor,
  maxBytes = 131_072,
): Promise<Uint8Array> {
  if (file.browserFile) {
    const slice = file.browserFile.slice(0, maxBytes);
    return new Uint8Array(await slice.arrayBuffer());
  }
  const buf = await invoke<ArrayBuffer>("read_file_head", {
    path: file.path,
    maxBytes,
  });
  return new Uint8Array(buf);
}

/**
 * Zero-copy binary IPC full read (18MB NIfTI loads in ~5ms instead of seconds).
 */
export async function readSourceFileBytes(file: SourceFileDescriptor): Promise<Uint8Array> {
  if (file.browserFile) {
    return new Uint8Array(await file.browserFile.arrayBuffer());
  }
  const buf = await invoke<ArrayBuffer>("read_file_bytes", { path: file.path });
  return new Uint8Array(buf);
}

export async function readOutputFileBytes(path: string): Promise<Uint8Array> {
  const buf = await invoke<ArrayBuffer>("read_file_bytes", { path });
  return new Uint8Array(buf);
}

/**
 * Zero-copy binary IPC output write via raw request body + encoded filename header.
 */
export async function writeOutputFile(
  filename: string,
  data: Uint8Array,
): Promise<WriteOutputResponse> {
  if (!isTauriRuntime()) {
    return {
      finalPath: `/browser-preview/${filename}`,
      finalFilename: filename,
      bytesWritten: data.byteLength,
      collided: false,
    };
  }
  return invoke<WriteOutputResponse>("write_output_file", data, {
    headers: {
      "x-output-filename": encodeURIComponent(filename),
    },
  });
}

export async function openOutputFolder(): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("open_output_folder");
}

export async function revealItemInFolder(path: string): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("reveal_item_in_folder", { path });
}

export async function getMachineInfo(): Promise<MachineInfoResponse> {
  if (isTauriRuntime()) {
    return invoke<MachineInfoResponse>("get_machine_info");
  }
  return {
    appVersion: "1.0.0",
    os: "browser",
    osVersion: navigator.platform || "Web",
    arch: "wasm",
    cpuCores: navigator.hardwareConcurrency || 0,
  };
}

export async function openExternalUrl(url: string): Promise<void> {
  if (isTauriRuntime()) {
    await invoke("open_external_url", { url });
    return;
  }
  window.open(url, "_blank", "noopener,noreferrer");
}

export async function checkForAppUpdates(): Promise<UpdateCheckResponse> {
  if (isTauriRuntime()) {
    return invoke<UpdateCheckResponse>("check_for_updates");
  }
  throw new Error("Offline or browser preview mode.");
}

export async function listenForDroppedPaths(
  callback: (paths: string[]) => void,
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) {
    return () => {};
  }
  return listen<string[]>("dicom-paths-dropped", (event) => {
    if (Array.isArray(event.payload) && event.payload.length > 0) {
      callback(event.payload);
    }
  });
}
