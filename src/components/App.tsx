import React, { useEffect, useState } from 'react';
import { useDockyardStore } from '@/store/useDockyardStore';
import { sanitizeWallpaperUrl } from '@/lib/browser-api';
import { restoreSessionById } from '@/lib/sessions';
import {
  checkForGitHubUpdate,
  detectInstallChannel,
  type UpdateCheckResult,
} from '@/lib/updater';
import { Header } from '@/components/Header';
import { StartpageView } from '@/components/StartpageView';
import { TobyView } from '@/components/TobyView';
import { SessionsDrawer } from '@/components/SessionsDrawer';
import { SaveSessionModal } from '@/components/SaveSessionModal';
import { CommandPalette } from '@/components/CommandPalette';
import { SettingsModal, type SettingsTab } from '@/components/SettingsModal';
import { ImportOpenTabsModal } from '@/components/ImportOpenTabsModal';
import { ImportBrowserBookmarksModal } from '@/components/ImportBrowserBookmarksModal';

export const App: React.FC = () => {
  const store = useDockyardStore();
  const [sessionsDrawerOpen, setSessionsDrawerOpen] = useState(false);
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [saveSelectedTabIds, setSaveSelectedTabIds] = useState<number[] | undefined>(undefined);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<SettingsTab>('appearance');
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);
  const [importTabsOpen, setImportTabsOpen] = useState(false);
  const [importTabsTargetColId, setImportTabsTargetColId] = useState<string | undefined>(undefined);
  const [importBrowserBmOpen, setImportBrowserBmOpen] = useState(false);

  // Passive 12h-cached GitHub Releases check ONLY for unpacked installs (store installs auto-update natively)
  useEffect(() => {
    if (detectInstallChannel() !== 'unpacked') return;
    let active = true;
    checkForGitHubUpdate()
      .then((res) => {
        if (active) setUpdateInfo(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Global keyboard shortcuts: Ctrl/Cmd+K (Command Palette) & Alt+Shift+S (Save Session)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if (e.altKey && e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        setSaveSelectedTabIds(undefined);
        setSaveModalOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  if (store.loading) {
    return (
      <div className="min-h-screen dy-app-bg flex items-center justify-center text-xs opacity-70">
        Loading Dockyard...
      </div>
    );
  }

  const activeWorkspace =
    store.workspaces.find((w) => w.id === store.activeWorkspaceId) ?? store.workspaces[0];
  const activeCollections = store.collections.filter(
    (c) => c.workspaceId === activeWorkspace?.id,
  );
  const activeWidgets = store.widgets.filter((w) => w.workspaceId === activeWorkspace?.id);
  const safeWallpaper = sanitizeWallpaperUrl(store.settings.wallpaperUrl);

  const handleRestoreSession = async (sessionId: string) => {
    const count = await restoreSessionById(sessionId, {
      target: 'new-windows',
      lazy: store.settings.defaultLazyRestore,
    });
    store.notify(
      `Restored ${count} tab(s)${store.settings.defaultLazyRestore ? ' in Lazy mode' : ''}`,
    );
  };

  const openImportTabsModal = (colId?: string) => {
    setImportTabsTargetColId(colId);
    setImportTabsOpen(true);
  };

  return (
    <div className="min-h-screen dy-app-bg relative overflow-x-hidden">
      {/* Optional User Wallpaper Layer */}
      {safeWallpaper && (
        <div
          className="fixed inset-0 pointer-events-none bg-cover bg-center z-0"
          style={{
            backgroundImage: `url("${safeWallpaper}")`,
            opacity: store.settings.wallpaperOpacity,
          }}
        />
      )}

      <div className="relative z-10 min-h-screen flex flex-col">
        <Header
          workspaces={store.workspaces}
          activeWorkspaceId={activeWorkspace?.id || ''}
          onSelectWorkspace={store.setActiveWorkspaceId}
          onAddWorkspace={store.addWorkspace}
          onRenameWorkspace={store.renameWorkspace}
          onDeleteWorkspace={store.deleteWorkspace}
          settings={store.settings}
          onSwitchMode={(layoutMode) => store.patchSettings({ layoutMode })}
          onToggleScheme={() =>
            store.patchSettings({
              colorScheme: store.settings.colorScheme === 'dark' ? 'light' : 'dark',
            })
          }
          totalOpenTabs={store.totalOpenTabs}
          sessionsCount={store.sessions.length}
          availableUpdateVersion={
            updateInfo?.hasUpdate && !updateInfo.isStoreManaged
              ? updateInfo.latestVersion
              : undefined
          }
          onOpenUpdates={() => {
            setSettingsInitialTab('updates');
            setSettingsOpen(true);
          }}
          onOpenSaveSession={() => {
            setSaveSelectedTabIds(undefined);
            setSaveModalOpen(true);
          }}
          onOpenSessionsDrawer={() => setSessionsDrawerOpen(true)}
          onOpenCommandPalette={() => setPaletteOpen(true)}
          onOpenSettings={() => {
            setSettingsInitialTab('appearance');
            setSettingsOpen(true);
          }}
        />

        {/* Toast Notification with Optional 1-Click Undo */}
        {store.toast && (
          <div className="fixed bottom-5 right-5 z-50 max-w-sm">
            <div
              className="px-4 py-2.5 rounded-xl border shadow-2xl text-xs flex items-center justify-between gap-3 backdrop-blur-xl"
              style={{
                background: 'var(--dy-card-solid)',
                borderColor: 'var(--dy-accent)',
                color: 'var(--dy-text)',
              }}
            >
              <span>{store.toast}</span>
              <div className="flex items-center gap-2 shrink-0">
                {store.toastAction && (
                  <button
                    type="button"
                    onClick={() => {
                      const fn = store.toastAction?.onAction;
                      store.clearToast();
                      void fn?.();
                    }}
                    className="px-2 py-0.5 rounded-md font-semibold cursor-pointer transition hover:opacity-90"
                    style={{
                      background: 'var(--dy-accent)',
                      color: 'var(--dy-accent-text)',
                    }}
                  >
                    {store.toastAction.label}
                  </button>
                )}
                <button
                  type="button"
                  onClick={store.clearToast}
                  className="opacity-65 hover:opacity-100 cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Dual-Mode Main Canvas */}
        <div className="flex-1">
          {store.settings.layoutMode === 'startpage' && activeWorkspace ? (
            <StartpageView
              workspace={activeWorkspace}
              workspaces={store.workspaces}
              collections={activeCollections}
              widgets={activeWidgets}
              latestSession={store.sessions[0]}
              totalOpenTabs={store.totalOpenTabs}
              settings={store.settings}
              onPatchSettings={store.patchSettings}
              onAddCollection={store.addCollection}
              onUpdateCollection={store.updateCollection}
              onDeleteCollection={store.deleteCollection}
              onDuplicateCollection={store.duplicateCollection}
              onMoveCollectionToWorkspace={store.moveCollectionToWorkspace}
              onOpenImportTabs={openImportTabsModal}
              onOpenImportBrowserBookmarks={() => setImportBrowserBmOpen(true)}
              onAddBookmark={store.addBookmarkToCollection}
              onUpdateBookmark={store.updateBookmark}
              onRemoveBookmark={store.removeBookmark}
              onMoveBookmark={store.moveBookmark}
              onReorderCollection={store.reorderCollections}
              onSortItems={store.sortCollectionItems}
              onAddWidget={store.addWidget}
              onUpdateWidget={store.updateWidget}
              onDeleteWidget={store.deleteWidget}
              onRestoreSession={handleRestoreSession}
              onUpdateColumns={store.updateWorkspaceColumns}
              onNotify={store.notify}
            />
          ) : (
            <TobyView
              workspaces={store.workspaces}
              activeWorkspaceId={activeWorkspace?.id || ''}
              onSelectWorkspace={store.setActiveWorkspaceId}
              collections={activeCollections}
              allCollections={store.collections}
              sessions={store.sessions}
              openWindows={store.openWindows}
              remoteDevices={store.remoteDevices}
              settings={store.settings}
              onAddCollection={store.addCollection}
              onUpdateCollection={store.updateCollection}
              onDeleteCollection={store.deleteCollection}
              onDuplicateCollection={store.duplicateCollection}
              onMoveCollectionToWorkspace={store.moveCollectionToWorkspace}
              onOpenImportTabs={openImportTabsModal}
              onAddBookmark={store.addBookmarkToCollection}
              onUpdateBookmark={store.updateBookmark}
              onRemoveBookmark={store.removeBookmark}
              onMoveBookmark={store.moveBookmark}
              onReorderCollection={store.reorderCollections}
              onSortItems={store.sortCollectionItems}
              onOpenSaveSession={(tabIds) => {
                setSaveSelectedTabIds(tabIds);
                setSaveModalOpen(true);
              }}
              onOpenSessionsDrawer={() => setSessionsDrawerOpen(true)}
              onRestoreSession={handleRestoreSession}
              onRefreshTabs={store.refreshOpenTabs}
              onReload={store.reloadAll}
              onNotify={store.notify}
            />
          )}
        </div>
      </div>

      {/* Overlays & Modals */}
      <SessionsDrawer
        open={sessionsDrawerOpen}
        onClose={() => setSessionsDrawerOpen(false)}
        sessions={store.sessions}
        workspaces={store.workspaces}
        activeWorkspaceId={activeWorkspace?.id || 'ws_home'}
        defaultLazy={store.settings.defaultLazyRestore}
        onReload={store.reloadAll}
        onDeleteSession={store.deleteSession}
        onRenameSession={store.renameSession}
        onNotify={store.notify}
      />

      <SaveSessionModal
        open={saveModalOpen}
        onClose={() => setSaveModalOpen(false)}
        selectedTabIds={saveSelectedTabIds}
        defaultExcludePinned={store.settings.excludePinnedOnClose}
        onSaved={async (msg) => {
          await store.reloadAll();
          await store.refreshOpenTabs();
          store.notify(msg);
        }}
      />

      <ImportOpenTabsModal
        open={importTabsOpen}
        onClose={() => setImportTabsOpen(false)}
        openWindows={store.openWindows}
        workspaces={store.workspaces}
        collections={store.collections}
        activeWorkspaceId={activeWorkspace?.id || 'ws_home'}
        initialCollectionId={importTabsTargetColId}
        defaultExcludePinned={store.settings.excludePinnedOnClose}
        onCreateCollection={store.addCollection}
        onAddBookmarksBatch={store.addBookmarksBatchToCollection}
        onRefreshTabs={store.refreshOpenTabs}
        onNotify={store.notify}
      />

      <ImportBrowserBookmarksModal
        open={importBrowserBmOpen}
        onClose={() => setImportBrowserBmOpen(false)}
        activeWorkspaceId={activeWorkspace?.id || 'ws_home'}
        activeWorkspaceName={activeWorkspace?.name || 'Home'}
        onImported={async (targetWsId, summaryMsg) => {
          await store.reloadAll();
          store.setActiveWorkspaceId(targetWsId);
          store.notify(summaryMsg);
        }}
        onNotify={store.notify}
      />

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        workspaces={store.workspaces}
        collections={store.collections}
        sessions={store.sessions}
        openWindows={store.openWindows}
        remoteDevices={store.remoteDevices}
        onRestoreSession={handleRestoreSession}
      />

      <SettingsModal
        open={settingsOpen}
        initialTab={settingsInitialTab}
        onClose={() => setSettingsOpen(false)}
        settings={store.settings}
        sessions={store.sessions}
        activeWorkspaceId={activeWorkspace?.id || 'ws_home'}
        updateInfo={updateInfo}
        onUpdateInfoChange={setUpdateInfo}
        onPatchSettings={store.patchSettings}
        onReload={store.reloadAll}
        onNotify={store.notify}
      />
    </div>
  );
};
