# Dockyard Store Publishing & Auto-Update Guide

Once Dockyard is published on the official extension stores, **every user receives 100% automatic silent background updates** with zero manual downloads, zero browser warnings, and full IndexedDB data preservation.

This repo includes `.github/workflows/publish-stores.yml` powered by WXT's built-in `wxt submit` so every future release can be pushed to **Chrome Web Store**, **Microsoft Edge Add-ons**, and **Firefox AMO** in a single manual workflow run.

---

## 1. One-Time Store Registrations

| Store | Developer Fee | Browsers Auto-Updated | Recommended First Step |
| :--- | :---: | :--- | :--- |
| **Firefox AMO** (`addons.mozilla.org`) | **Free ($0)** | Firefox Desktop & Android (Gecko 128+) | Submit `dockyard-*-firefox.zip` + `dockyard-*-sources.zip` |
| **Microsoft Edge Add-ons** (`partner.microsoft.com`) | **Free ($0)** | Microsoft Edge (macOS, Windows, Linux) | Submit `dockyard-*-chrome.zip` |
| **Chrome Web Store** (`chrome.google.com/webstore/devconsole`) | **$5 one-time** | Chrome, Brave, Arc, Brizo, Vivaldi, Opera | Upload `dockyard-*-chrome.zip` (can start as **Unlisted** for private beta auto-updates!) |

> **Tip — Chrome Web Store "Unlisted" Beta Trick:**
> Even before launching publicly, you can publish Dockyard on Chrome Web Store with visibility set to **Unlisted**. Only people with the direct link can install it, and Chrome/Brave/Arc will **still auto-update it silently in the background** whenever you push a new version. When you are ready to launch publicly, flip visibility from *Unlisted* to *Public* in 1 click.

All store listing copy, permissions justifications, privacy policy, and `1280×800` screenshots are already prepared under:
- `docs/store/STORE_LISTING.md`
- `docs/store/PRIVACY_POLICY.md`
- `docs/store/screenshots/01–05*.png`

---

## 2. Configure GitHub Repository Secrets (for 1-Click CI Publishing)

After the **first manual upload** creates your Extension / Product ID on each store, add the corresponding credentials in **GitHub → Repository Settings → Secrets and variables → Actions**:

### Chrome Web Store
- `CHROME_EXTENSION_ID` — 32-character Extension ID from the Chrome Web Store Developer Dashboard
- `CHROME_CLIENT_ID` — OAuth 2.0 Client ID from Google Cloud Console (Chrome Web Store API enabled)
- `CHROME_CLIENT_SECRET` — OAuth 2.0 Client Secret
- `CHROME_REFRESH_TOKEN` — OAuth 2.0 Refresh Token (can be generated interactively via `pnpm exec wxt submit init`)

### Microsoft Edge Add-ons (API v1.1)
- `EDGE_PRODUCT_ID` — Product ID from Partner Center → Extension Overview
- `EDGE_CLIENT_ID` — Client ID from Partner Center → Publish API
- `EDGE_API_KEY` — API Key from Partner Center → Publish API

### Firefox Add-ons (AMO)
- `FIREFOX_EXTENSION_ID` — `dockyard@ish4ra.dev` (matches `wxt.config.ts`)
- `FIREFOX_JWT_ISSUER` — JWT Issuer from `addons.mozilla.org/developers/addon/api/key/`
- `FIREFOX_JWT_SECRET` — JWT Secret from `addons.mozilla.org/developers/addon/api/key/`

*(Any store whose secrets are not yet configured is skipped gracefully by the workflow.)*

---

## 3. Release Workflow for Every Future Version

1. Bump version in `package.json` and `src/lib/version.ts`, update `CHANGELOG.md`, and merge to `main`.
2. Run **GitHub Actions → `Package Draft Release`** (`tag: v0.x.y`) → review notes and publish the GitHub Release.
3. Run **GitHub Actions → `Publish to Extension Stores`**:
   - Start with `dry_run: true` the first time to verify API credentials.
   - Run with `dry_run: false` and `target: all` (or a single store) to submit automatically!

---

## 4. Unpacked / GitHub Users (Before or Without Stores)

For users who install unpacked directly from GitHub:
- Dockyard automatically detects store-managed (`manifest.update_url`) vs. unpacked installs with **zero extra permissions**.
- Unpacked installs receive a subtle update pill in the header when a newer published GitHub Release is available and include **Settings → Updates** with 1-click copyable updater commands:
  - **macOS / Linux:** `scripts/update-dockyard.sh` (updates `~/Dockyard-Extension` in place + optional `--install-shortcut` to create a double-clickable `Update Dockyard.command` on Desktop).
  - **Windows:** `scripts/update-dockyard.ps1` (updates `%LOCALAPPDATA%\Dockyard-Extension` in place + optional `-CreateShortcut` for a Desktop shortcut).
