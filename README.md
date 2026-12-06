<div align="center">

<img src="src/public/icon/icon-256.png" alt="Dockyard Logo" width="120" height="120" />

# Dockyard

**A free, open-source, local-first Startpage, Bookmark & Session Manager for Chrome and Firefox.**

*Combine the visual multi-column dashboard of **Start.me**, the live tab-workspace flow of **Toby**, and crash-proof **Session Management** — with zero paywalls, zero ads, zero tracking, and zero vendor lock-in.*

<p>
  <a href="#installation"><img src="https://img.shields.io/badge/Chrome-MV3-38BDF8?style=flat-square&logo=googlechrome&logoColor=white" alt="Chrome MV3" /></a>
  <a href="#installation"><img src="https://img.shields.io/badge/Firefox-MV3-2DD4BF?style=flat-square&logo=firefoxbrowser&logoColor=white" alt="Firefox MV3" /></a>
  <a href="#cross-device-sync"><img src="https://img.shields.io/badge/Sync-Gist%20%7C%20WebDAV%20%7C%20GDrive-0E1629?style=flat-square&labelColor=070C17" alt="Sync Providers" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-34D399?style=flat-square" alt="MIT License" /></a>
</p>

<p>
  <a href="#why-dockyard">Why Dockyard</a> •
  <a href="#features">Features</a> •
  <a href="#themes--ui-styles">Themes & Styles</a> •
  <a href="#cross-device-sync">Cross-Device Sync</a> •
  <a href="#installation">Installation</a> •
  <a href="#development">Development</a>
</p>

</div>

---

## Why Dockyard?

Most modern bookmark and tab managers force an unfair tradeoff: **Start.me** puts ads, page caps, and cloud latency behind a mandatory account; **Toby** locked longtime users behind steep paywalls and strict tab limits; and dedicated session savers lack a visual startpage.

**Dockyard** unifies all three into a single, blazing-fast, local-first Manifest V3 extension built for **Chrome, Brave, Edge, Arc, Brizo, and Firefox**.

| Capability | **Dockyard** | Start.me (Free) | Toby (Free) | Tab Session Manager |
| :--- | :---: | :---: | :---: | :---: |
| **100% Free & Open Source (MIT)** | ✅ | ❌ Ads + Pro paywall | ❌ Strict tab cap / \$40+ yr | ✅ |
| **Dual Mode (Startpage ↔ Toby)** | ✅ 1-Click Switch | Startpage only | Tab manager only | Popup only |
| **Chrome & Firefox MV3 Parity** | ✅ Single Codebase | ✅ | ⚠️ Chrome-centric | ✅ |
| **Zero Mandatory Account / Local-First** | ✅ IndexedDB (<50ms) | ❌ Cloud-only | ❌ Account required | ✅ |
| **Lazy / Discarded Session Restore** | ✅ Low-RAM Restore | ❌ | ❌ | ✅ |
| **Native Tab Groups (Chrome + Firefox)** | ✅ Chrome 89+ & FF 139+ | ❌ | ⚠️ Partial | ⚠️ Chrome-only |
| **Portable Session Export & Re-Import** | ✅ JSON / MD / Backup | ❌ | ⚠️ Limited | ✅ |
| **Zero-Server Sync (Gist / WebDAV / GDrive)** | ✅ + AES-GCM-256 E2EE | Proprietary cloud | Proprietary cloud | Google Drive only |
| **Cross-Browser "Other Devices" Open Tabs** | ✅ Chrome ↔ Firefox | ❌ | ❌ | ❌ |

---

## Features

### 1. Dual-Mode Workspace (Switch Anytime in 1 Click)
- **Startpage Mode *(Default — Start.me Style)*:**
  - Unlimited **Pages / Workspaces** with configurable **2 / 3 / 4-column grids**
  - **4 Bookmark Display Modes** per collection: `List`, `Icons`, `Tiles`, and `Cloud`
  - Built-in local widgets: **Multi-Engine Search** (`!d`, `!g`, `!gh`, `!yt`, `!mdn`, `!w`), **Clock & Live Tab Counter**, **Tasks**, **Markdown Scratchpad**, **Pomodoro Focus Timer**, and **Latest Session Recovery Card**
  - Custom background wallpaper URL with adjustable opacity
- **Toby Mode *(3-Pane Tab Workspace)*:**
  - Left **Spaces & Sessions Rail**, Center **Collection Cards**, and Right **Live Open Tabs Sidebar**
  - **Drag & Drop** any live browser tab straight into any bookmark collection (with optional auto-close)
  - 1-click **Duplicate Open Tab Cleanup** and **Tab Group badges**

### 2. Bulletproof Session Manager
- **Flexible Capture:** Save the **Current Window**, **All Open Windows**, or **Selected Tabs** — with optional *"Close tabs after saving"* (keeps pinned tabs safe by default).
- **RAM-Safe Lazy Restore:** Reopen 40–100+ tabs without freezing your browser (uses native `discarded: true` on Firefox and smart `tabs.discard()` on Chromium).
- **Selective Restore & Conversion:** Expand any session to restore individual tabs, or convert any saved session into a permanent Bookmark Collection in 1 click.
- **Crash-Proof Auto-Save:** Scheduled `browser.alarms` snapshots + window-close recovery stored in **SHA-256 checksummed IndexedDB** with fingerprint deduplication.
- **Full Import & Export:**
  - Single & Multi-Session portable `.dockyard-session.json` export & re-import
  - Full Workspace Backup `.dockyard.json` (automatically strips sensitive sync tokens)
  - Markdown session export (`.md`) & universal **Netscape Bookmarks HTML** import/export
  - One-click migration importers for **Native Browser Bookmarks**, **Toby JSON**, and **Tab Session Manager JSON**

### 3. Instant Command Palette & Toolbar Popup
- Press **`Ctrl + K` / `Cmd + K`** anywhere inside Dockyard to fuzzy-search **Open Tabs**, **Other Devices' Open Tabs**, **Bookmarks**, and **Saved Sessions**.
- Fast **Toolbar Popup** lets you bookmark the current page, save the current window session, or restore/export recent sessions from any website.
- Global browser shortcuts: **`Alt + Shift + S`** (Quick Save Session) and **`Alt + Shift + D`** (Open Dockyard Dashboard).

---

## Themes & UI Styles

Dockyard ships with **5 Built-In Color Themes** (each with Dark & Light modes) and **4 Distinct UI Styles** — switchable live in Settings.

**Default Preset:** `T1 Midnight Harbor` · `S1 Glass Deck` · `Startpage Mode` · `Dark`

| Code | Theme | Dark Surface | Primary & Secondary Accent |
| :-: | :--- | :--- | :--- |
| **T1** | **Midnight Harbor** *(Default)* | `#070C17` / `#0E1629` | `#38BDF8` Sky · `#2DD4BF` Teal |
| **T2** | **Obsidian Emerald** | `#080C0B` / `#111916` | `#34D399` Emerald · `#A7F3D0` Mint |
| **T3** | **Slate & Beacon** | `#0C0E12` / `#161A22` | `#F59E0B` Amber · `#FB923C` Ember |
| **T4** | **Nordic Frost** | `#11151E` / `#1B2231` | `#7AA2F7` Frost · `#7DCFFF` Ice |
| **T5** | **Cosmic Dusk** | `#0A0914` / `#151228` | `#A78BFA` Violet · `#38BDF8` Cyan |

**4 Built-In UI Styles:**
- **`S1` Glass Deck *(Default)*** — Frosted translucent surfaces (`backdrop-blur`), ambient harbor glow, `14px` corners
- **`S2` Precision Grid** — Linear/Raycast-inspired matte surfaces, crisp `1px` borders, `10px` radii
- **`S3` Bento Soft** — Airy elevated cards, generous padding, `18px` rounded geometry
- **`S4` Compact Dev** — High-density `6px` power-user grid with monospace telemetry

---

## Cross-Device Sync

Dockyard is **100% local-first** with **Bring Your Own Storage (BYOS)** — zero Dockyard servers, zero monthly fees, and optional client-side **AES-GCM-256** (`PBKDF2-SHA256`) encryption before anything leaves your browser.

```mermaid
flowchart LR
    D1["Chrome / Brave / Brizo\n(Windows or Mac)"] <-->|"3-Way Tombstone Sync\n(Optional AES-GCM-256)"| V["Your Private Vault\nGitHub Gist · WebDAV · Google Drive AppData"]
    D2["Firefox MV3\n(Windows or Mac)"] <-->|"3-Way Tombstone Sync\n(Optional AES-GCM-256)"| V
    D1 -.->|"1-Click Encrypted DY1: Sync Key\n+ Scannable QR Code + 6-Digit PIN"| D2
```

- **3 Free Sync Backends:**
  1. **Private GitHub Gist** — PAT with `gist` scope (auto-creates a private Gist on first sync)
  2. **WebDAV** — Nextcloud, OwnCloud, Synology NAS, Koofr (free 10 GB), or any self-hosted WebDAV server
  3. **Google Drive (`appDataFolder`)** — Hidden per-app vault in your own Google Drive
- **1-Click `DY1:` Device Pairing & QR Code:** Encrypt your sync configuration with a 6-digit PIN to generate a compact `DY1:...` Sync Key + QR code and link another browser or computer in seconds.
- **Tombstone-Aware 3-Way Merge:** Uses per-item `deletedAt` tombstones and bookmark-level union merging so deletions propagate cleanly without losing edits made on another machine.
- **Cross-Browser Live Tabs:** View and open live tabs from your other synced devices right inside the **Toby Sidebar (`Devices`)** and **`Ctrl/Cmd + K`** search.

---

## Installation

### Chrome / Brave / Edge / Arc / Brizo (MV3)
1. Download `dockyard-0.2.0-chrome.zip` (or build locally with `pnpm build:chrome`) and unzip it.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select the extracted folder (`.output/chrome-mv3`).

### Firefox (MV3)
1. Download `dockyard-0.2.0-firefox.zip` (or build locally with `pnpm build:firefox`) and unzip it.
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on...** and select `manifest.json` inside `.output/firefox-mv3`.

---

## Development

### Tech Stack
- **Framework:** [WXT](https://wxt.dev) (Vite + unified Chrome MV3 & Firefox MV3 manifest pipeline)
- **Frontend:** React 19, TypeScript (strict), Tailwind CSS v4, Lucide Icons
- **Storage & Crypto:** Dexie.js (IndexedDB), Web Crypto API (`AES-GCM-256` + `PBKDF2-SHA256`), `qrcode`
- **Testing:** Vitest + `fake-indexeddb`

### Commands

```bash
# Install dependencies
pnpm install

# Start live HMR dev server (Chrome or Firefox)
pnpm dev
pnpm dev:firefox

# Typecheck & run unit tests
pnpm typecheck
pnpm test

# Build production bundles for both Chrome & Firefox MV3
pnpm build:all

# Package store-ready archives (.zip + Mozilla AMO reproducible sources zip)
pnpm zip:all
```

### Project Layout

```text
dockyard/
├── assets/brand/          # Official approved logo, backup concepts & SHA-256 MANIFEST.json
├── src/
│   ├── entrypoints/       # WXT MV3 entrypoints (background, newtab, dashboard, popup)
│   ├── components/        # StartpageView, TobyView, SessionsDrawer, CommandPalette, SettingsModal
│   ├── lib/
│   │   ├── db.ts          # Dexie IndexedDB v2 schema, seed data & SHA-256 checksums
│   │   ├── browser-api.ts # Cross-browser MV3 tabs, windows, tabGroups & lazy restore wrapper
│   │   ├── sessions.ts    # Validated session capture, auto-save & restore engine
│   │   ├── import-export.ts # Dockyard JSON, Toby JSON, TSM JSON, Netscape HTML & native bookmarks
│   │   ├── themes.ts      # 5 Color Themes (Dark/Light) & 4 UI Styles engine
│   │   └── sync/          # GitHub Gist, WebDAV, Google Drive AppData, 3-way merge, DY1 pairing & E2EE
│   ├── store/             # Reactive IndexedDB + live browser tab event hook
│   └── types/             # Unified TypeScript schema
└── wxt.config.ts          # Cross-browser Manifest V3 build config
```

---

## License

Released under the [MIT License](LICENSE). Built by [Ishara Lakshan (`ish4ra`)](https://github.com/ish4ra).
