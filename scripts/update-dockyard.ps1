<#
.SYNOPSIS
  Dockyard 1-Click Installer & Updater for Windows (PowerShell 5.1+ / 7+)

.DESCRIPTION
  Installs or updates Dockyard in a fixed folder (%LOCALAPPDATA%\Dockyard-Extension)
  so Chrome / Edge / Brave preserve your Extension ID and NEVER lose your bookmarks,
  sessions, or settings.

.EXAMPLE
  irm https://raw.githubusercontent.com/ish4ra/dockyard/main/scripts/update-dockyard.ps1 | iex

.EXAMPLE
  & ([scriptblock]::Create((irm https://raw.githubusercontent.com/ish4ra/dockyard/main/scripts/update-dockyard.ps1))) -CreateShortcut
#>
param(
  [string]$TargetDir = (Join-Path $env:LOCALAPPDATA "Dockyard-Extension"),
  [string]$BackupDir = (Join-Path $env:LOCALAPPDATA "Dockyard-Extension-Backups"),
  [switch]$FromRepo,
  [switch]$CreateShortcut,
  [switch]$ListBackups,
  [switch]$Rollback
)

$ErrorActionPreference = "Stop"
$RepoOwner = "ish4ra"
$RepoName = "dockyard"
$CacheRepoDir = Join-Path $env:LOCALAPPDATA "Dockyard-Src"

function Write-Info([string]$Msg) {
  Write-Host "[Dockyard] $Msg" -ForegroundColor Cyan
}

if ($ListBackups) {
  if (-not (Test-Path $BackupDir)) {
    Write-Info "No version backups found in $BackupDir yet."
    exit 0
  }
  $Items = Get-ChildItem -Path $BackupDir -Directory | Sort-Object LastWriteTime -Descending
  if (-not $Items) {
    Write-Info "No version backups found in $BackupDir yet."
    exit 0
  }
  Write-Info "Archived Dockyard versions in $BackupDir:"
  foreach ($Item in $Items) { Write-Host "  - $($Item.Name)" }
  exit 0
}

if ($Rollback) {
  if (-not (Test-Path $BackupDir)) { throw "No backup directory found at $BackupDir." }
  $Latest = Get-ChildItem -Path $BackupDir -Directory | Sort-Object LastWriteTime -Descending | Select-Object -First 1
  if (-not $Latest -or -not (Test-Path (Join-Path $Latest.FullName "manifest.json"))) {
    throw "No valid backup with manifest.json found in $BackupDir."
  }
  Write-Info "Rolling back $TargetDir to backup: $($Latest.Name)..."
  New-Item -ItemType Directory -Path $TargetDir -Force | Out-Null
  Get-ChildItem -Path $TargetDir -Force | Remove-Item -Recurse -Force
  Copy-Item -Path (Join-Path $Latest.FullName "*") -Destination $TargetDir -Recurse -Force
  Write-Info "Restored $($Latest.Name)! Open chrome://extensions and click Reload on Dockyard."
  exit 0
}

$TempDir = Join-Path ([System.IO.Path]::GetTempPath()) ("dockyard-update-" + [System.Guid]::NewGuid().ToString("N"))
$StagingDir = Join-Path $TempDir "staging"
New-Item -ItemType Directory -Path $StagingDir -Force | Out-Null

function Install-FromRelease {
  $ApiUrl = "https://api.github.com/repos/$RepoOwner/$RepoName/releases/latest"
  Write-Info "Checking latest published GitHub Release..."
  try {
    $Release = Invoke-RestMethod -Uri $ApiUrl -Headers @{ "Accept" = "application/vnd.github+json"; "User-Agent" = "Dockyard-Updater" }
  } catch {
    return $false
  }

  $ZipAsset = $Release.assets | Where-Object { $_.name -like "*-chrome.zip" } | Select-Object -First 1
  if (-not $ZipAsset) { return $false }

  $ZipPath = Join-Path $TempDir $ZipAsset.name
  Write-Info "Downloading Dockyard $($Release.tag_name) ($($ZipAsset.name))..."
  Invoke-WebRequest -Uri $ZipAsset.browser_download_url -OutFile $ZipPath -UseBasicParsing

  $SumsAsset = $Release.assets | Where-Object { $_.name -eq "SHA256SUMS.txt" } | Select-Object -First 1
  if ($SumsAsset) {
    $SumsPath = Join-Path $TempDir "SHA256SUMS.txt"
    Invoke-WebRequest -Uri $SumsAsset.browser_download_url -OutFile $SumsPath -UseBasicParsing
    $MatchLine = Get-Content $SumsPath | Where-Object { $_ -match ([regex]::Escape($ZipAsset.name) + "$") } | Select-Object -First 1
    if ($MatchLine) {
      $Expected = ($MatchLine -split "\s+")[0].ToLowerInvariant()
      $Actual = (Get-FileHash -Path $ZipPath -Algorithm SHA256).Hash.ToLowerInvariant()
      if ($Actual -ne $Expected) {
        throw "SHA-256 verification failed! Expected $Expected, got $Actual"
      }
      Write-Info "SHA-256 checksum verified."
    }
  }

  Expand-Archive -Path $ZipPath -DestinationPath $StagingDir -Force
  return $true
}

function Install-FromRepo {
  if (-not (Get-Command git -ErrorAction SilentlyContinue) -or -not (Get-Command pnpm -ErrorAction SilentlyContinue)) {
    throw "No published GitHub Release found yet, and git/pnpm are not installed. Download the Draft Release zip from https://github.com/$RepoOwner/$RepoName/releases"
  }

  if (Test-Path (Join-Path $CacheRepoDir ".git")) {
    Write-Info "Updating cached source repo at $CacheRepoDir..."
    git -C $CacheRepoDir fetch origin main --quiet
    git -C $CacheRepoDir checkout main --quiet
    git -C $CacheRepoDir pull --ff-only origin main --quiet
  } else {
    Write-Info "Cloning $RepoOwner/$RepoName into $CacheRepoDir..."
    git clone --depth 1 --branch main "https://github.com/$RepoOwner/$RepoName.git" $CacheRepoDir
  }

  Write-Info "Building Chrome MV3 extension..."
  Push-Location $CacheRepoDir
  try {
    pnpm install --frozen-lockfile --silent
    pnpm build
  } finally {
    Pop-Location
  }

  Copy-Item -Path (Join-Path $CacheRepoDir ".output\chrome-mv3\*") -Destination $StagingDir -Recurse -Force
}

try {
  if ($FromRepo) {
    Install-FromRepo
  } else {
    $Ok = Install-FromRelease
    if (-not $Ok) {
      Write-Host "[Dockyard] No published release found yet - falling back to latest main branch..." -ForegroundColor Yellow
      Install-FromRepo
    }
  }

  $ManifestPath = Join-Path $StagingDir "manifest.json"
  if (-not (Test-Path $ManifestPath)) {
    throw "Staging folder is missing manifest.json - aborting."
  }

  $IsFirstInstall = -not (Test-Path (Join-Path $TargetDir "manifest.json"))
  if (-not $IsFirstInstall) {
    $PrevManifest = Get-Content (Join-Path $TargetDir "manifest.json") -Raw | ConvertFrom-Json
    $PrevVersion = if ($PrevManifest.version) { $PrevManifest.version } else { "unknown" }
    $Stamp = Get-Date -Format "yyyyMMdd-HHmmss"
    $BackupPath = Join-Path $BackupDir ("v" + $PrevVersion + "_" + $Stamp)
    New-Item -ItemType Directory -Path $BackupPath -Force | Out-Null
    Copy-Item -Path (Join-Path $TargetDir "*") -Destination $BackupPath -Recurse -Force
    Write-Info "Archived previous version (v$PrevVersion) to: $BackupPath"
  }

  New-Item -ItemType Directory -Path $TargetDir -Force | Out-Null

  # Cleanly replace contents in-place so Chrome/Edge keep the exact Extension ID & local IndexedDB data
  Get-ChildItem -Path $TargetDir -Force | Remove-Item -Recurse -Force
  Copy-Item -Path (Join-Path $StagingDir "*") -Destination $TargetDir -Recurse -Force

  $Manifest = Get-Content (Join-Path $TargetDir "manifest.json") -Raw | ConvertFrom-Json
  $Version = $Manifest.version

  if ($CreateShortcut) {
    $Desktop = [Environment]::GetFolderPath("Desktop")
    $ShortcutFile = Join-Path $Desktop "Update Dockyard.lnk"
    $WshShell = New-Object -ComObject WScript.Shell
    $Shortcut = $WshShell.CreateShortcut($ShortcutFile)
    $Shortcut.TargetPath = "powershell.exe"
    $Shortcut.Arguments = "-NoProfile -ExecutionPolicy Bypass -Command `"irm https://raw.githubusercontent.com/$RepoOwner/$RepoName/main/scripts/update-dockyard.ps1 | iex; Read-Host 'Press Enter to close'`""
    $Shortcut.Description = "Update Dockyard Browser Extension in place"
    $Shortcut.Save()
    Write-Info "Created Desktop shortcut: $ShortcutFile"
  }

  Write-Host ""
  Write-Info "Dockyard v$Version is ready at: $TargetDir"
  if ($IsFirstInstall) {
    Write-Host "  First-time setup:"
    Write-Host "  1. Open chrome://extensions (or edge://extensions / brave://extensions)"
    Write-Host "  2. Enable 'Developer mode' -> click 'Load unpacked'"
    Write-Host "  3. Select: $TargetDir"
    Write-Host "  Future updates will preserve all your bookmarks, sessions & settings!"
  } else {
    Write-Host "  Updated in place (your bookmarks, sessions & settings are preserved)."
    Write-Host "  Open chrome://extensions and click the Reload icon on Dockyard."
  }
} finally {
  if (Test-Path $TempDir) {
    Remove-Item -Path $TempDir -Recurse -Force -ErrorAction SilentlyContinue
  }
}
