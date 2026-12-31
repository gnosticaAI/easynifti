use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::fs::{self, File, OpenOptions};
use std::io::{Read, Write};
use std::path::{Component, Path, PathBuf};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::ipc::{InvokeBody, Request, Response};
use tauri::{AppHandle, DragDropEvent, Emitter, Manager, State, WindowEvent};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;

const MAX_SCAN_DEPTH: usize = 32;
const MAX_SCAN_FILES: usize = 50_000;
const APP_VERSION: &str = env!("CARGO_PKG_VERSION");
const GITHUB_RELEASES_API: &str = "https://api.github.com/repos/gnosticaAI/easynifti/releases/latest";

#[derive(Default)]
struct ScopedPaths {
    read_roots: Mutex<Vec<PathBuf>>,
    write_root: Mutex<Option<PathBuf>>,
}

impl ScopedPaths {
    fn add_read_paths(&self, paths: &[PathBuf]) -> Vec<String> {
        let mut roots = self.read_roots.lock().expect("read_roots lock poisoned");
        let mut accepted = Vec::new();
        for p in paths {
            if let Ok(canon) = fs::canonicalize(p) {
                if !roots.contains(&canon) {
                    roots.push(canon.clone());
                }
                accepted.push(canon.to_string_lossy().to_string());
            }
        }
        accepted
    }

    fn set_write_root(&self, path: PathBuf) -> Result<String, String> {
        let canon = fs::canonicalize(&path)
            .map_err(|_| "Selected output folder does not exist or cannot be accessed.".to_string())?;
        if !canon.is_dir() {
            return Err("Selected output path is not a directory.".to_string());
        }
        let mut guard = self.write_root.lock().expect("write_root lock poisoned");
        *guard = Some(canon.clone());
        Ok(canon.to_string_lossy().to_string())
    }

    fn is_path_authorized(&self, path: &Path) -> Result<PathBuf, String> {
        let canon = fs::canonicalize(path)
            .map_err(|_| "Target path cannot be accessed.".to_string())?;
        let read_roots = self.read_roots.lock().expect("read_roots lock poisoned");
        if read_roots.iter().any(|root| canon.starts_with(root)) {
            return Ok(canon);
        }
        let write_root = self.write_root.lock().expect("write_root lock poisoned");
        if let Some(root) = write_root.as_ref() {
            if canon.starts_with(root) {
                return Ok(canon);
            }
        }
        Err("Access denied: path is outside authorized folders.".to_string())
    }

    fn is_read_allowed(&self, path: &Path) -> Result<PathBuf, String> {
        let canon = self.is_path_authorized(path)?;
        if !canon.is_file() {
            return Err("Target path is not a regular file.".to_string());
        }
        Ok(canon)
    }

    fn get_write_root(&self) -> Result<PathBuf, String> {
        let guard = self.write_root.lock().expect("write_root lock poisoned");
        guard
            .clone()
            .ok_or_else(|| "No output folder has been selected.".to_string())
    }

    fn clear_read_roots(&self) {
        let mut roots = self.read_roots.lock().expect("read_roots lock poisoned");
        roots.clear();
    }
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase", default)]
pub struct PersistedSettings {
    pub language: String,
    pub theme: String,
    pub output_format: String,
    pub include_sex: bool,
    pub include_age: bool,
    pub header_privacy_mode: String,
    pub onboarding_completed: bool,
    pub last_input_dir: Option<String>,
    pub last_output_dir: Option<String>,
}

impl Default for PersistedSettings {
    fn default() -> Self {
        Self {
            language: "en".to_string(),
            theme: "light".to_string(),
            output_format: "nii.gz".to_string(),
            include_sex: true,
            include_age: true,
            header_privacy_mode: "strict".to_string(),
            onboarding_completed: false,
            last_input_dir: None,
            last_output_dir: None,
        }
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScannedFileEntry {
    pub path: String,
    pub name: String,
    pub parent_dir: String,
    pub size: u64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanPathsResult {
    pub files: Vec<ScannedFileEntry>,
    pub skipped_symlinks: usize,
    pub truncated: bool,
    pub errors: usize,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WriteOutputResult {
    pub final_path: String,
    pub final_filename: String,
    pub bytes_written: usize,
    pub collided: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCheckResult {
    pub current_version: String,
    pub latest_version: String,
    pub has_update: bool,
    pub release_url: String,
    pub release_notes: String,
    pub published_at: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MachineInfo {
    pub app_version: String,
    pub os: String,
    pub os_version: String,
    pub arch: String,
    pub cpu_cores: usize,
}

fn is_ignored_os_file(name: &str) -> bool {
    matches!(
        name,
        ".DS_Store" | "Thumbs.db" | "desktop.ini" | "DICOMDIR"
    ) || name.starts_with("._")
}

fn validate_safe_filename(filename: &str) -> Result<String, String> {
    let trimmed = filename.trim();
    if trimmed.is_empty() || trimmed.len() > 240 {
        return Err("Invalid output filename length.".to_string());
    }
    if trimmed.contains('/') || trimmed.contains('\\') || trimmed.contains('\0') {
        return Err("Output filename cannot contain path separators.".to_string());
    }
    let path = Path::new(trimmed);
    let mut comps = path.components();
    match (comps.next(), comps.next()) {
        (Some(Component::Normal(_)), None) => {}
        _ => return Err("Output filename must be a simple file name.".to_string()),
    }
    if trimmed.starts_with('.') || trimmed.ends_with('.') || trimmed.ends_with(' ') {
        return Err("Output filename cannot begin with a dot or end with a dot/space.".to_string());
    }
    let stem_upper = trimmed
        .split('.')
        .next()
        .unwrap_or("")
        .to_ascii_uppercase();
    let reserved = [
        "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7",
        "COM8", "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
    ];
    if reserved.contains(&stem_upper.as_str()) {
        return Err("Output filename uses a reserved OS device name.".to_string());
    }
    Ok(trimmed.to_string())
}

fn split_nifti_filename(filename: &str) -> (&str, &str) {
    if let Some(stem) = filename.strip_suffix(".nii.gz") {
        return (stem, ".nii.gz");
    }
    if let Some(idx) = filename.rfind('.') {
        (&filename[..idx], &filename[idx..])
    } else {
        (filename, "")
    }
}

fn percent_decode(input: &str) -> Result<String, String> {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            let hex = std::str::from_utf8(&bytes[i + 1..i + 3])
                .map_err(|_| "Invalid percent-encoding in header.".to_string())?;
            let val = u8::from_str_radix(hex, 16)
                .map_err(|_| "Invalid hex sequence in header.".to_string())?;
            out.push(val);
            i += 3;
        } else {
            out.push(bytes[i]);
            i += 1;
        }
    }
    String::from_utf8(out).map_err(|_| "Filename header is not valid UTF-8.".to_string())
}

fn settings_file_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|e| format!("Could not resolve settings directory: {e}"))?;
    fs::create_dir_all(&dir).map_err(|e| format!("Could not create settings directory: {e}"))?;
    Ok(dir.join("settings.json"))
}

fn read_settings_from_disk(app: &AppHandle) -> PersistedSettings {
    let Ok(path) = settings_file_path(app) else {
        return PersistedSettings::default();
    };
    let Ok(raw) = fs::read_to_string(&path) else {
        return PersistedSettings::default();
    };
    serde_json::from_str(&raw).unwrap_or_default()
}

fn write_settings_to_disk(app: &AppHandle, settings: &PersistedSettings) -> Result<(), String> {
    let path = settings_file_path(app)?;
    let serialized = serde_json::to_string_pretty(settings)
        .map_err(|e| format!("Failed to serialize settings: {e}"))?;
    fs::write(&path, serialized).map_err(|e| format!("Failed to save settings: {e}"))
}

fn remember_input_dir(app: &AppHandle, paths: &[PathBuf]) {
    let Some(first) = paths.first() else {
        return;
    };
    let dir = if first.is_dir() {
        first.to_path_buf()
    } else if let Some(parent) = first.parent() {
        parent.to_path_buf()
    } else {
        return;
    };
    if let Ok(canon) = fs::canonicalize(&dir) {
        let mut settings = read_settings_from_disk(app);
        settings.last_input_dir = Some(canon.to_string_lossy().to_string());
        let _ = write_settings_to_disk(app, &settings);
    }
}

fn remember_output_dir(app: &AppHandle, canon_dir: &str) {
    let mut settings = read_settings_from_disk(app);
    settings.last_output_dir = Some(canon_dir.to_string());
    let _ = write_settings_to_disk(app, &settings);
}

fn existing_dir(opt: &Option<String>) -> Option<PathBuf> {
    let raw = opt.as_ref()?;
    let p = PathBuf::from(raw);
    if p.is_dir() {
        Some(p)
    } else {
        None
    }
}

#[tauri::command]
fn load_settings(app: AppHandle, scoped: State<'_, ScopedPaths>) -> PersistedSettings {
    let mut settings = read_settings_from_disk(&app);

    // Re-authorize remembered output directory if it still exists and is writable
    if let Some(dir) = existing_dir(&settings.last_output_dir) {
        if validate_directory_writable(&dir).is_ok() {
            if let Ok(canon) = scoped.set_write_root(dir) {
                settings.last_output_dir = Some(canon);
            }
        } else {
            settings.last_output_dir = None;
        }
    } else {
        settings.last_output_dir = None;
    }

    if existing_dir(&settings.last_input_dir).is_none() {
        settings.last_input_dir = None;
    }

    settings
}

#[tauri::command]
fn save_settings(app: AppHandle, settings: PersistedSettings) -> Result<(), String> {
    let existing = read_settings_from_disk(&app);
    let sanitized = PersistedSettings {
        language: if settings.language == "tr" {
            "tr".to_string()
        } else {
            "en".to_string()
        },
        theme: match settings.theme.as_str() {
            "dark" | "system" => settings.theme,
            _ => "light".to_string(),
        },
        output_format: if settings.output_format == "nii" {
            "nii".to_string()
        } else {
            "nii.gz".to_string()
        },
        include_sex: settings.include_sex,
        include_age: settings.include_age,
        header_privacy_mode: if settings.header_privacy_mode == "keep_technical" {
            "keep_technical".to_string()
        } else {
            "strict".to_string()
        },
        onboarding_completed: settings.onboarding_completed,
        last_input_dir: settings.last_input_dir.or(existing.last_input_dir),
        last_output_dir: settings.last_output_dir.or(existing.last_output_dir),
    };
    write_settings_to_disk(&app, &sanitized)
}

#[tauri::command]
async fn pick_dicom_folders(
    app: AppHandle,
    scoped: State<'_, ScopedPaths>,
) -> Result<Vec<String>, String> {
    let start_dir = existing_dir(&read_settings_from_disk(&app).last_input_dir);
    let app_for_dialog = app.clone();
    let picked = tauri::async_runtime::spawn_blocking(move || {
        let mut builder = app_for_dialog.dialog().file();
        if let Some(dir) = start_dir {
            builder = builder.set_directory(dir);
        }
        builder.blocking_pick_folders()
    })
    .await
    .map_err(|e| format!("Dialog task failed: {e}"))?;

    let Some(items) = picked else {
        return Ok(Vec::new());
    };
    let paths: Vec<PathBuf> = items
        .into_iter()
        .filter_map(|fp| fp.into_path().ok())
        .collect();
    remember_input_dir(&app, &paths);
    Ok(scoped.add_read_paths(&paths))
}

#[tauri::command]
async fn pick_dicom_files(
    app: AppHandle,
    scoped: State<'_, ScopedPaths>,
) -> Result<Vec<String>, String> {
    let start_dir = existing_dir(&read_settings_from_disk(&app).last_input_dir);
    let app_for_dialog = app.clone();
    let picked = tauri::async_runtime::spawn_blocking(move || {
        let mut builder = app_for_dialog.dialog().file();
        if let Some(dir) = start_dir {
            builder = builder.set_directory(dir);
        }
        builder.blocking_pick_files()
    })
    .await
    .map_err(|e| format!("Dialog task failed: {e}"))?;

    let Some(items) = picked else {
        return Ok(Vec::new());
    };
    let paths: Vec<PathBuf> = items
        .into_iter()
        .filter_map(|fp| fp.into_path().ok())
        .collect();
    remember_input_dir(&app, &paths);
    Ok(scoped.add_read_paths(&paths))
}

#[tauri::command]
async fn pick_output_folder(
    app: AppHandle,
    scoped: State<'_, ScopedPaths>,
) -> Result<Option<String>, String> {
    let start_dir = existing_dir(&read_settings_from_disk(&app).last_output_dir);
    let app_for_dialog = app.clone();
    let picked = tauri::async_runtime::spawn_blocking(move || {
        let mut builder = app_for_dialog.dialog().file();
        if let Some(dir) = start_dir {
            builder = builder.set_directory(dir);
        }
        builder.blocking_pick_folder()
    })
    .await
    .map_err(|e| format!("Dialog task failed: {e}"))?;

    let Some(fp) = picked else {
        return Ok(None);
    };
    let path = fp
        .into_path()
        .map_err(|_| "Could not resolve selected output folder.".to_string())?;
    let canon = scoped.set_write_root(path)?;
    validate_directory_writable(Path::new(&canon))?;
    remember_output_dir(&app, &canon);
    Ok(Some(canon))
}

fn validate_directory_writable(dir: &Path) -> Result<(), String> {
    let nonce = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let probe = dir.join(format!(".easynifti-probe-{nonce}.tmp"));
    let file = OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&probe)
        .map_err(|_| "Selected output folder is not writable.".to_string())?;
    drop(file);
    let _ = fs::remove_file(&probe);
    Ok(())
}

#[tauri::command]
fn validate_output_dir(scoped: State<'_, ScopedPaths>) -> Result<bool, String> {
    let dir = scoped.get_write_root()?;
    validate_directory_writable(&dir)?;
    Ok(true)
}

#[tauri::command]
fn clear_session_sources(scoped: State<'_, ScopedPaths>) {
    scoped.clear_read_roots();
}

#[tauri::command]
fn scan_paths(
    paths: Vec<String>,
    scoped: State<'_, ScopedPaths>,
) -> Result<ScanPathsResult, String> {
    let read_roots = scoped
        .read_roots
        .lock()
        .expect("read_roots lock poisoned")
        .clone();

    let mut files = Vec::new();
    let mut visited_dirs: HashSet<PathBuf> = HashSet::new();
    let mut seen_files: HashSet<PathBuf> = HashSet::new();
    let mut skipped_symlinks = 0usize;
    let mut errors = 0usize;
    let mut truncated = false;

    for raw in paths {
        let p = PathBuf::from(&raw);
        let Ok(canon) = fs::canonicalize(&p) else {
            errors += 1;
            continue;
        };
        if !read_roots.iter().any(|r| canon.starts_with(r)) {
            errors += 1;
            continue;
        }
        let root_bound = read_roots
            .iter()
            .find(|r| canon.starts_with(r))
            .cloned()
            .unwrap_or_else(|| canon.clone());

        if canon.is_file() {
            if seen_files.insert(canon.clone()) {
                if let Ok(meta) = fs::metadata(&canon) {
                    let name = canon
                        .file_name()
                        .map(|n| n.to_string_lossy().to_string())
                        .unwrap_or_default();
                    if !is_ignored_os_file(&name) && meta.len() > 0 {
                        let parent_dir = canon
                            .parent()
                            .and_then(|d| d.file_name())
                            .map(|n| n.to_string_lossy().to_string())
                            .unwrap_or_else(|| "root".to_string());
                        files.push(ScannedFileEntry {
                            path: canon.to_string_lossy().to_string(),
                            name,
                            parent_dir,
                            size: meta.len(),
                        });
                    }
                }
            }
            continue;
        }

        let mut stack: Vec<(PathBuf, usize)> = vec![(canon, 0)];
        while let Some((dir, depth)) = stack.pop() {
            if depth > MAX_SCAN_DEPTH {
                continue;
            }
            if !visited_dirs.insert(dir.clone()) {
                continue;
            }
            let Ok(entries) = fs::read_dir(&dir) else {
                errors += 1;
                continue;
            };
            for entry_res in entries {
                if files.len() >= MAX_SCAN_FILES {
                    truncated = true;
                    break;
                }
                let Ok(entry) = entry_res else {
                    errors += 1;
                    continue;
                };
                let entry_path = entry.path();
                let Ok(sym_meta) = fs::symlink_metadata(&entry_path) else {
                    errors += 1;
                    continue;
                };
                if sym_meta.file_type().is_symlink() {
                    match fs::canonicalize(&entry_path) {
                        Ok(target) if target.starts_with(&root_bound) => {
                            if target.is_dir() {
                                if !visited_dirs.contains(&target) {
                                    stack.push((target, depth + 1));
                                } else {
                                    skipped_symlinks += 1;
                                }
                            } else if target.is_file() && seen_files.insert(target.clone()) {
                                if let Ok(meta) = fs::metadata(&target) {
                                    let name = entry.file_name().to_string_lossy().to_string();
                                    if !is_ignored_os_file(&name) && meta.len() > 0 {
                                        let parent_dir = dir
                                            .file_name()
                                            .map(|n| n.to_string_lossy().to_string())
                                            .unwrap_or_else(|| "root".to_string());
                                        files.push(ScannedFileEntry {
                                            path: target.to_string_lossy().to_string(),
                                            name,
                                            parent_dir,
                                            size: meta.len(),
                                        });
                                    }
                                }
                            }
                        }
                        _ => {
                            skipped_symlinks += 1;
                        }
                    }
                    continue;
                }
                if sym_meta.is_dir() {
                    let name = entry.file_name().to_string_lossy().to_string();
                    if !name.starts_with('.') {
                        stack.push((entry_path, depth + 1));
                    }
                } else if sym_meta.is_file() {
                    let name = entry.file_name().to_string_lossy().to_string();
                    if is_ignored_os_file(&name) || sym_meta.len() == 0 {
                        continue;
                    }
                    let Ok(canon_file) = fs::canonicalize(&entry_path) else {
                        errors += 1;
                        continue;
                    };
                    if !canon_file.starts_with(&root_bound) {
                        skipped_symlinks += 1;
                        continue;
                    }
                    if seen_files.insert(canon_file.clone()) {
                        let parent_dir = dir
                            .file_name()
                            .map(|n| n.to_string_lossy().to_string())
                            .unwrap_or_else(|| "root".to_string());
                        files.push(ScannedFileEntry {
                            path: canon_file.to_string_lossy().to_string(),
                            name,
                            parent_dir,
                            size: sym_meta.len(),
                        });
                    }
                }
            }
            if truncated {
                break;
            }
        }
    }

    Ok(ScanPathsResult {
        files,
        skipped_symlinks,
        truncated,
        errors,
    })
}

/// Zero-copy binary IPC read for fast metadata-first header scanning.
#[tauri::command]
fn read_file_head(
    path: String,
    max_bytes: usize,
    scoped: State<'_, ScopedPaths>,
) -> Result<Response, String> {
    let canon = scoped.is_read_allowed(Path::new(&path))?;
    let cap = max_bytes.min(4 * 1024 * 1024);
    let mut file = File::open(&canon).map_err(|_| "Could not open source file.".to_string())?;
    let mut buf = vec![0u8; cap];
    let n = file
        .read(&mut buf)
        .map_err(|_| "Could not read source file.".to_string())?;
    buf.truncate(n);
    Ok(Response::new(buf))
}

/// Zero-copy binary IPC read for conversion and instant NiiVue preview loading.
#[tauri::command]
fn read_file_bytes(
    path: String,
    scoped: State<'_, ScopedPaths>,
) -> Result<Response, String> {
    let canon = scoped.is_read_allowed(Path::new(&path))?;
    let bytes = fs::read(&canon).map_err(|_| "Could not read file contents.".to_string())?;
    Ok(Response::new(bytes))
}

/// Zero-copy binary IPC atomic output writer (never overwrites existing files).
#[tauri::command]
fn write_output_file(
    request: Request<'_>,
    scoped: State<'_, ScopedPaths>,
) -> Result<WriteOutputResult, String> {
    let encoded_name = request
        .headers()
        .get("x-output-filename")
        .and_then(|v| v.to_str().ok())
        .ok_or_else(|| "Missing output filename header.".to_string())?;
    let decoded_name = percent_decode(encoded_name)?;
    let safe_name = validate_safe_filename(&decoded_name)?;

    let data: &[u8] = match request.body() {
        InvokeBody::Raw(bytes) => bytes.as_slice(),
        InvokeBody::Json(_) => return Err("Expected raw binary payload.".to_string()),
    };

    let out_dir = scoped.get_write_root()?;
    let (stem, ext) = split_nifti_filename(&safe_name);

    let nonce = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let tmp_path = out_dir.join(format!(".easynifti-tmp-{nonce}.part"));

    {
        let mut tmp_file = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&tmp_path)
            .map_err(|e| format!("Could not create temporary output file: {e}"))?;
        if let Err(e) = tmp_file.write_all(data).and_then(|_| tmp_file.sync_all()) {
            let _ = fs::remove_file(&tmp_path);
            return Err(format!(
                "Failed while writing output file (check disk space): {e}"
            ));
        }
    }

    let mut attempt = 1usize;
    let (final_path, final_filename, collided) = loop {
        let candidate_name = if attempt == 1 {
            format!("{stem}{ext}")
        } else {
            format!("{stem}_{attempt}{ext}")
        };
        let candidate_path = out_dir.join(&candidate_name);
        if !candidate_path.exists() {
            match fs::hard_link(&tmp_path, &candidate_path) {
                Ok(()) => {
                    let _ = fs::remove_file(&tmp_path);
                    break (candidate_path, candidate_name, attempt > 1);
                }
                Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => {
                    attempt += 1;
                    if attempt > 999 {
                        let _ = fs::remove_file(&tmp_path);
                        return Err("Too many filename collisions in output folder.".to_string());
                    }
                    continue;
                }
                Err(_) => {
                    if candidate_path.exists() {
                        attempt += 1;
                        continue;
                    }
                    if let Err(rename_err) = fs::rename(&tmp_path, &candidate_path) {
                        let _ = fs::remove_file(&tmp_path);
                        return Err(format!("Failed to finalize output file: {rename_err}"));
                    }
                    break (candidate_path, candidate_name, attempt > 1);
                }
            }
        }
        attempt += 1;
        if attempt > 999 {
            let _ = fs::remove_file(&tmp_path);
            return Err("Too many filename collisions in output folder.".to_string());
        }
    };

    Ok(WriteOutputResult {
        final_path: final_path.to_string_lossy().to_string(),
        final_filename,
        bytes_written: data.len(),
        collided,
    })
}

#[tauri::command]
fn open_output_folder(app: AppHandle, scoped: State<'_, ScopedPaths>) -> Result<(), String> {
    let dir = scoped.get_write_root()?;
    app.opener()
        .open_path(dir.to_string_lossy().to_string(), None::<&str>)
        .map_err(|e| format!("Could not open output folder: {e}"))
}

#[tauri::command]
fn reveal_item_in_folder(
    app: AppHandle,
    path: String,
    scoped: State<'_, ScopedPaths>,
) -> Result<(), String> {
    let canon = scoped.is_path_authorized(Path::new(&path))?;
    if canon.is_file() {
        app.opener()
            .reveal_item_in_dir(&canon)
            .or_else(|_| {
                let parent = canon.parent().unwrap_or(&canon);
                app.opener()
                    .open_path(parent.to_string_lossy().to_string(), None::<&str>)
            })
            .map_err(|e| format!("Could not reveal file in folder: {e}"))
    } else {
        app.opener()
            .open_path(canon.to_string_lossy().to_string(), None::<&str>)
            .map_err(|e| format!("Could not open folder: {e}"))
    }
}

#[tauri::command]
fn get_machine_info() -> MachineInfo {
    let os = std::env::consts::OS.to_string();
    let arch = std::env::consts::ARCH.to_string();
    let cpu_cores = std::thread::available_parallelism()
        .map(|n| n.get())
        .unwrap_or(0);

    let os_version = detect_os_version(&os);

    MachineInfo {
        app_version: APP_VERSION.to_string(),
        os,
        os_version,
        arch,
        cpu_cores,
    }
}

fn detect_os_version(os: &str) -> String {
    #[cfg(target_os = "macos")]
    {
        let _ = os;
        let name = std::process::Command::new("sw_vers")
            .arg("-productName")
            .output()
            .ok()
            .and_then(|o| String::from_utf8(o.stdout).ok())
            .map(|s| s.trim().to_string())
            .unwrap_or_else(|| "macOS".to_string());
        let ver = std::process::Command::new("sw_vers")
            .arg("-productVersion")
            .output()
            .ok()
            .and_then(|o| String::from_utf8(o.stdout).ok())
            .map(|s| s.trim().to_string())
            .unwrap_or_default();
        let build = std::process::Command::new("sw_vers")
            .arg("-buildVersion")
            .output()
            .ok()
            .and_then(|o| String::from_utf8(o.stdout).ok())
            .map(|s| s.trim().to_string())
            .unwrap_or_default();
        if !ver.is_empty() && !build.is_empty() {
            return format!("{name} {ver} ({build})");
        }
        if !ver.is_empty() {
            return format!("{name} {ver}");
        }
        return name;
    }
    #[cfg(target_os = "windows")]
    {
        let _ = os;
        let out = std::process::Command::new("cmd")
            .args(["/C", "ver"])
            .output()
            .ok()
            .and_then(|o| String::from_utf8(o.stdout).ok())
            .map(|s| s.trim().to_string())
            .unwrap_or_else(|| "Windows".to_string());
        return out;
    }
    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    {
        format!("{os}")
    }
}

#[tauri::command]
fn open_external_url(app: AppHandle, url: String) -> Result<(), String> {
    let allowed = url.starts_with("https://gnostica.ai")
        || url.starts_with("https://github.com/gnosticaAI")
        || url.starts_with("mailto:info@gnostica.ai");
    if !allowed {
        return Err("External URL is not in the allowlist.".to_string());
    }
    app.opener()
        .open_url(url, None::<&str>)
        .map_err(|e| format!("Could not open URL: {e}"))
}

fn parse_semver(raw: &str) -> Option<(u64, u64, u64)> {
    let cleaned = raw.trim().trim_start_matches('v');
    let core = cleaned.split('-').next()?;
    let mut parts = core.split('.');
    let major = parts.next()?.parse().ok()?;
    let minor = parts.next()?.parse().ok()?;
    let patch = parts.next().unwrap_or("0").parse().ok()?;
    Some((major, minor, patch))
}

#[tauri::command]
async fn check_for_updates() -> Result<UpdateCheckResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let resp = ureq::get(GITHUB_RELEASES_API)
            .set("User-Agent", &format!("EasyNIfTI/{APP_VERSION}"))
            .set("Accept", "application/vnd.github+json")
            .timeout(std::time::Duration::from_secs(10))
            .call()
            .map_err(|_| {
                "Unable to check for updates while offline or unreachable.".to_string()
            })?;

        let json: serde_json::Value = resp
            .into_json()
            .map_err(|_| "Unexpected response from update server.".to_string())?;

        let tag_name = json
            .get("tag_name")
            .and_then(|v| v.as_str())
            .unwrap_or(APP_VERSION);
        let latest_version = tag_name.trim_start_matches('v').to_string();
        let release_url = json
            .get("html_url")
            .and_then(|v| v.as_str())
            .unwrap_or("https://github.com/gnosticaAI/easynifti/releases")
            .to_string();
        let release_notes = json
            .get("body")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .chars()
            .take(1500)
            .collect::<String>();
        let published_at = json
            .get("published_at")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();

        let has_update = match (parse_semver(APP_VERSION), parse_semver(&latest_version)) {
            (Some(cur), Some(lat)) => lat > cur,
            _ => false,
        };

        Ok(UpdateCheckResult {
            current_version: APP_VERSION.to_string(),
            latest_version,
            has_update,
            release_url,
            release_notes,
            published_at,
        })
    })
    .await
    .map_err(|_| "Update check failed.".to_string())?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(ScopedPaths::default())
        .on_window_event(|window, event| {
            if let WindowEvent::DragDrop(DragDropEvent::Drop { paths, .. }) = event {
                let scoped = window.state::<ScopedPaths>();
                let accepted = scoped.add_read_paths(paths);
                remember_input_dir(window.app_handle(), paths);
                if !accepted.is_empty() {
                    let _ = window.emit("dicom-paths-dropped", accepted);
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            load_settings,
            save_settings,
            pick_dicom_folders,
            pick_dicom_files,
            pick_output_folder,
            validate_output_dir,
            clear_session_sources,
            scan_paths,
            read_file_head,
            read_file_bytes,
            write_output_file,
            open_output_folder,
            reveal_item_in_folder,
            get_machine_info,
            open_external_url,
            check_for_updates,
        ])
        .run(tauri::generate_context!())
        .expect("error while running EasyNIfTI");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_safe_filenames() {
        assert!(validate_safe_filename("SUB-001_MR_T1_3D_Brain_S001.nii.gz").is_ok());
        assert!(validate_safe_filename("../escape.nii.gz").is_err());
        assert!(validate_safe_filename("sub/dir.nii").is_err());
        assert!(validate_safe_filename("CON.nii.gz").is_err());
        assert!(validate_safe_filename(".hidden.nii").is_err());
        assert!(validate_safe_filename("").is_err());
    }

    #[test]
    fn splits_nifti_extensions() {
        assert_eq!(split_nifti_filename("scan.nii.gz"), ("scan", ".nii.gz"));
        assert_eq!(split_nifti_filename("scan.nii"), ("scan", ".nii"));
        assert_eq!(split_nifti_filename("scan.bval"), ("scan", ".bval"));
    }

    #[test]
    fn decodes_percent_encoded_headers() {
        assert_eq!(
            percent_decode("SUB-001%20scan.nii.gz").unwrap(),
            "SUB-001 scan.nii.gz"
        );
    }

    #[test]
    fn parses_semver_tags() {
        assert_eq!(parse_semver("v1.2.3"), Some((1, 2, 3)));
        assert_eq!(parse_semver("1.0.0-rc.1"), Some((1, 0, 0)));
        assert!(parse_semver("1.1.0") > parse_semver("1.0.0"));
    }
}
