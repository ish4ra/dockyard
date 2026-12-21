# Dockyard — Privacy Policy

**Effective Date:** December 8, 2026  
**Last Updated:** December 21, 2026  
**Project:** Dockyard (`ish4ra/dockyard`) — Open-Source Startpage, Bookmark & Session Manager  
**License:** MIT License

---

## 1. Core Principle: Local-First & Zero Tracking

Dockyard is designed from the ground up to keep **100% of your browsing data under your own control**:

- **No Dockyard backend servers.** Dockyard does not operate any cloud server, account system, database, or relay service.
- **No analytics, telemetry, ads, or trackers.** Dockyard never sends usage statistics, crash logs, browsing history, or identifiers to the developer or any third party. On Firefox, Dockyard explicitly declares `data_collection_permissions: { required: ["none"] }` in its manifest.
- **Local storage by default.** All workspaces, bookmark collections, widgets, saved sessions, auto-save snapshots, and preferences are stored locally in your browser's IndexedDB (`Dexie.js`) and `chrome.storage` / `browser.storage`. On UI startup, Dockyard requests browser persistent storage (`navigator.storage.persist()`) so local bookmarks and sessions are protected from automatic browser eviction under low-disk conditions.

---

## 2. External Network Requests (Full Transparency)

Beyond user-initiated browsing when you click your own bookmarks, Dockyard makes only the following strictly scoped network requests:

### 2.1 Domain-Only Favicon Lookups
When a saved bookmark does not have a cached favicon, Dockyard loads the site icon via DuckDuckGo's public icon endpoint:

- **Endpoint:** `https://icons.duckduckgo.com/ip3/<hostname>.ico` (`src/lib/browser-api.ts`)
- **Data sent:** Bare **hostname only** (for example, `github.com`) — **no full URLs, no path/query parameters, no cookies, and no user tracking**.
- **Offline fallback:** When offline or if an icon fails to load, Dockyard renders a local monogram badge (`src/components/ui/FaviconImg.tsx`) without additional requests.

### 2.2 Optional GitHub Release Update Checks
- **Store-installed builds (`Chrome Web Store`, `Microsoft Edge Add-ons`, `Firefox AMO`):** Rely on native browser store auto-updates and make **zero** automatic update requests.
- **Unpacked GitHub installs or manual checks:** Only unpacked GitHub builds (checked at most once every 12 hours and cached in `storage.local`) or an explicit user click on **Settings → Updates → Check for Updates** query the public GitHub Releases API (`https://api.github.com/repos/ish4ra/dockyard/releases/latest`) to compare version numbers. No personal data or identifiers are sent (`src/lib/updater.ts`).

### 2.3 Optional Cross-Device Sync (Bring Your Own Storage)

Cross-device sync is **strictly opt-in** and disabled by default (`Local-Only` mode). If you choose to configure one of the supported sync providers, Dockyard communicates **directly from your browser** to the storage provider you explicitly select:

1. **Private GitHub Gist (`https://api.github.com` / `https://gist.githubusercontent.com`):** Uses your Personal Access Token (`gist` scope) to read/write a private Gist in your own GitHub account.
2. **WebDAV (`https://...` / `http://...`):** Uses your configured self-hosted WebDAV endpoint and credentials (e.g., Nextcloud, OwnCloud, Synology NAS, Koofr) to read/write your sync file.
3. **Google Drive AppData (`https://www.googleapis.com`):** Uses the restricted `drive.appdata` OAuth scope to read/write a hidden app-only sync file in your own Google Drive without accessing your regular Drive files.

When **End-to-End Encryption (AES-GCM-256 + PBKDF2-SHA256)** is enabled in Settings, your sync payload is encrypted locally in your browser via the Web Crypto API before it is uploaded.

---

## 3. Extension Permissions Explained

Dockyard requests only the minimum permissions needed for its core features:

| Permission | Why It Is Needed |
| :--- | :--- |
| `tabs` | Read open tab titles/URLs/pinned states for the Dock (Toby) Live Tabs sidebar, Open Tabs importer, and Session Manager capture/restore. |
| `tabGroups` | Preserve and restore native browser Tab Groups (names, colors, collapsed state) in Chrome, Edge, and Firefox 139+. |
| `storage` | Persist user preferences locally, cache optional unpacked update checks, and hold the optional E2EE passphrase in volatile RAM-only `storage.session` until browser exit. |
| `alarms` | Trigger local scheduled auto-save session snapshots and optional background sync intervals. |
| `contextMenus` | Provide right-click actions to quickly save a page, link, or window session to Dockyard. |
| `bookmarks` *(optional)* | Never granted at install time. Requested dynamically at runtime **only** when you explicitly click **`+ Browser Bookmarks`** on the Board toolbar or **Import Native Browser Bookmarks** in **Settings → Import / Export**. |
| `identity` *(optional on Chrome/Edge; silent on Firefox)* | Used only if you click **Connect Google Drive (OAuth)** in Sync Settings to initiate Google `drive.appdata` OAuth. |
| Optional Host Permissions (`api.github.com`, `gist.githubusercontent.com`, `www.googleapis.com`, `https://*/*`, `http://*/*`) | Never granted at install time. Requested dynamically via `permissions.request()` **only** for the exact sync provider origin you explicitly configure — including `https://*/*` and `http://*/*` solely so you can authorize the single origin of a custom self-hosted WebDAV server (e.g., Nextcloud, OwnCloud, Synology NAS, or Koofr). |

---

## 4. Data Deletion & Portability

- **Export anytime:** Export your full workspace (`.dockyard.json`, with sync credentials automatically stripped), individual sessions (`.dockyard-session.json` / `.md`), or universal Netscape Bookmarks HTML.
- **Delete anytime:** Uninstalling the extension removes all local IndexedDB and extension storage. If you enabled a BYOS sync provider, you can delete the private Gist, WebDAV file, or Google Drive AppData file directly in your own account.

---

## 5. Contact & Source Transparency

Dockyard is 100% open source and auditable at:  
[https://github.com/ish4ra/dockyard](https://github.com/ish4ra/dockyard)

For privacy questions or security reports, open an issue on the GitHub repository.
