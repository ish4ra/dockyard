# Changelog

All notable changes to **Dockyard** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.3.2] - 2026-12-21

### Added
- **Crash-Proof `DockyardErrorBoundary` + Emergency Backup Recovery:** Wrapped the `newtab`, `dashboard`, and `popup` entrypoints in `src/components/ui/DockyardErrorBoundary.tsx` with 1-click **Reload Dockyard**, **Download Emergency Backup (.json)** directly from IndexedDB (`exportFullBackupToJson()`), and collapsible technical error details with copy support for bug reports.
- **IndexedDB Disk-Eviction Protection:** Added `requestPersistentStorage()` in `src/lib/db.ts` and invoked it safely on extension UI startup via `navigator.storage.persist()` (when not already persisted) to protect local bookmarks, workspaces, and saved sessions from automatic browser eviction under low-disk conditions.

### Changed
- **Store Reviewer Policy & Privacy Alignment (`docs/store/PRIVACY_POLICY.md` & `docs/store/STORE_LISTING.md`):** Explicitly documented domain-only DuckDuckGo favicon lookups (`https://icons.duckduckgo.com/ip3/<hostname>.ico` with offline local monogram fallback), zero automatic update checks on Chrome Web Store / Edge Add-ons / Firefox AMO builds, both `+ Browser Bookmarks` and **Settings → Import / Export** entrypoints for the optional `bookmarks` permission, and airtight per-origin opt-in WebDAV justifications for `https://*/*` and `http://*/*` in `optional_host_permissions`.

## [0.3.1] - 2026-12-19

### Added
- **1-Click Browser Bookmarks Importer (`+ Browser Bookmarks` on Board toolbar & Settings):** Import all native browser bookmark folders, nested subfolders (e.g., `Work / Design`), and links into a dedicated `"Browser Bookmarks"` page or the current page with automatic URL deduplication and re-sync support.
- **Automatic Local Version Backups & Rollback:** `scripts/update-dockyard.sh` (macOS/Linux) and `scripts/update-dockyard.ps1` (Windows) automatically archive the previously installed version before every in-place update and support `--list-backups` / `--rollback` (`-ListBackups` / `-Rollback`).
- **2-Layer Auto-Update & Store Publishing Pipeline:** Added zero-permission install channel detection (`src/lib/updater.ts`), **Settings → Updates** tab with 1-click macOS/Linux & Windows updater commands, `.github/workflows/publish-stores.yml` (`wxt submit` for Chrome Web Store, Edge Add-ons, and Firefox AMO), and `docs/store/PUBLISHING_GUIDE.md`.

### Changed
- **Clean Functional Icons Everywhere:** Replaced all decorative `Sparkles` icons across the popup, modals, bookmark cards, and sessions drawer with utilitarian icons (`BookmarkPlus`, `Cpu`, `RotateCcw`).

## [0.3.0] - 2026-12-08

### Added
- **Inline Editing Everywhere:** Edit bookmark title, URL, note, and tags inline across all 4 layouts (`List`, `Icons`, `Tiles`, `Cloud`); inline rename collections (double-click or menu) with 8 accent color swatches and collapse/expand; double-click workspace tabs in the header to rename.
- **Tombstone-Safe Drag-and-Drop (`src/lib/dnd.ts`):** Reorder bookmarks inside a collection, move bookmarks cleanly across collections with `deletedAt` tombstones (so cross-device 3-way sync never duplicates moved items), and drag-reorder collections inside a workspace.
- **1-Click Undo Toast:** Instant undo recovery after deleting bookmarks, collections, workspaces, or saved sessions.
- **RAM-Only Encrypted Background Auto-Sync (`storage.session`):** Keep the AES-GCM-256 sync vault unlocked in volatile browser RAM until exit so scheduled background alarms can run encrypted 3-way sync without ever persisting passphrases to disk; includes 1-click **Lock Vault Now**.
- **Store Submission Kit & Real 1280×800 Screenshots:** Added real Chrome-rendered 1280×800 store screenshots under `docs/store/screenshots/` ready for Firefox Add-ons (AMO), Microsoft Edge Add-ons, and Chrome Web Store.
- **Draft GitHub Release Workflow:** Added manual `workflow_dispatch` workflow (`.github/workflows/release.yml`) producing `chrome.zip`, `firefox.zip`, AMO `sources.zip`, and `SHA256SUMS.txt`.

### Changed
- **Extension-Only Architecture:** Removed experimental Companion web viewer and GitHub Pages workflow so Dockyard remains a strictly local-first, standalone MV3 browser extension.
- **Manifest V3 & Mozilla AMO Compliance:**
  - Added `browser_specific_settings.gecko.data_collection_permissions` (`required: ["none"]`) required for all new Mozilla AMO submissions.
  - Moved `bookmarks` to `optional_permissions` on Chrome, Edge, and Firefox so native browser bookmark access is requested only when the user clicks **Import Native Browser Bookmarks**.
  - Configured `identity` per-platform (`optional_permissions` on Chrome/Edge, silent `permissions` on Firefox to satisfy Mozilla `addons-linter`), and requested `identity` on-demand before Google Drive OAuth.
  - Added `https://gist.githubusercontent.com/*` to `optional_host_permissions` to support truncated (>1 MB) GitHub Gist raw downloads.
  - Unified `APP_VERSION` from `package.json` across Settings UI, full backups, session exports, and sync envelopes.

### Fixed
- **Drag-and-Drop Order Preserved on Sync:** Updated `mergeBookmarkItems` in `src/lib/sync/merge.ts` to preserve manual bookmark ordering from the newer collection instead of re-sorting by `createdAt`.
- **Non-Interactive Background Sync Permissions:** Prevented background startup/alarm sync from calling `permissions.request()` outside a user gesture.
- **URL Scheme Hardening:** Restricted `isRestorableUrl`, `normalizeUrl`, and wallpaper URLs to safe web schemes (`http:`, `https:`, and `data:image/` for wallpapers), preventing `javascript:`/`data:` XSS vectors and Firefox `tabs.create()` rejections on restricted browser URLs.
- **Resilient Session Restore:** Wrapped per-window and per-tab creation calls so a single un-openable URL cannot abort restoring a large session, and guarded pinned tabs from native tab grouping.
- **Auto-Save Deduplication & Retention:** Filtered out tombstoned auto-save sessions during deduplication and retention pruning, and attached device/browser origin metadata.
- **Context Menu Save Link:** Prevented **Save link to Dockyard** from inheriting the host page's title and favicon.
- **Modal & Widget Polish:** Reset `SaveSessionModal` name/scope/tags on every open; added `Escape` and backdrop dismissal to modals and drawer; closed collection options menus on outside click/`Escape`; converted Notes widget to controlled state so external sync updates reflect immediately; replaced deprecated `unescape()` in WebDAV Basic Auth with `TextEncoder`.

## [0.2.0] - 2026-12-06

### Added
- **Zero-Server Cross-Device Sync:** Bring-your-own-storage sync via Private GitHub Gist, WebDAV (Nextcloud, OwnCloud, Synology NAS, Koofr), and Google Drive AppData (`drive.appdata`), with optional client-side **AES-GCM-256 (`PBKDF2-SHA256`)** encryption.
- **1-Click `DY1:` Pairing & QR Code:** Encrypt sync configuration with a temporary PIN to link Chrome, Edge, Brave, and Firefox across devices.
- **Tombstone-Aware 3-Way Merge:** Last-write-wins metadata merge and tombstone-safe union merge for bookmarks, collections, widgets, and sessions.
- **Other Devices Live Open Tabs:** View and open live tabs from other synced browsers inside the Toby Mode Devices sidebar and `Ctrl/Cmd + K` Command Palette.
- **Official Brand Assets & Flagship README:** Integrated approved 3D Bookmark-Mooring `D` logo, 5 theme-matched icons (`assets/brand/theme-icons/`), SHA-256 `MANIFEST.json`, and GitHub Actions CI workflow.

## [0.1.0] - 2026-12-06

### Added
- Initial cross-browser **Manifest V3** extension built with WXT, React 19, TypeScript, Tailwind CSS v4, and Dexie.js IndexedDB.
- **Dual-Mode Workspace:** 1-click toggle between **Startpage Mode** (2/3/4 columns, 4 bookmark layouts, multi-engine search with `!bangs`, Clock, Tasks, Notes, Pomodoro) and **Toby Mode** (3-pane Spaces, Collections, Live Open Tabs with native Tab Groups and duplicate tab cleaner).
- **Crash-Proof Session Manager:** Save current window, all windows, or selected tabs (`Alt + Shift + S`), RAM-safe Lazy Discarded Restore, native Tab Groups reconstruction, scheduled SHA-256 checksummed auto-save snapshots, and 1-click convert session to Bookmark Collection.
- **5 Built-In Themes (Dark + Light) & 4 UI Styles:** Midnight Harbor (`T1` default), Obsidian Emerald (`T2`), Slate & Beacon (`T3`), Nordic Frost (`T4`), Cosmic Dusk (`T5`); Glass Deck (`S1` default), Precision Grid (`S2`), Bento Soft (`S3`), Compact Dev (`S4`).
- **Full Import & Export:** Native Browser Bookmarks, Toby JSON, Tab Session Manager JSON, Netscape Bookmarks HTML, Dockyard Session JSON, Markdown, and Full Workspace Backups.
