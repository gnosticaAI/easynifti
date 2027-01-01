# Changelog

All notable changes to **EasyNIfTI** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.1] - 2027-01-01

### Added
- **In-app Legal & Trust Menu (EN / TR):** Added a `Privacy · Security · License` (`Gizlilik · Güvenlik · Lisans`) menu to the left side of the application footer opening a tabbed bilingual modal with full Privacy Policy, Security Policy, Apache-2.0 License, Trademark Notice, and the complete Third-Party Open-Source Notices table.
- **Deterministic Age-at-Acquisition Derivation:** When DICOM `PatientAge (0010,1010)` is absent but both `PatientBirthDate (0010,0030)` and `AcquisitionDate (0008,0022)` / `StudyDate (0008,0020)` are explicitly present, EasyNIfTI now deterministically derives exact age at acquisition (`nnnY` / `nnnM` / `nnnD` for infants) without ever exporting birth dates or guessing missing values.
- **Spatial Orientation Verification (`qform` / `sform`):** Validates NIfTI `qform_code` and `sform_code` after conversion and warns in both the series list and NIfTI preview modal if both are `0` (helping prevent silent registration rejections in downstream pipelines such as volBrain).

### Changed
- **Explicit No-Crop `dcm2niix` Guarantee (`-x n`):** Explicitly passes `-x n` to `dcm2niix` to guarantee 3D volumes are never cropped and full-brain FOV is preserved across engine versions.
- **Transparent Enterprise Privacy & Security Documentation:** Updated [PRIVACY.md](./PRIVACY.md), [SECURITY.md](./SECURITY.md), [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md), and [README.md](./README.md) (including a volBrain compatibility matrix) to reflect actual runtime behavior accurately — including default-ON optional `Sex` & `Age` filename switches (independent from NIfTI header cleaning), locally remembered input/output folder paths in `settings.json`, zero network transmission, and an explicit [DICOM PS3.15 §E.3.7](https://dicom.nema.org/medical/dicom/current/output/html/part15.html#sect_E.3.7) re-identification risk reference.
- **CI & Release Workflows:** Upgraded GitHub Actions `actions/checkout` from `v4` to `v7` (Node.js 24 runtime compatible).

## [1.0.0] - 2026-12-31

### Added
- Initial open-source release of **EasyNIfTI** (Apache-2.0) for macOS (Apple Silicon & Intel) and Windows (x64).
- 100% offline recursive DICOM discovery, series grouping, duplicate/conflicting `SOPInstanceUID` detection, and deterministic MR/CT sequence classification.
- Batch DICOM-to-NIfTI conversion powered by `@niivue/dcm2niix` WASM with `.nii.gz` / `.nii` support, `.bval`/`.bvec` companion outputs, Pause/Resume/Cancel controls, and automatic `_2`, `_3` no-overwrite collision handling.
- Batch NIfTI header de-identification (`Strict` / `Keep technical numeric parameters`), full read-only DICOM Metadata Inspector (`ⓘ`), and built-in 3-plane + 3D NIfTI quick preview viewer powered by NiiVue (`👁`).
- English & Turkish localization, Light/Dark/System themes, Help & Diagnostics modal with last 10 sanitized error logs, and manual GitHub Releases update check.

[1.0.1]: https://github.com/gnosticaAI/easynifti/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/gnosticaAI/easynifti/releases/tag/v1.0.0
