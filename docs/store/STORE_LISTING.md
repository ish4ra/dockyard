# Dockyard — Chrome Web Store & Mozilla AMO Submission Kit

Use this copy-ready reference when submitting **Dockyard** to the **Chrome Web Store** and **Mozilla Add-ons (AMO)**.

---

## 1. Store Metadata

- **Name:** `Dockyard — Startpage, Bookmark & Session Manager`
- **Short Name:** `Dockyard`
- **Category:** Productivity
- **Language:** English
- **License:** MIT
- **Homepage URL:** `https://github.com/ish4ra/dockyard`
- **Support URL:** `https://github.com/ish4ra/dockyard/issues`
- **Privacy Policy URL:** `https://github.com/ish4ra/dockyard/blob/main/docs/store/PRIVACY_POLICY.md`
- **Companion PWA URL:** `https://ish4ra.github.io/dockyard/`

### Short Summary (132 chars max — Chrome Web Store & AMO)
> Free, local-first Startpage, Bookmark & Session Manager with Dual Mode (Start.me + Toby), Lazy Restore & encrypted BYOS sync.

---

## 2. Store Description

Dockyard unifies a visual Startpage dashboard (Start.me style), a 3-pane live tab workspace (Toby style), and a crash-proof Session Manager into one fast, open-source Manifest V3 extension — with zero ads, zero paywalls, and zero tracking.

**Key Features:**
- **Dual-Mode Workspace (1-Click Toggle):** Switch between Startpage Mode (multi-column bookmark grid, widgets, search bangs) and Toby Mode (Spaces rail, drag-and-drop collections, live open tabs sidebar, 1-click duplicate tab cleaner).
- **Crash-Proof Session Manager:** Save the current window, all windows, or selected tabs; restore 100+ tabs without freezing using Lazy Discarded Restore; preserve native Tab Groups in Chrome & Firefox; scheduled auto-save snapshots in SHA-256 checksummed IndexedDB.
- **Instant Migration & Full Portability:** Import from Native Browser Bookmarks, Toby JSON, Tab Session Manager JSON, Netscape Bookmarks HTML, or Dockyard JSON/Markdown exports.
- **5 Built-In Themes (Dark + Light) & 4 UI Styles:** Default T1 Midnight Harbor + S1 Glass Deck, plus Obsidian Emerald, Slate & Beacon, Nordic Frost, and Cosmic Dusk.
- **Zero-Server Encrypted Cross-Device Sync (Optional):** Sync across Chrome, Brave, Edge, and Firefox using your own Private GitHub Gist, WebDAV server (Nextcloud/Koofr/NAS), or Google Drive AppData — protected by client-side AES-GCM-256 encryption and 1-click `DY1:` PIN + QR device pairing.

---

## 3. Single Purpose & Permission Justifications (For Reviewers)

### Single Purpose Statement
> Dockyard provides a local-first browser startpage, bookmark collection organizer, and window/tab session manager with optional user-owned encrypted sync.

### Permission Justifications
- **`tabs`**: Required to list open tabs in the Toby workspace sidebar, clean duplicate tabs, capture window/tab sessions, and restore saved sessions (including lazy discarded tabs).
- **`tabGroups`**: Required to save and restore native Chrome/Firefox Tab Groups (title, color, collapsed state) alongside sessions.
- **`storage`**: Required to store extension preferences and optional sync settings locally.
- **`alarms`**: Required to run user-configured periodic local auto-save session snapshots and optional background sync schedules.
- **`bookmarks`**: Required solely when the user explicitly clicks *Import Native Browser Bookmarks* in Settings.
- **`contextMenus`**: Required to offer quick right-click menu entries to save the active page or window session.
- **`identity` (optional)**: Requested only when the user initiates Google Drive AppData OAuth in Sync Settings.
- **Optional Host Permissions (`api.github.com`, `www.googleapis.com`, user WebDAV origin)**: Never granted at install time; requested dynamically via `permissions.request()` only for the specific sync endpoint the user configures.
- **Remote Code**: None. All JavaScript, CSS, and Web Crypto logic is bundled locally at build time.

---

## 4. Reproducible Build Instructions (Mozilla AMO Source Review)

Mozilla AMO requires reproducible build steps for bundled TypeScript/React extensions (`dockyard-*-sources.zip` is generated automatically by `pnpm zip:firefox`):

```bash
# Environment: Node.js 22.x + pnpm 12.x
pnpm install --frozen-lockfile
pnpm build:firefox
# Output directory: .output/firefox-mv3/
# Packaged XPI/ZIP: pnpm zip:firefox -> .output/dockyard-<version>-firefox.zip
```

Verification checks:
```bash
pnpm typecheck
pnpm test
```
