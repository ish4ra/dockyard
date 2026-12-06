# Dockyard

**Dockyard** is a free, open-source, local-first **Startpage, Bookmark & Session Manager** browser extension built for **Chrome / Chromium** (Chrome, Brave, Edge, Arc, Brizo) and **Firefox** from a single Manifest V3 codebase.

## Highlights

- **Dual-Mode Architecture (1-Click Switch):**
  - **Startpage Mode (Default — Start.me style):** Multi-page workspaces, customizable 2/3/4-column bookmark grids (`List`, `Icons`, `Tiles`, `Cloud` display styles), multi-engine Quick Search (`!gh`, `!yt`, `!mdn`, `!d`, `!g`), Clock, Tasks, Markdown Notes, Pomodoro Focus Timer, and custom wallpapers.
  - **Toby Mode (Tab Manager):** 3-pane workspace with Spaces rail, drag-and-drop Collections, and a live **Open Tabs** right sidebar with native Tab Group badges and 1-click duplicate tab cleanup.
- **Bulletproof Session Manager:**
  - Save current window, all open windows, or selected tabs (with optional "Close tabs after saving" while keeping pinned tabs safe).
  - Preserves **Pinned Tabs** and native **Tab Groups** (Chrome 89+ and Firefox 139+).
  - **Lazy / Discarded Restore** to reopen 50+ tabs without freezing RAM.
  - **Auto-Save Snapshots** (scheduled + window-close recovery) stored in checksummed IndexedDB.
  - **Portable Session Export & Re-Import** (`.dockyard-session.json`, Markdown, full `.dockyard.json` backup) plus 1-click **Session → Collection** conversion.
- **5 Built-In Color Themes & 4 UI Styles:**
  - Themes (Dark + Light pairs): `T1 Midnight Harbor` (default), `T2 Obsidian Emerald`, `T3 Slate & Beacon`, `T4 Nordic Frost`, `T5 Cosmic Dusk`.
  - Styles: `S1 Glass Deck` (default), `S2 Precision Grid`, `S3 Bento Soft`, `S4 Compact Dev`.
- **Zero Lock-In Sync & Migration:**
  - Direct **Private GitHub Gist** and **WebDAV** (Nextcloud, OwnCloud, Synology, self-hosted) sync adapters with optional client-side **AES-GCM-256** encryption.
  - Importers for **Native Browser Bookmarks**, **Netscape HTML**, **Toby JSON**, and **Tab Session Manager JSON**.

## Development & Building

```bash
pnpm install

# Run unit tests
pnpm test

# Typecheck
pnpm typecheck

# Build Chrome MV3 & Firefox MV3
pnpm build:all

# Package store archives (.zip + Firefox AMO sources zip)
pnpm zip:all
```

### Loading Locally

- **Chrome / Brave / Edge / Brizo:** Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select `.output/chrome-mv3`.
- **Firefox:** Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on...**, and select `.output/firefox-mv3/manifest.json`.
