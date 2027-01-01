# Privacy Policy & Data Handling

**EasyNIfTI** (developed by **Gnostica AI / GNOSTICA YAZILIM A.Ş.**) is an **offline-first, privacy-transparent** desktop application for converting DICOM imaging series into NIfTI files for scientific research.

## 1. Offline-First Execution & Zero Data Transmission

- All DICOM scanning, metadata inspection, sequence classification, NIfTI conversion, NIfTI header cleaning, and 3-plane NIfTI previewing execute **100% locally** on your machine.
- Source DICOM files are strictly **read-only** and are never modified, renamed, moved, or deleted.
- EasyNIfTI contains **zero analytics, zero telemetry, zero advertising, and zero remote crash reporting**. No imaging data, patient identifiers, filenames, or folder paths are ever transmitted over the network.

## 2. Demographic Tokens (`Sex` & `Age`) in Filenames

EasyNIfTI is built for research workflows where cohort stratification by sex and age is routinely required. Accordingly, the global **`Sex`** and **`Age`** filename switches are **enabled (ON) by default** and remain fully optional:

- **Independent from NIfTI header cleaning:** Filename demographic tokens and NIfTI header cleaning (`Strict` vs. `Keep numeric acquisition parameters`) are separate, independent controls.
- **Age at acquisition date:** When `Age` is enabled, EasyNIfTI uses DICOM `PatientAge` `(0010,1010)` — or, if absent, deterministically derives age at the acquisition/study date from `AcquisitionDate` `(0008,0022)` / `StudyDate` `(0008,0020)` and `PatientBirthDate` `(0010,0030)`. **`PatientBirthDate` and acquisition/study dates are never exported** in filenames or NIfTI headers.
- **Sex from DICOM `PatientSex`:** When `Sex` is enabled, the value is read directly from DICOM `PatientSex` `(0010,0040)` (`M`, `F`, or `O`).
- **No guessing or inference:** Missing or invalid demographic fields are omitted — EasyNIfTI never estimates, fabricates, or infers missing values.
- **Full transparency & one-click control:** Live output filename previews are shown for every series before conversion begins, both switches can be toggled off with a single click, and your preference is remembered locally.

### Standards Context & Re-identification Risk

The DICOM standard defines retaining patient characteristics such as age and sex as a separate, recognized option for research workflows ([DICOM PS3.15 §E.3.7 — Retain Patient Characteristics Option](https://dicom.nema.org/medical/dicom/current/output/html/part15.html#sect_E.3.7)). However, retaining demographic fields such as `Age` or `Sex` can contribute to **re-identification risk** when outputs are combined with external clinical, institutional, or public datasets. Researchers remain responsible for configuring switches in accordance with their IRB/ethics approval and applicable data-protection regulations (e.g., HIPAA, GDPR, KVKK).

## 3. What Is Saved Locally (`settings.json`)

Only local UI preferences and workflow convenience paths are saved in your OS user configuration directory (`settings.json` — never transmitted):

- Selected interface language (`en` / `tr`)
- Appearance preference (`light` / `dark` / `system`)
- Default output format (`.nii.gz` / `.nii`)
- Global filename demographic switch preferences (`includeSex`, `includeAge` — both `true` by default)
- Global NIfTI header cleaning policy (`strict` / `keep_technical`)
- First-launch onboarding completion flag
- **Last selected input folder and output folder paths** (remembered locally for convenience; never shared or uploaded)

## 4. What Is Never Persisted to Disk

- Imported DICOM files or extracted DICOM metadata tags
- Patient-to-research-ID mappings (`SUB-001` exists in RAM only for the active session and resets when cleared or closed)
- Conversion history or lists of converted subjects/series
- NIfTI image caches or thumbnails
- Session diagnostic logs (sanitized to strip paths/identifiers and capped at the last 10 entries in RAM only)

## 5. Network Access

- The desktop WebView Content Security Policy blocks external network requests from application code.
- The **only** built-in network request is the manual **Check for updates** button in Settings, which queries the public GitHub Releases API for `gnosticaAI/easynifti` without sending any patient data, file paths, or diagnostics.
- External links (website, documentation, DICOM standard reference, GitHub repository, support email) open in your default web browser only when you explicitly click them.

## 6. De-identification Scope & Intended Use

- EasyNIfTI explicitly documents which metadata fields are cleared and which optional demographic tokens remain in filenames; it does **not** guarantee legal anonymization or full DICOM PS3.15 Basic Profile compliance.
- EasyNIfTI does **not** perform facial defacing (skull/face stripping) and does **not** redact text burned into image pixels.
- **Research use only:** EasyNIfTI is intended strictly for academic and scientific research. It is not a medical device and is not intended for clinical diagnosis, patient monitoring, or treatment decisions.

## Contact

For privacy or data-handling inquiries, contact **info@gnostica.ai**.
