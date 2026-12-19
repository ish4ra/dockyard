#!/usr/bin/env bash
# Dockyard 1-Click Installer & Updater for macOS & Linux
# Keeps a permanent fixed folder (~/Dockyard-Extension) so Chrome / Brave / Edge / Arc
# preserve your Extension ID and NEVER lose your bookmarks, sessions, or settings.
#
# Usage:
#   curl -fsSL https://raw.githubusercontent.com/ish4ra/dockyard/main/scripts/update-dockyard.sh | bash
#   ./scripts/update-dockyard.sh --install-shortcut   # Creates double-clickable "Update Dockyard.command" on macOS Desktop
#   ./scripts/update-dockyard.sh --from-repo          # Build directly from latest main branch instead of GitHub Releases

set -euo pipefail

REPO_OWNER="ish4ra"
REPO_NAME="dockyard"
TARGET_DIR="${DOCKYARD_DIR:-$HOME/Dockyard-Extension}"
BACKUP_DIR="${DOCKYARD_BACKUP_DIR:-$HOME/Dockyard-Extension-Backups}"
CACHE_REPO_DIR="${DOCKYARD_CACHE_DIR:-$HOME/.cache/dockyard-src}"
MODE="auto" # auto | release | repo
INSTALL_SHORTCUT=0
DO_ROLLBACK=0
LIST_BACKUPS=0

for arg in "$@"; do
  case "$arg" in
    --from-repo) MODE="repo" ;;
    --from-release) MODE="release" ;;
    --install-shortcut) INSTALL_SHORTCUT=1 ;;
    --rollback) DO_ROLLBACK=1 ;;
    --list-backups) LIST_BACKUPS=1 ;;
    --dir=*) TARGET_DIR="${arg#*=}" ;;
    --backup-dir=*) BACKUP_DIR="${arg#*=}" ;;
    -h|--help)
      cat <<EOF
Dockyard Updater (macOS / Linux)

Options:
  --dir=/path/to/dir         Target unpacked extension folder (default: ~/Dockyard-Extension)
  --backup-dir=/path/to/dir  Folder to archive previous versions (default: ~/Dockyard-Extension-Backups)
  --from-release             Force downloading the latest published GitHub Release zip
  --from-repo                Force building directly from latest main branch (requires git + pnpm)
  --install-shortcut         (macOS) Create a double-clickable "Update Dockyard.command" on Desktop
  --list-backups             List archived previous Dockyard versions
  --rollback                 Restore the most recent archived Dockyard version in place
EOF
      exit 0
      ;;
  esac
done

log() { printf '\033[1;36m[Dockyard]\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m[Dockyard]\033[0m %s\n' "$*"; }
err() { printf '\033[1;31m[Dockyard]\033[0m %s\n' "$*" >&2; }

if [ "$LIST_BACKUPS" -eq 1 ]; then
  if [ ! -d "$BACKUP_DIR" ] || [ -z "$(ls -A "$BACKUP_DIR" 2>/dev/null)" ]; then
    log "No version backups found in $BACKUP_DIR yet."
    exit 0
  fi
  log "Archived Dockyard versions in $BACKUP_DIR:"
  ls -1t "$BACKUP_DIR" | sed 's/^/  - /'
  exit 0
fi

if [ "$DO_ROLLBACK" -eq 1 ]; then
  if [ ! -d "$BACKUP_DIR" ]; then
    err "No backup directory found at $BACKUP_DIR."
    exit 1
  fi
  LATEST_BACKUP="$(ls -1t "$BACKUP_DIR" | head -n1 || true)"
  if [ -z "$LATEST_BACKUP" ] || [ ! -f "$BACKUP_DIR/$LATEST_BACKUP/manifest.json" ]; then
    err "No valid backup with manifest.json found in $BACKUP_DIR."
    exit 1
  fi
  log "Rolling back $TARGET_DIR to backup: $LATEST_BACKUP..."
  mkdir -p "$TARGET_DIR"
  if command -v rsync >/dev/null 2>&1; then
    rsync -a --delete "$BACKUP_DIR/$LATEST_BACKUP/" "$TARGET_DIR/"
  else
    find "$TARGET_DIR" -mindepth 1 -maxdepth 1 -exec rm -rf {} +
    cp -R "$BACKUP_DIR/$LATEST_BACKUP/." "$TARGET_DIR/"
  fi
  log "Restored $LATEST_BACKUP! Open chrome://extensions and click Reload (↻) on Dockyard."
  exit 0
fi

TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/dockyard-update.XXXXXX")"
cleanup() { rm -rf "$TMP_DIR"; }
trap cleanup EXIT

STAGING_DIR="$TMP_DIR/staging"
mkdir -p "$STAGING_DIR"

download_latest_release() {
  local api_url="https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/releases/latest"
  local json_file="$TMP_DIR/release.json"

  log "Checking latest published GitHub Release..."
  local http_code
  http_code="$(curl -sSL -w '%{http_code}' -H "Accept: application/vnd.github+json" -o "$json_file" "$api_url" || true)"
  if [ "$http_code" != "200" ]; then
    return 1
  fi

  local zip_url=""
  local sums_url=""
  local tag_name=""

  if command -v python3 >/dev/null 2>&1; then
    read -r tag_name zip_url sums_url < <(python3 - "$json_file" <<'PY'
import json, sys
data = json.load(open(sys.argv[1], 'r', encoding='utf-8'))
tag = data.get('tag_name', '')
z = ''
s = ''
for a in data.get('assets', []):
    name = a.get('name', '')
    if name.endswith('-chrome.zip'):
        z = a.get('browser_download_url', '')
    elif name == 'SHA256SUMS.txt':
        s = a.get('browser_download_url', '')
print(tag, z, s)
PY
    )
  elif command -v jq >/dev/null 2>&1; then
    tag_name="$(jq -r '.tag_name // ""' "$json_file")"
    zip_url="$(jq -r '.assets[] | select(.name | endswith("-chrome.zip")) | .browser_download_url' "$json_file" | head -n1)"
    sums_url="$(jq -r '.assets[] | select(.name == "SHA256SUMS.txt") | .browser_download_url' "$json_file" | head -n1)"
  else
    err "Either python3 or jq is required to parse GitHub Releases."
    return 1
  fi

  if [ -z "$zip_url" ]; then
    return 1
  fi

  local zip_name
  zip_name="$(basename "$zip_url")"
  local zip_path="$TMP_DIR/$zip_name"

  log "Downloading Dockyard ${tag_name} (${zip_name})..."
  curl -fsSL "$zip_url" -o "$zip_path"

  if [ -n "$sums_url" ]; then
    local sums_path="$TMP_DIR/SHA256SUMS.txt"
    if curl -fsSL "$sums_url" -o "$sums_path"; then
      local expected
      expected="$(grep " ${zip_name}\$" "$sums_path" | awk '{print $1}' | head -n1 || true)"
      if [ -n "$expected" ]; then
        local actual=""
        if command -v shasum >/dev/null 2>&1; then
          actual="$(shasum -a 256 "$zip_path" | awk '{print $1}')"
        elif command -v sha256sum >/dev/null 2>&1; then
          actual="$(sha256sum "$zip_path" | awk '{print $1}')"
        fi
        if [ -n "$actual" ] && [ "$actual" != "$expected" ]; then
          err "SHA-256 verification failed! Expected $expected, got $actual"
          exit 1
        fi
        log "SHA-256 checksum verified."
      fi
    fi
  fi

  unzip -q "$zip_path" -d "$STAGING_DIR"
  return 0
}

build_from_repo() {
  if ! command -v git >/dev/null 2>&1 || ! command -v pnpm >/dev/null 2>&1; then
    err "No published release found yet, and git/pnpm are not available to build from source."
    err "Install Node.js + pnpm or download the Draft Release zip from: https://github.com/${REPO_OWNER}/${REPO_NAME}/releases"
    exit 1
  fi

  if [ -d "$CACHE_REPO_DIR/.git" ]; then
    log "Updating cached source repo at $CACHE_REPO_DIR..."
    git -C "$CACHE_REPO_DIR" fetch origin main --quiet
    git -C "$CACHE_REPO_DIR" checkout main --quiet
    git -C "$CACHE_REPO_DIR" pull --ff-only origin main --quiet
  else
    log "Cloning ${REPO_OWNER}/${REPO_NAME} into $CACHE_REPO_DIR..."
    mkdir -p "$(dirname "$CACHE_REPO_DIR")"
    git clone --depth 1 --branch main "https://github.com/${REPO_OWNER}/${REPO_NAME}.git" "$CACHE_REPO_DIR"
  fi

  log "Installing dependencies & building Chrome MV3 extension..."
  (cd "$CACHE_REPO_DIR" && pnpm install --frozen-lockfile --silent && pnpm build)
  cp -R "$CACHE_REPO_DIR/.output/chrome-mv3/." "$STAGING_DIR/"
}

if [ "$MODE" = "repo" ]; then
  build_from_repo
elif [ "$MODE" = "release" ]; then
  if ! download_latest_release; then
    err "Could not download a published GitHub Release."
    exit 1
  fi
else
  if ! download_latest_release; then
    warn "No published GitHub Release found yet — falling back to building latest main branch..."
    build_from_repo
  fi
fi

if [ ! -f "$STAGING_DIR/manifest.json" ]; then
  err "Staging directory is missing manifest.json — aborting without touching $TARGET_DIR."
  exit 1
fi

IS_FIRST_INSTALL=0
BACKUP_PATH=""
if [ ! -f "$TARGET_DIR/manifest.json" ]; then
  IS_FIRST_INSTALL=1
else
  PREV_VERSION="$(grep -o '"version"[[:space:]]*:[[:space:]]*"[^"]*"' "$TARGET_DIR/manifest.json" | head -n1 | sed -E 's/.*"([^"]+)"/\1/' || echo "unknown")"
  STAMP="$(date +%Y%m%d-%H%M%S)"
  BACKUP_PATH="$BACKUP_DIR/v${PREV_VERSION}_${STAMP}"
  mkdir -p "$BACKUP_PATH"
  cp -R "$TARGET_DIR/." "$BACKUP_PATH/"
  log "Archived previous version (v${PREV_VERSION}) to: $BACKUP_PATH"
fi

mkdir -p "$TARGET_DIR"
# Replace files cleanly inside the SAME directory so Chrome keeps the exact Extension ID & IndexedDB data
if command -v rsync >/dev/null 2>&1; then
  rsync -a --delete "$STAGING_DIR/" "$TARGET_DIR/"
else
  find "$TARGET_DIR" -mindepth 1 -maxdepth 1 -exec rm -rf {} +
  cp -R "$STAGING_DIR/." "$TARGET_DIR/"
fi

INSTALLED_VERSION="$(grep -o '"version"[[:space:]]*:[[:space:]]*"[^"]*"' "$TARGET_DIR/manifest.json" | head -n1 | sed -E 's/.*"([^"]+)"/\1/' || echo "unknown")"

if [ "$INSTALL_SHORTCUT" -eq 1 ] && [ "$(uname -s)" = "Darwin" ]; then
  SHORTCUT_PATH="$HOME/Desktop/Update Dockyard.command"
  cat > "$SHORTCUT_PATH" <<EOF
#!/usr/bin/env bash
curl -fsSL https://raw.githubusercontent.com/${REPO_OWNER}/${REPO_NAME}/main/scripts/update-dockyard.sh | bash
echo ""
read -n 1 -s -r -p "Press any key to close..."
EOF
  chmod +x "$SHORTCUT_PATH"
  log "Created double-clickable macOS shortcut: $SHORTCUT_PATH"
fi

echo ""
log "Dockyard v${INSTALLED_VERSION} is ready at: $TARGET_DIR"
if [ "$IS_FIRST_INSTALL" -eq 1 ]; then
  echo "  First-time setup:"
  echo "  1. Open chrome://extensions (or edge://extensions / brave://extensions)"
  echo "  2. Enable 'Developer mode' -> click 'Load unpacked'"
  echo "  3. Select: $TARGET_DIR"
  echo "  Future updates will keep all your bookmarks, sessions & settings automatically!"
else
  echo "  Updated in place (your bookmarks, sessions & settings are preserved)."
  echo "  Open chrome://extensions and click the Reload icon (↻) on Dockyard."
fi

# Notify nicely on macOS
if [ "$(uname -s)" = "Darwin" ] && command -v osascript >/dev/null 2>&1; then
  osascript -e "display notification \"Dockyard v${INSTALLED_VERSION} updated! Click Reload (↻) in chrome://extensions.\" with title \"Dockyard Updated\"" >/dev/null 2>&1 || true
fi
