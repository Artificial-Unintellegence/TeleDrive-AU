<div align="center">
  <img src="./docs/logo.png" alt="TeleDrive Aero-Prism Logo" width="130" height="130" />
  <h1>TeleDrive</h1>
  <h3><em>Artificial-Unintellegence Edition</em></h3>
  <p>
    <strong>Unlimited personal cloud storage powered by your private Telegram channels</strong><br/>
    Google Drive-inspired UI • Automatic Telegram Channel Sync • Remote URL & TeraBox Streaming with 2 GiB Auto-Splitting
  </p>

  <p>
    <a href="./LICENSE"><img src="https://shields.io" alt="License: GPL-3.0" /></a>
    <a href="https://github.com"><img src="https://shields.io" alt="Platforms" /></a>
    <a href="https://github.com"><img src="https://shields.io" alt="Original Repo" /></a>
  </p>
</div>

---

> **⚖️ Open-Source Attribution & GPL-3.0 Notice**  
> This project (**`Artificial-Unintellegence/teledrive`**) is a modified derivative of **[senapati484/teledrive](https://github.com)**, updated in **December 2026** by **Artificial-Unintellegence**.  
> In compliance with the **GNU General Public License v3.0 (GPL-3.0)**, all source code and modifications remain open-source under **[GPL-3.0](./LICENSE)**.

---

## ✨ Key Features

| Feature | Description |
| :--- | :--- |
| **🎨 Google Drive-Inspired UI** | Familiar left navigation rail, floating **`+ New`** action menu, breadcrumb navigation, grid/list views, and custom **Aero-Prism `AU`** branding. |
| **📺 Auto Telegram Channel Sync** | Automatically mounts your existing private Telegram channels (such as your Movies or Media channels) as folders inside **My Drive** on login—stream or download existing files instantly without re-uploading. |
| **🔗 Upload from Link & TeraBox** | Paste direct HTTP/HTTPS URLs or TeraBox share links (`terabox.com`, `1024terabox.com`, `teraboxapp.com`) to stream remote files straight to Telegram via Rust (`src-tauri`) with zero RAM bloat. |
| **✂️ Smart 2 GiB Auto-Splitting** | Automatically splits remote or local files larger than **2 GiB** (e.g., 4 GB+ movies) into ordered 2 GiB segments and indexes them as **one unified file** in your drive. |
| **🔒 Zero-Server Privacy** | Connects directly to Telegram's MTProto network via GramJS—no third-party backend servers, optional client-side AES-256-GCM encryption, and local vault cookie storage. |

---

## 🚀 Quick Start & Installation

### 🐧 Linux (Available Now)

| Package Type | Architecture | Install Command |
| :--- | :--- | :--- |
| **Debian / Ubuntu / Mint (`.deb`)** | `amd64` (`x86_64`) | `sudo apt install ./TeleDrive_0.1.6_amd64.deb` |
| **Portable AppImage (`.AppImage`)** | `amd64` (`x86_64`) | `chmod +x TeleDrive_0.1.6_amd64.AppImage && ./TeleDrive_0.1.6_amd64.AppImage` |

Download installers from the **[Releases Page](https://github.com)**.

---

## 🛠️ Build from Source

<details>
<summary><strong>Click to expand developer build instructions</strong></summary>

### 1. Prerequisites
* **Node.js** 20+
* **Rust** (stable toolchain via `rustup`)
* **Linux System Libraries** (Debian/Ubuntu):
  ```bash
  sudo apt install -y libwebkit2gtk-4.1-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev build-essential
  ```

### 2. Run Locally in Dev Mode
```bash
git clone https://github.com
cd teledrive
npm install
npm run tauri dev
```

### 3. Build Production Installers
```bash
npm run tauri build -- --bundles deb,appimage
```

</details>

---

## 📜 Credits & License

* **Original Upstream Project:** [https://github.com](https://github.com)
* **UI Overhaul, Channel Sync & Remote Link Engine (Dec 2026):** **Artificial-Unintellegence**
* **License:** [GNU General Public License v3.0 (GPL-3.0)](./LICENSE)
