<div align="center">
  <img src="docs/logo.png" alt="TeleDrive-AU Aero-Prism Logo" width="145" height="145" />
  <h1>TeleDrive-AU</h1>
  <h3><em>Artificial-Unintellegence Edition</em></h3>
  <p>
    <strong>Unlimited personal cloud storage powered by your private Telegram channels</strong><br/>
    Google Drive-Inspired Workspace • Automatic Telegram Channel Folder Sync • 4-Provider Cloud Import with 2 GiB Auto-Splitting
  </p>
  <p>
    <img src="https://img.shields.io/badge/License-GNU_GPL--3.0-2563EB?style=for-the-badge&logo=gnu&logoColor=white" alt="License: GNU GPL-3.0" />
    <img src="https://img.shields.io/badge/Engine-Tauri_v2_%7C_Rust_%7C_React_19_%7C_GramJS-0891B2?style=for-the-badge&logo=rust&logoColor=white" alt="Engine" />
    <img src="https://img.shields.io/badge/By-Artificial--Unintellegence-7C3AED?style=for-the-badge" alt="By Artificial-Unintellegence" />
  </p>

</div>

---

## 🌟 Why TeleDrive-AU?

Telegram gives every user virtually unlimited cloud storage inside private channels—but browsing large media collections, organizing folders, and uploading massive files from remote links feels clunky in a chat interface. **TeleDrive-AU** turns your private Telegram channels into a fast, native desktop and mobile cloud drive with zero server costs:

* **🚀 Zero Relay Servers:** Connects directly from your device to Telegram's MTProto servers over TLS—no middleman backend, no monthly storage fees, and no upload bandwidth throttling.
* **📺 Instant Telegram Channel Sync:** Automatically detects your existing private Telegram channels (such as your Movies or Media archives) and mounts them as folders inside **My Drive** right after login.
* **⚡ Native Rust + Tauri v2 Performance:** Ultra-low memory footprint, hardware biometric / PIN app lock, and instant offline browsing powered by an IndexedDB local catalog cache.

---

## ✨ Complete Feature Showcase

### 1. 🎨 Google Drive-Inspired Workspace & Aero-Prism Identity
* Familiar left navigation rail (`My Drive`, `Recent`, `Starred`, `Trash`, `Backups`, `Settings`) paired with a floating **`+ New`** quick-action menu.
* Switch effortlessly between rich **Grid** thumbnails and dense **List** views, navigate nested folders via interactive breadcrumbs, and filter files in real time.
* Custom **Aero-Prism `AU`** icon suite and refined dark/light surface styling.

### 2. 📺 Automatic Telegram Channel Folder Sync
* Automatically mounts your existing private Telegram channels as top-level folders in **My Drive** on sign-in—no manual importing or re-uploading required.
* Browse, stream, and download previously saved movies, series, and documents immediately, with built-in protection so trashing an imported item never deletes unrelated messages in your drive.

### 3. ☁️ 4-Provider Cloud Import (`2 GiB` Auto-Splitting)
* From **Import from Cloud**, connect **Google Drive**, **Google Photos**, **OneDrive**, or **Dropbox** via **OAuth PKCE** (bring your own Client ID in **Settings → Cloud Imports**) or by pasting an access token directly — no custom OAuth app needed to get started.
* Browse files and folders from the selected provider, pick what to migrate, and stream each authenticated download URL (`Authorization: Bearer <token>`) straight into your Telegram cloud via the Rust chunked streamer (`src-tauri/src/remote_upload.rs`) without loading 4 GB+ files into RAM.
* Automatically slices oversized files at exact **2 GiB** boundaries into ordered Telegram parts and registers them as **one unified file entry** in your drive.

### 4. 🖥️ Universal In-App File Previewer
* **Media Streaming:** Stream videos and audio directly from Telegram chunks without waiting for the entire file to finish downloading.
* **Documents & Office Suite:** Native viewers for multi-page PDFs, Word documents (`.docx`, `.odt`), spreadsheets (`.xlsx`, `.csv`), presentations (`.pptx`), and eBooks (`.epub`).
* **Code & Archives:** Syntax-highlighted code viewer (`50+` languages) and interactive archive explorer (`.zip`, `.tar.gz`, `.7z`, `.apk`).

### 5. 🔒 Zero-Knowledge Privacy, Security & Multi-Account
* Optional client-side **TDE1 AES-256-GCM** encryption so files are encrypted on your device before ever touching Telegram.
* Native hardware biometric authentication, customizable PIN lock screen, and isolated multi-account switching.
---

## 🚧 Development Roadmap & Status

| Module | Status | Details |
| :--- | :--- | :--- |
| **Google Drive-Style UI & Aero-Prism Branding** | ✅ **Live** | Navigation rail, `+ New` quick menu, Grid/List views, and custom icon set |
| **Automatic Telegram Channel Folder Sync** | ✅ **Live** | Auto-mounts existing private Telegram channels into My Drive on login |
| **`> 2 GiB / 4 GiB` Multi-Part Engine & Previewer** | ✅ **Live** | Ordered segment splitting, unified catalog indexing, and instant media streaming |
| **Linux Native Packages (`.deb` & `.AppImage`)** | ✅ **Live** | Tested and verified on Ubuntu / Debian / Linux Mint (`amd64`) |
| **4-Provider Cloud Import (Google Drive, Photos, OneDrive, Dropbox)** | ✅ **Live** | OAuth PKCE / access-token connect, selective file browser, and Rust 2 GiB chunked Telegram streamer |
| **Windows, Android & macOS Release Binaries** | 🔄 **In Progress** | Cross-platform `.exe`/`.msi`, `.apk`, and universal `.dmg` packages |

---

## ⚙️ System Architecture

```text
┌──────────────────────────────────────────────────────────────────────┐
│                     React 19 + Tailwind CSS v4 UI                    │
│   ┌───────────────────────┐            ┌─────────────────────────┐   │
│   │   Zustand + IndexedDB │            │  GramJS MTProto Engine  │   │
│   │   (Schema v3 Catalog) │            │  (512 KiB Pipelining)   │   │
│   └───────────┬───────────┘            └────────────┬────────────┘   │
└───────────────┼─────────────────────────────────────┼────────────────┘
                │ Tauri v2 IPC                        │ Direct TLS 443
┌───────────────▼───────────┐            ┌────────────▼────────────────┐
│     Tauri v2 Rust Core    │            │      Telegram Cloud API     │
│  • Stronghold Key Vault   │            │  • Private Storage Channel  │
│  • Remote Range Streamer  │            │  • Imported Media Channels  │
└───────────────────────────┘            └─────────────────────────────┘
```

1. **Direct MTProto Transport:** Authenticates directly with Telegram data centers over TLS port `443`—zero intermediate servers.
2. **Pipelined Chunk Streaming:** Transfers files in `512 KiB` chunks with adaptive `FloodWait` handling, SHA-256 deduplication, and automatic `2 GiB` boundary splitting.
3. **Pinned Schema v3 Catalog:** Stores your virtual folder hierarchy inside a compressed JSON index pinned to your private channel and mirrored locally in IndexedDB for instant startup.

---

## 🚀 Quick Start & Installation

### 🐧 Linux (`amd64` / `x86_64`)

| Package Format | Best For | Installation Command |
| :--- | :--- | :--- |
| **Debian Package (`.deb`)** | Ubuntu, Debian, Linux Mint, Pop!_OS | `sudo apt install ./TeleDrive_0.1.6_amd64.deb` |
| **Portable AppImage (`.AppImage`)** | Fedora, Arch, openSUSE, or no-install runs | `chmod +x TeleDrive_0.1.6_amd64.AppImage && ./TeleDrive_0.1.6_amd64.AppImage` |

### 🛠️ Building from Source

```bash
# 1. Clone the repository
git clone https://github.com/Artificial-Unintellegence/TeleDrive-AU.git
cd TeleDrive-AU

# 2. Install frontend dependencies & apply MTProto patches
npm install

# 3. Launch in desktop development mode
npm run tauri dev

# 4. Build production Linux installers (.deb & .AppImage)
npm run tauri build -- --bundles deb,appimage
```
---

## 📜 Attribution & Open-Source License

* **Modified & Maintained By:** **Artificial-Unintellegence** (December 2026) — featuring the Google Drive-inspired interface overhaul, custom Aero-Prism `AU` visual identity, automatic Telegram channel folder mounting, and the Rust 4-provider cloud import / `2 GiB` streaming engine.
* **Upstream Foundation:** Built upon the open-source codebase of https://github.com/senapati484/teledrive.
* **License:** In accordance with upstream copyleft terms, **TeleDrive-AU** is distributed under the **GNU General Public License v3.0 (GPL-3.0)** — see [LICENSE](./LICENSE) for complete license details.

---

## ⌨️ Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `/` or `Ctrl + F` | Focus instant drive search bar |
| `Ctrl + A` | Select all files and folders in current view |
| `Ctrl + D` | Download selected items |
| `F2` | Rename selected file or folder |
| `Delete` / `Backspace` | Move selected items to Trash |
| `Esc` | Clear active selection or close modal |

---

## ❓ Frequently Asked Questions

**Q: Does TeleDrive-AU upload my files to any third-party server?**  
No. All authentication and file transfers happen directly between your device and Telegram's official MTProto servers over encrypted TLS connections.

**Q: Will my existing Telegram channel movies appear automatically?**  
Yes. Once you sign in, TeleDrive-AU automatically detects your private Telegram channels and mounts them as folders in **My Drive** so you can stream or download existing videos immediately without re-uploading.

**Q: How does the 2 GiB splitting work for 4 GB+ files?**  
Standard Telegram accounts have a 2 GiB per-message file limit. TeleDrive-AU automatically splits larger files into ordered 2 GiB segments during upload and indexes them as **one single unified file** in your drive, seamlessly reassembling the stream whenever you play or download it.

**Q: How do I migrate files from another cloud provider?**  
Open **Import from Cloud**, pick Google Drive, Google Photos, OneDrive, or Dropbox, then connect with OAuth PKCE (add your Client ID under **Settings → Cloud Imports**) or paste an access token. Browse your files, select the ones you want, and TeleDrive-AU streams each one into your private Telegram channel with automatic 2 GiB splitting — nothing is ever relayed through a third-party server.

---

## 🤝 Contributing & Feedback

Contributions, bug reports, and feature ideas are always welcome:
* **Report Bugs:** Open an issue with your OS version, steps to reproduce, and any console logs.
* **Suggest Improvements:** Share ideas for new cloud connectors, UI refinements, or platform packaging.
* **Pull Requests:** Fork the repository, create a feature branch, verify `npm test` and `cargo check` pass, and submit a PR.

---

<div align="center">
  <p><strong>Crafted by Artificial-Unintellegence</strong></p>
  <p><sub>Disclaimer: TeleDrive-AU is an independent open-source client and is not affiliated with, sponsored by, or endorsed by Telegram FZ-LLC or the cloud providers listed above.</sub></p>
</div>
