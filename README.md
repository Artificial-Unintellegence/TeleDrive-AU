<div align="center">
  <img src="docs/logo.png" alt="TeleDrive Logo" width="140" height="140" />
  <h1>TeleDrive</h1>
  <h3><em>Artificial-Unintellegence Edition</em></h3>
  <p><strong>Turn your private Telegram channels into a fast, unlimited, zero-server personal cloud drive.</strong></p>
  <p><code>License: GPL-3.0</code> • <code>Engine: Tauri v2 + Rust + React 19 + GramJS</code> • <code>By Artificial-Unintellegence</code></p>
</div>

---

## 🌟 Why TeleDrive?
TeleDrive transforms your private Telegram channels into a Google Drive-inspired workspace with zero backend servers or subscription fees.

* **🚀 Direct MTProto Connection:** Encrypted direct connection to Telegram data centers with zero third-party relay servers.
* **📺 Instant Channel Access:** Automatically mounts existing Telegram channels as folders in **My Drive** so your saved movies and files appear right after login.
* **⚡ Native Rust + Tauri v2 Speed:** Lightweight desktop and mobile experience with biometric/PIN app locks and offline IndexedDB catalog caching.

---

## ✨ Complete Feature Showcase

### 1. 🎨 Google Drive-Inspired Workspace
* Clean left navigation rail (`My Drive`, `Recent`, `Starred`, `Trash`, `Backups`, `Settings`) with a prominent **`+ New`** action menu.
* Responsive **Grid** and **List** views, instant search, breadcrumb navigation, and custom **Aero-Prism `AU`** branding.

### 2. 📺 Automatic Telegram Channel Folder Sync
* Automatically detects your private Telegram channels and mounts them as top-level folders in **My Drive**—no re-uploading required.
* Stream or download previously saved movies, videos, and documents immediately, with non-destructive trashing protection.

### 3. 📦 Smart Multi-Part File Handling (`> 2 GiB / 4 GiB`)
* Automatically splits oversized files into deterministic ordered segments and seamlessly reassembles them on download or playback.
* Built-in SHA-256 duplicate detection avoids re-uploading identical files already stored in your drive.

### 4. 🖥️ Universal In-App File Previewer
* Built-in viewers for video/audio streaming, multi-page PDFs, Office documents (`.docx`, `.xlsx`, `.pptx`), eBooks (`.epub`), code files with syntax highlighting, and interactive archives (`.zip`, `.tar.gz`, `.apk`).

### 5. 🔒 Privacy, Security & Multi-Account Support
* Optional zero-knowledge client-side encryption (**TDE1 AES-256-GCM**) before files leave your device.
* Hardware biometric / PIN lock screen and isolated multi-account switching.
---

## 🚧 Roadmap & Features
* **Live:** Google Drive-style UI with Aero-Prism branding, auto Telegram channel folder sync, and a >2 GiB multi-part streaming/preview engine.
* **In Progress:** Direct link and TeraBox URL streaming via Rust with automatic large-file splitting.
* **Planned:** Cross-platform release binaries for Windows, Android, and macOS.

## ⚙️ Architecture Overview
Built on a React 19 + Tailwind UI front-end communicating with a Tauri v2 Rust Core and a GramJS MTProto Engine for direct TLS Telegram channel sync and indexing.

## 🚀 Quick Start & Build
For Debian/Ubuntu/Mint (.deb) or Portable (.AppImage) installation steps, as well as full developer build instructions and licensing details, please refer to the original repository at [senapati484/teledrive](https://github.com).
