<div align="center">
  <img src="docs/logo.png" alt="TeleDrive Logo" width="120" height="120" />
  <h1>TeleDrive</h1>
  <h3><em>Artificial-Unintellegence Edition</em></h3>
  <p><strong>Unlimited personal cloud storage powered by your private Telegram channels</strong><br/>Google Drive-inspired UI • Automatic Telegram Channel Sync • Remote URL & TeraBox Streaming with 2 GiB Auto-Splitting</p>
  <p><code>License: GPL-3.0</code> • <code>Platforms: Linux | Windows | Android | macOS</code> • <code>By Artificial-Unintellegence</code></p>
</div>

---

## Key Features

- **Google Drive-Inspired UI:** Familiar left navigation rail, floating `+ New` action menu, breadcrumb navigation, grid/list views, and custom Aero-Prism `AU` branding.
- **Auto Telegram Channel Sync:** Automatically mounts your existing private Telegram channels (such as your Movies or Media channels) as folders inside My Drive on login—stream or download existing files instantly without re-uploading.
- **Upload from Link & TeraBox:** Paste direct HTTP/HTTPS URLs or TeraBox share links (`terabox.com`, `1024terabox.com`, `teraboxapp.com`) to stream remote files straight to Telegram via Rust (`src-tauri`) with zero RAM bloat.
- **Smart 2 GiB Auto-Splitting:** Automatically splits remote or local files larger than 2 GiB (e.g., 4 GB+ movies) into ordered 2 GiB segments and indexes them as one unified file in your drive.
- **Zero-Server Privacy:** Connects directly to Telegram MTProto via GramJS—no third-party backend servers, optional client-side AES-256-GCM encryption, and local vault cookie storage.

---

## Quick Start (Linux)

- **Debian / Ubuntu / Mint (`.deb`):** `sudo apt install ./TeleDrive_0.1.6_amd64.deb`
- **Portable AppImage (`.AppImage`):** `chmod +x TeleDrive_0.1.6_amd64.AppImage && ./TeleDrive_0.1.6_amd64.AppImage`

---

## Build from Source

```bash
npm install
npm run tauri dev
# Production build:
npm run tauri build -- --bundles deb,appimage
```

---

## Credits & License

- **Modified & Maintained By:** Artificial-Unintellegence (December 2026)
- **Original Upstream Project:** Based on [senapati484/teledrive](https://github.com/senapati484/teledrive)
- **License:** Distributed under the **GNU General Public License v3.0 (GPL-3.0)** — see [LICENSE](./LICENSE).
