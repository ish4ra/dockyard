<div align="center">

<a href="#why-dockyard">
  <img src="assets/readme/hero-banner.svg" alt="Dockyard — Open-Source Startpage, Bookmark & Session Manager" width="100%" />
</a>

<br />

<img src="src/public/icon/icon-256.png" alt="Dockyard Official Logo" width="84" height="84" />

<h1>Dockyard</h1>

<p>
  <strong>The free, local-first Startpage, Bookmark &amp; Session Manager for Chrome and Firefox.</strong><br />
  <em>Start.me's visual dashboard · Toby's live tab workspace · Crash-proof session recovery — zero paywalls, zero tracking, 100% yours.</em>
</p>

<p>
  <a href="https://github.com/ish4ra/dockyard/actions/workflows/ci.yml">
    <img src="https://img.shields.io/github/actions/workflow/status/ish4ra/dockyard/ci.yml?branch=main&style=for-the-badge&label=CI&labelColor=070C17&color=2DD4BF" alt="CI Status" />
  </a>
  <a href="#installation">
    <img src="https://img.shields.io/badge/Chrome-MV3-38BDF8?style=for-the-badge&labelColor=070C17&logo=googlechrome&logoColor=38BDF8" alt="Chrome MV3" />
  </a>
  <a href="#installation">
    <img src="https://img.shields.io/badge/Firefox-MV3-2DD4BF?style=for-the-badge&labelColor=070C17&logo=firefoxbrowser&logoColor=2DD4BF" alt="Firefox MV3" />
  </a>
  <a href="#companion-web-viewer-pwa">
    <img src="https://img.shields.io/badge/Companion-Web_PWA-38BDF8?style=for-the-badge&labelColor=070C17&logo=pwa&logoColor=38BDF8" alt="Companion Web PWA" />
  </a>
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/License-MIT-2DD4BF?style=for-the-badge&labelColor=070C17" alt="MIT License" />
  </a>
</p>

<p>
  <a href="#dual-mode-workspace">Dual Mode</a> •
  <a href="#why-dockyard">Comparison</a> •
  <a href="#themes--ui-styles">Themes &amp; Palette</a> •
  <a href="#cross-device-sync">Cross-Device Sync</a> •
  <a href="#companion-web-viewer-pwa">Companion PWA</a> •
  <a href="#installation">Install</a> •
  <a href="#development">Development</a>
</p>

</div>

---

## Highlights at a Glance

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🧭 Dual-Mode Interface (1-Click Switch)</h3>
      <p>
        Start every tab in a visual multi-column <strong>Startpage Mode</strong> (Start.me style) with custom widgets — or flip to <strong>Toby Mode</strong> for a 3-pane workspace with live open tabs, drag-and-drop collections, and instant duplicate-tab cleanup.
      </p>
    </td>
    <td width="50%" valign="top">
      <h3>🛟 Crash-Proof Session Manager</h3>
      <p>
        Capture the current window, all windows, or selected tabs — with <strong>RAM-safe Lazy Discarded Restore</strong> (reopen 100+ tabs without freezing), native <strong>Tab Groups</strong> on Chrome &amp; Firefox, scheduled auto-saves, and SHA-256 checksummed IndexedDB storage.
      </p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🔐 Zero-Server Encrypted Sync (BYOS)</h3>
      <p>
        Bring your own free storage: <strong>Private GitHub Gist</strong>, <strong>WebDAV</strong> (Nextcloud / Koofr / NAS), or <strong>Google Drive AppData</strong>. Protected with client-side <strong>AES-GCM-256</strong>, tombstone-aware 3-way merging, and 1-click <code>DY1:</code> PIN + QR device pairing.
      </p>
    </td>
    <td width="50%" valign="top">
      <h3>📱 Companion Web Viewer (Installable PWA)</h3>
      <p>
        Browse your bookmarks, saved sessions, and desktop <strong>live open tabs</strong> from your phone or any browser — unlock read-only via your encrypted <code>DY1:</code> Sync Key + PIN, drop an offline <code>.dockyard.json</code> backup, or explore the built-in Live Demo.
      </p>
    </td>
  </tr>
</table>

---

## Dual-Mode Workspace

<div align="center">
  <img src="assets/readme/dual-mode-preview.svg" alt="Dockyard Startpage Mode vs Toby 3-Pane Mode" width="100%" />
</div>

<br />

- **Startpage Mode *(Default)*:** Unlimited workspaces/pages · 2 / 3 / 4-column grids · 4 bookmark layouts (`List`, `Icons`, `Tiles`, `Cloud`) · Multi-engine search bar with instant bangs (`!d`, `!g`, `!gh`, `!yt`, `!mdn`, `!w`) · Clock & live tab counter · Tasks · Markdown Scratchpad · Pomodoro timer · Custom wallpaper URL & opacity.
- **Toby Mode:** Left Spaces & Sessions rail · Center Collection drop-zones · Right collapsible Live Open Tabs & **Other Devices** sidebar · Tab Group badges · 1-click duplicate tab cleaner.
- **Instant Command Palette & Toolbar Popup:** Press **`Ctrl + K` / `Cmd + K`** anywhere inside Dockyard to fuzzy-search live tabs, other devices' tabs, bookmarks, and saved sessions — or use the toolbar popup from any website.

---

## Why Dockyard?

Most bookmark and tab managers force an unfair tradeoff: **Start.me** gates clean pages behind ads and paywalls, **Toby** locked longtime workspaces behind strict tab caps and paid plans, and standalone session savers skip visual dashboards altogether.

| Capability | **Dockyard** | Start.me (Free) | Toby (Free) | Tab Session Manager |
| :--- | :---: | :---: | :---: | :---: |
| **100% Free & Open Source (MIT)** | ✅ | ❌ Ads + Pro paywall | ❌ Strict tab cap / \$40+ yr | ✅ |
| **Dual Mode (Startpage ↔ Toby)** | ✅ 1-Click Switch | Startpage only | Tab manager only | Popup only |
| **Chrome & Firefox MV3 Parity** | ✅ Single Codebase | ✅ | ⚠️ Chrome-centric | ✅ |
| **Local-First IndexedDB (<50ms)** | ✅ Zero account needed | ❌ Cloud-only | ❌ Account required | ✅ |
| **Lazy / Discarded Session Restore** | ✅ Low-RAM Restore | ❌ | ❌ | ✅ |
| **Native Tab Groups (Chrome + Firefox)** | ✅ Chrome 89+ & FF 139+ | ❌ | ⚠️ Partial | ⚠️ Chrome-only |
| **Portable Export & Migration** | ✅ JSON · MD · HTML · Toby · TSM | ❌ | ⚠️ Limited | ✅ |
| **Zero-Server Sync + AES-GCM-256** | ✅ Gist · WebDAV · GDrive | Proprietary cloud | Proprietary cloud | Google Drive only |
| **Other Devices Live Tabs + Web PWA** | ✅ Chrome ↔ Firefox ↔ Mobile | ❌ | ❌ | ❌ |

---

## Themes & UI Styles

Dockyard ships with **5 Built-In Color Themes** (each paired with Dark & Light modes) and **4 Architectural UI Styles** — live-switchable with zero reload.

<div align="center">
  <img src="assets/readme/themes-showcase.svg" alt="Dockyard 5 Built-In Themes Showcase" width="100%" />
</div>

### Default Design System — `T1 Midnight Harbor` + `S1 Glass Deck`

<p>
  <img src="https://img.shields.io/badge/Canvas-%23070C17-070C17?style=flat-square&labelColor=0E1629" alt="Canvas #070C17" />
  <img src="https://img.shields.io/badge/Surface-%230B1222-0B1222?style=flat-square&labelColor=070C17" alt="Surface #0B1222" />
  <img src="https://img.shields.io/badge/Card-%230E1629-0E1629?style=flat-square&labelColor=070C17" alt="Card #0E1629" />
  <img src="https://img.shields.io/badge/Border-%231E2B45-1E2B45?style=flat-square&labelColor=070C17" alt="Border #1E2B45" />
  <img src="https://img.shields.io/badge/Primary_Sky-%2338BDF8-38BDF8?style=flat-square&labelColor=070C17" alt="Primary #38BDF8" />
  <img src="https://img.shields.io/badge/Secondary_Teal-%232DD4BF-2DD4BF?style=flat-square&labelColor=070C17" alt="Secondary #2DD4BF" />
</p>

| Code | Theme | Dark Canvas / Card / Border | Primary &amp; Secondary Accent |
| :-: | :--- | :--- | :--- |
| **T1** | **Midnight Harbor** *(Default)* | `#070C17` · `#0E1629` · `#1E2B45` | `#38BDF8` Sky · `#2DD4BF` Teal |
| **T2** | **Obsidian Emerald** | `#080C0B` · `#111916` · `#1E2D27` | `#34D399` Emerald · `#A7F3D0` Mint |
| **T3** | **Slate &amp; Beacon** | `#0C0E12` · `#161A22` · `#272D38` | `#F59E0B` Amber · `#FB923C` Ember |
| **T4** | **Nordic Frost** | `#11151E` · `#1B2231` · `#2B3549` | `#7AA2F7` Frost · `#7DCFFF` Ice |
| **T5** | **Cosmic Dusk** | `#0A0914` · `#151228` · `#282347` | `#A78BFA` Violet · `#38BDF8` Cyan |

**4 Built-In UI Styles:**
- **`S1` Glass Deck *(Default)*** — Frosted translucent surfaces (`backdrop-blur: 16px`), subtle harbor ambient glow, `14px` corners
- **`S2` Precision Grid** — Linear/Raycast-inspired matte surfaces, crisp `1px` borders, `10px` radii
- **`S3` Bento Soft** — Airy elevated cards with generous spacing and `18px` rounded geometry
- **`S4` Compact Dev** — High-density `6px` power-user layout with monospace telemetry

---

## Cross-Device Sync

<div align="center">
  <img src="assets/readme/sync-architecture.svg" alt="Dockyard Zero-Server Sync and Companion Architecture" width="100%" />
</div>

<br />

- **3 Free BYOS Vaults:**
  1. **Private GitHub Gist** — Personal Access Token (`gist` scope); auto-creates a private Gist on first sync
  2. **WebDAV** — Nextcloud, OwnCloud, Synology NAS, Koofr (10 GB free), or any self-hosted WebDAV server
  3. **Google Drive (`appDataFolder`)** — Hidden app-isolated vault in your own Google Drive
- **1-Click `DY1:` Pairing &amp; QR Code:** Encrypt your sync config with a 6-digit PIN (`AES-GCM-256` + `PBKDF2-SHA256`) to generate a compact `DY1:...` Sync Key + QR code and link Chrome ↔ Firefox ↔ Mobile in seconds.
- **Tombstone-Aware 3-Way Merge:** Per-item `deletedAt` tombstones and bookmark-level union merging prevent accidental overwrites when editing across multiple machines.

---

## Companion Web Viewer (PWA)

Dockyard includes a lightweight, zero-backend **Read-Only Companion Web Viewer** under [`companion/`](companion/) deployable directly to **GitHub Pages** (`https://ish4ra.github.io/dockyard/`):

- **Unlock with `DY1:` Sync Key + PIN** — Connects directly from your browser to your Private GitHub Gist, WebDAV, or Google Drive vault and decrypts AES-GCM-256 payloads locally via Web Crypto API.
- **Offline Backup Reader** — Drag &amp; drop any `.dockyard.json` or `.dockyard-session.json` file to search and open links with zero cloud accounts.
- **Live Demo Mode** — Explore Dockyard's Midnight Harbor UI, themes, sessions, and synced devices immediately without signing in.
- **Installable Mobile PWA** — Add to Home Screen on Android or iOS for instant read-only access to desktop bookmarks, saved sessions, and open tabs.

---

## Installation

<details open>
<summary><strong>Chrome / Brave / Edge / Arc / Brizo (Manifest V3)</strong></summary>

1. Download `dockyard-*-chrome.zip` from [GitHub Actions artifacts](https://github.com/ish4ra/dockyard/actions/workflows/ci.yml) (or build locally via `pnpm build:chrome`) and unzip it.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select the extracted folder (`.output/chrome-mv3`).

</details>

<details>
<summary><strong>Firefox (Manifest V3 · Gecko 128+)</strong></summary>

1. Download `dockyard-*-firefox.zip` from [GitHub Actions artifacts](https://github.com/ish4ra/dockyard/actions/workflows/ci.yml) (or build locally via `pnpm build:firefox`) and unzip it.
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on...** and choose `manifest.json` inside `.output/firefox-mv3`.

</details>

<details>
<summary><strong>Migrating from Start.me, Toby, Tab Session Manager, or Native Bookmarks</strong></summary>

Open **Settings → Import &amp; Export** inside Dockyard to import directly from:
- **Native Browser Bookmarks** (`chrome.bookmarks` / `browser.bookmarks`)
- **Toby JSON** exports
- **Tab Session Manager (TSM) JSON** exports
- **Netscape Bookmarks HTML** (Start.me / Chrome / Firefox exports)
- **Dockyard Portable Sessions** (`.dockyard-session.json`) &amp; **Full Backups** (`.dockyard.json`)

</details>

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| **`Ctrl + K` / `Cmd + K`** | Open global fuzzy Command Palette (Bookmarks, Live Tabs, Other Devices, Sessions) |
| **`Alt + Shift + S`** | Quick-save the current browser window as a Dockyard session |
| **`Alt + Shift + D`** | Open the full Dockyard Dashboard tab |
| **`!d` `!g` `!gh` `!yt` `!mdn` `!w`** | Instant search engine bangs inside the Startpage search bar |

---

## Development

### Tech Stack
- **Extension Pipeline:** [WXT](https://wxt.dev) (Vite + unified Chrome MV3 &amp; Firefox MV3 builds)
- **Frontend:** React 19, TypeScript (strict), Tailwind CSS v4, Lucide Icons
- **Storage &amp; Crypto:** Dexie.js (IndexedDB), Web Crypto API (`AES-GCM-256` + `PBKDF2-SHA256`), `qrcode`
- **Companion Web App:** Standalone Vite + React 19 PWA sharing Dockyard's exact theme &amp; crypto modules
- **Testing:** Vitest + `fake-indexeddb`

### Commands

```bash
# Install dependencies
pnpm install

# Live HMR dev server (Chrome MV3, Firefox MV3, or Companion Web Viewer)
pnpm dev
pnpm dev:firefox
pnpm dev:companion

# Typecheck & run unit tests
pnpm typecheck
pnpm test

# Build Chrome MV3, Firefox MV3, and Companion PWA
pnpm build:all
pnpm build:companion

# Package store-ready extension zips + Mozilla AMO reproducible source archive
pnpm zip:all
```

### Repository Layout

```text
dockyard/
├── assets/
│   ├── brand/             # Approved Bookmark-Mooring D logo, backups & SHA-256 MANIFEST.json
│   └── readme/            # Midnight Harbor SVG visual showcase & architecture graphics
├── companion/             # Zero-server Read-Only Companion Web Viewer (Installable PWA)
├── docs/store/            # Chrome Web Store & Mozilla AMO privacy policy & store listing kit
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

## Privacy &amp; Store Readiness

- Zero analytics, zero telemetry, zero external tracking beacons — read the full [Privacy Policy](docs/store/PRIVACY_POLICY.md).
- Store reviewer notes, permission justifications, and reproducible build instructions live in [Store Listing Kit](docs/store/STORE_LISTING.md).

---

<div align="center">
  <sub>
    Released under the <a href="LICENSE">MIT License</a> · Crafted by <a href="https://github.com/ish4ra">Ishara Lakshan (<code>ish4ra</code>)</a>
  </sub>
</div>
