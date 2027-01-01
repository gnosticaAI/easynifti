# Security Policy

**EasyNIfTI** (developed by **Gnostica AI / GNOSTICA YAZILIM A.Ş.**) is engineered as a local-first desktop application with defense-in-depth filesystem, memory, and WebView boundaries.

## Security Architecture

- **Scoped Filesystem Access:** The Rust/Tauri backend strictly enforces an in-memory session allowlist. It only permits reading files inside directories or files explicitly dropped onto the window or selected via native OS file dialogs, and only permits writing inside the explicitly chosen output folder.
- **Symlink & Path Traversal Protection:** Recursive directory scanning bounds traversal depth, detects symlink loops, and rejects symlinks escaping authorized roots. Output filenames strip extensions, disallow path separators (`/` and `\`), reject `..` traversal segments, and neutralize reserved OS device names.
- **Atomic No-Overwrite Writes:** Output NIfTI files are written to a temporary file inside the target directory, flushed to disk, and finalized atomically with deterministic `_2`, `_3` collision suffixes so pre-existing files are never overwritten or corrupted.
- **Strict Content Security Policy (CSP):** External network fetches and arbitrary script execution are blocked in the desktop WebView. The only outbound request is the manual, user-triggered **Check for updates** command in Rust targeting the public GitHub Releases API.
- **Sanitized Diagnostics:** In-memory error logs automatically strip file paths and identifying details and are pruned to a maximum of 10 entries per session.

## Reporting a Vulnerability

If you discover a security or privacy issue in EasyNIfTI, please report it privately to **info@gnostica.ai** instead of opening a public GitHub issue. We will acknowledge receipt promptly and coordinate responsible disclosure.
