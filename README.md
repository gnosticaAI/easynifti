<a href="https://gnostica.ai?source=EasyNIfTI">
  <img src="./src/assets/gnostica-symbol-animated.svg" alt="Gnostica AI" width="64" align="right" />
</a>

[![Release](https://img.shields.io/github/v/release/gnosticaAI/easynifti?color=336667&style=flat-square)](https://github.com/gnosticaAI/easynifti/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/gnosticaAI/easynifti/ci.yml?label=CI&color=336667&style=flat-square)](https://github.com/gnosticaAI/easynifti/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/License-Apache--2.0-336667?style=flat-square)](./LICENSE)
[![Offline](https://img.shields.io/badge/100%25-Offline-113333?style=flat-square)](./PRIVACY.md)
[![Platforms](https://img.shields.io/badge/macOS%20%7C%20Windows-Desktop-113333?style=flat-square)](https://github.com/gnosticaAI/easynifti/releases)

# EasyNIfTI

> **Convert, de-identify, organize, and preview DICOM imaging series into NIfTI files — completely offline.**

**EasyNIfTI** is a free, open-source, offline-first desktop application built for medical and neuroscience researchers. Drop one or multiple DICOM folders, review automatically classified research filenames, pick an output folder, click **Start to convert**, and inspect outputs right away in the built-in 3-plane NIfTI viewer. No accounts, no uploads, no CLI, no Python setup.

<br />

<div align="center">
  <img src="./docs/screenshots/easynifti-main.png" alt="EasyNIfTI main window" width="900" />
</div>

---

## Key Features

- **100% Offline & Local:** All scanning, conversion, header cleaning, and previewing run locally on your machine. Source DICOM files are strictly read-only.
- **Multi-Folder Recursive Discovery:** Drop mixed or nested folders; slices are automatically grouped by `StudyInstanceUID` and `SeriesInstanceUID`, with duplicate and conflicting `SOPInstanceUID` detection.
- **Smart, Editable Research Filenames:** Deterministic MR/CT sequence classification (`T1`, `T2`, `FLAIR`, `DWI`, `ADC`, `SWI`, `TOF`, `PD`, `Localizer`) with customizable names, global `Sex` & `Age` switches (preserving infant age units), and automatic `_2`, `_3` collision prevention.
- **Batch De-identification:** Cleans identifying NIfTI header fields (`descrip`, `aux_file`, `db_name`, `intent_name`) and strips NIfTI extensions across the whole batch. No JSON metadata sidecars are exported.
- **Full DICOM Metadata Inspector (`ⓘ`):** Search all DICOM tags, nested sequences, private tags, and per-instance values while seeing exactly which tags are removed or kept under your active privacy policy.
- **Sequential Batch Queue:** Converts one series at a time with real progress, **Pause / Resume**, **Cancel**, independent per-series retry, `.nii.gz` / `.nii` support, and `.bval`/`.bvec` companion files.
- **Quick NIfTI Preview (`👁`):** Fast 3-plane (Axial, Coronal, Sagittal), optional 3D render, and 4D volume preview powered by NiiVue — with direct **Open folder** and **Download as `.nii.gz`** actions.
- **English & Turkish** interface with Light, Dark, and System themes.

## volBrain & Neuroimaging Pipeline Compatibility

EasyNIfTI is designed so comparative neuroimaging studies can produce ready-to-upload `.nii.gz` files for pipelines such as **HippoFast**, **volBrain**, **FreeSurfer**, **FSL**, and **ITK-SNAP** in one offline step — without chaining separate anonymizers, CLI tools, or external viewers.

| volBrain Requirement | EasyNIfTI Behavior | Status |
| :--- | :--- | :---: |
| **Compressed `.nii.gz` format** (raw DICOM, `.nii`, and `.hdr/.img` are not accepted) | Outputs standard RFC 1952 `.nii.gz` by default (plus one-click **Download as `.nii.gz`** when `.nii` is selected) | ✅ Compatible |
| **Official `dcm2niix` conversion engine** | Powered directly by pinned `@niivue/dcm2niix` WASM (`-z n -b n -x n`) | ✅ Same engine |
| **Intact spatial headers (`qform` / `sform` / `pixdim`)** for MNI registration & hemisphere orientation | Strips only identifying text fields & NIfTI extensions; preserves `dim`, `pixdim`, `scl_slope`, `scl_inter`, `qform`, `sform`, and voxel payload untouched, and warns if `qform/sform = 0` | ✅ Preserved & verified |
| **Unprocessed, uncropped 3D brain FOV** | Explicitly disables 3D cropping (`-x n`); built-in 3-plane viewer lets you verify full-brain coverage before upload | ✅ Verified |
| **No patient name in folder/file names & no PHI leakage** | Never uses source directory or patient names (`SUB-001_MR_T1_3D_Brain_F_Age035_S007.nii.gz`); exports zero BIDS JSON sidecars and strips NIfTI header timestamps/text | ✅ Clean output |
| **Age & Sex for normative bounds** | Optional `Sex` and age-at-acquisition `Age` tokens (birth date never exported) are visible in filenames by default for easy entry into normative forms, and can be toggled off in one click | ✅ Research-ready |

<sub><em>Sources: [volBrain Tutorial](https://volbrain.net/tutorial) · [volBrain FAQ](https://volbrain.net/faq)</em></sub>

## Download & Install

Pre-built installers for **macOS (Apple Silicon & Intel)** and **Windows (x64)** are published on [GitHub Releases](https://github.com/gnosticaAI/easynifti/releases?source=EasyNIfTI).

> **Note on unsigned community builds:** Initial community builds are unsigned.
> - **macOS:** If Gatekeeper blocks first launch, right-click `EasyNIfTI.app` → **Open**, or run `xattr -cr /Applications/EasyNIfTI.app`.
> - **Windows:** If SmartScreen prompts, choose **More info → Run anyway**.

## Privacy & Intended Use

- **Zero telemetry, zero cloud uploads:** Manual **Check for updates** in Settings is the only built-in network request.
- **No PHI persistence:** Imported DICOM data, patient-to-research ID mappings, and conversion history are never saved.
- **De-identification limitations:** Header and filename cleaning does not perform facial defacing or pixel redaction and is not a legal anonymization guarantee. See [PRIVACY.md](./PRIVACY.md) and [SECURITY.md](./SECURITY.md).
- **Research use only:** EasyNIfTI is intended strictly for academic and scientific research use only. It is not intended for diagnosis, clinical decision-making, or treatment planning.

## Development

Prerequisites: **Bun 1.3+** and the **Rust** toolchain.

```bash
bun install
bun run typecheck
bun run test
bun run tauri:dev
```

Build desktop bundle locally:

```bash
CI=true bun run tauri:build -- --bundles dmg
```

## License & Credits

Licensed under **Apache-2.0** (see [LICENSE](./LICENSE)). Built with `@niivue/dcm2niix`, `@niivue/niivue`, `dicom-parser`, `Tauri 2`, `React 19`, `Tailwind CSS`, and `shadcn/ui`. See [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) and [CHANGELOG.md](./CHANGELOG.md).

---

<div align="center">
  <br />
  <a href="https://gnostica.ai?source=EasyNIfTI">
    <img src="./src/assets/gnostica-logo-animated.svg" alt="Gnostica AI" width="220" />
  </a>
  <p><em>Shaping the Future of MRI</em></p>
</div>
