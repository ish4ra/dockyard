# Dockyard — Privacy Policy

**Effective Date:** December 8, 2026  
**Project:** Dockyard (`ish4ra/dockyard`) — Open-Source Startpage, Bookmark & Session Manager  
**License:** MIT License

---

## 1. Core Principle: Local-First & Zero Tracking

Dockyard is designed from the ground up to keep **100% of your browsing data under your own control**:

- **No Dockyard backend servers.** Dockyard does not operate any cloud server, account system, database, or relay service.
- **No analytics, telemetry, ads, or trackers.** Dockyard never sends usage statistics, crash logs, browsing history, or identifiers to the developer or any third party. On Firefox, Dockyard explicitly declares `data_collection_permissions: { required: ["none"] }` in its manifest.
- **Local storage by default.** All workspaces, bookmark collections, widgets, saved sessions, auto-save snapshots, and preferences are stored locally in your browser's IndexedDB (`Dexie.js`) and `chrome.storage` / `browser.storage`.

---

## 2. Optional Cross-Device Sync (Bring Your Own Storage)

Cross-device sync is **strictly opt-in** and disabled by default (`Local-Only` mode). If you choose to configure one of the supported sync providers, Dockyard communicates **directly from your browser** to the storage provider you explicitly select:

1. **Private GitHub Gist (`https://api.github.com` / `https://gist.githubusercontent.com`):** Uses your Personal Access Token (`gist` scope) to read/write a private Gist in your own GitHub account.
2. **WebDAV (`https://...`):** Uses your configured WebDAV endpoint and credentials (e.g., Nextcloud, OwnCloud, Synology NAS, Koofr) to read/write your sync file.
3. **Google Drive AppData (`https://www.googleapis.com`):** Uses the restricted `drive.appdata` OAuth scope to read/write a hidden app-only sync file in your own Google Drive without accessing your regular Drive files.

When **End-to-End Encryption (AES-GCM-256 + PBKDF2-SHA256)** is enabled in Settings, your sync payload is encrypted locally in your browser via the Web Crypto API before it is uploaded.

---

## 3. Extension Permissions Explained

Dockyard requests only the minimum permissions needed for its core features:

| Permission | Why It Is Needed |
| :--- | :--- |
| `tabs` | Read open tab titles/URLs/pinned states for the Toby Live Tabs sidebar and Session Manager capture/restore. |
| `tabGroups` | Preserve and restore native browser Tab Groups (names, colors, collapsed state) in Chrome, Edge, and Firefox 139+. |
| `storage` | Persist user preferences locally and hold the optional E2EE passphrase in volatile RAM-only `storage.session` until browser exit. |
| `alarms` | Trigger local scheduled auto-save session snapshots and optional background sync intervals. |
| `contextMenus` | Provide right-click actions to quickly save a page, link, or window session to Dockyard. |
| `bookmarks` *(optional)* | Requested dynamically at runtime **only** when you explicitly click **Import Native Browser Bookmarks** in Settings. |
| `identity` *(optional on Chrome/Edge; silent on Firefox)* | Used only if you click **Connect Google Drive (OAuth)** in Sync Settings to initiate Google `drive.appdata` OAuth. |
| Optional Host Permissions | Requested dynamically at runtime **only** for the sync provider domain you explicitly configure (GitHub API, Google APIs, or your chosen WebDAV server). |

---

## 4. Data Deletion & Portability

- **Export anytime:** Export your full workspace (`.dockyard.json`, with sync credentials automatically stripped), individual sessions (`.dockyard-session.json` / `.md`), or universal Netscape Bookmarks HTML.
- **Delete anytime:** Uninstalling the extension removes all local IndexedDB and extension storage. If you enabled a BYOS sync provider, you can delete the private Gist, WebDAV file, or Google Drive AppData file directly in your own account.

---

## 5. Contact & Source Transparency

Dockyard is 100% open source and auditable at:  
[https://github.com/ish4ra/dockyard](https://github.com/ish4ra/dockyard)

For privacy questions or security reports, open an issue on the GitHub repository.
