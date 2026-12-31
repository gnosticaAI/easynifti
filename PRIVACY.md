# Privacy Policy & Data Handling

Gnostica DICOM Converter is designed as an **offline-first, privacy-conscious** desktop application for scientific research.

## What stays on your device

- All DICOM discovery, metadata inspection, sequence classification, NIfTI conversion, header cleaning, and quick NIfTI previewing execute **100% locally** on your machine.
- Source DICOM files are strictly **read-only** and are never altered, renamed, or deleted.
- The application contains **zero analytics, zero telemetry, zero advertising, and zero remote crash reporting**.

## What is saved in local settings

Only non-identifying UI preferences are persisted in your OS user configuration folder (`settings.json`):
- Selected language (`en` / `tr`)
- Theme preference (`light` / `dark` / `system`)
- Default output format (`.nii.gz` / `.nii`)
- Global filename demographic switch states (`Sex`, `Age` — OFF by default)
- Global NIfTI header cleaning mode (`strict` / `keep_technical`)
- First-launch onboarding completion flag

## What is NEVER persisted

- Imported DICOM files or tag values
- Patient-to-research-ID mappings (`SUB-001` exists only in RAM during the active session)
- Conversion history, recent input folders, or output paths
- NIfTI image caches, thumbnails, or patient-identifying logs

## Network access

- The WebView Content Security Policy blocks external network calls.
- The **only** built-in network request is the manual **Check for updates** button in Settings, which queries the public GitHub Releases API without sending any patient data, file paths, or diagnostics.
- Website, source code, and contact links open your default web browser only when explicitly clicked.

## Important de-identification limitations

- Cleaning filenames and NIfTI headers (`descrip`, `aux_file`, `db_name`, `intent_name`, extensions) does **not** guarantee legal anonymization or DICOM PS3.15 compliance.
- This version does **not** remove facial anatomy (defacing) or redact text burned into image pixels.
- Enabling optional `Sex` or `Age` filename tokens may increase re-identification risk when combined with other records.
- **Research use only:** Not intended for diagnosis, clinical decision-making, or treatment planning.
