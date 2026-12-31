# Security Policy

## Security Architecture

- **Scoped Filesystem Access:** The Rust backend only allows reading files inside directories explicitly dropped onto the window or chosen via native OS file dialogs, and only allows writing inside the explicitly chosen output folder.
- **Symlink & Traversal Protection:** Recursive scanning bounds directory depth, detects symlink loops, and rejects symlinks escaping authorized roots. Output filenames reject path separators, traversal segments, and reserved OS device names.
- **Atomic No-Overwrite Writes:** Outputs are written to a temporary file inside the destination directory, synced, and finalized atomically with automatic `_2`, `_3` collision numbering so existing files are never overwritten.
- **Strict CSP:** External network calls and arbitrary script execution are blocked in the desktop WebView.

## Reporting a Vulnerability

If you discover a security or privacy issue, please report it privately to **info@gnostica.ai** instead of opening a public issue.
