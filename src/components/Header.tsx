import React, { useState } from 'react';
import {
  Anchor,
  Archive,
  ArrowUpCircle,
  Columns3,
  LayoutGrid,
  Plus,
  Search,
  Settings,
  Sun,
  Moon,
  Trash2,
} from 'lucide-react';
import type { DockyardSettings, LayoutMode, Workspace } from '@/types/schema';

interface HeaderProps {
  workspaces: Workspace[];
  activeWorkspaceId: string;
  onSelectWorkspace: (id: string) => void;
  onAddWorkspace: (name: string) => void;
  onRenameWorkspace?: (id: string, name: string) => void;
  onDeleteWorkspace: (id: string) => void;
  settings: DockyardSettings;
  onSwitchMode: (mode: LayoutMode) => void;
  onToggleScheme: () => void;
  totalOpenTabs: number;
  sessionsCount: number;
  availableUpdateVersion?: string;
  onOpenUpdates?: () => void;
  onOpenSaveSession: () => void;
  onOpenSessionsDrawer: () => void;
  onOpenCommandPalette: () => void;
  onOpenSettings: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  workspaces,
  activeWorkspaceId,
  onSelectWorkspace,
  onAddWorkspace,
  onRenameWorkspace,
  onDeleteWorkspace,
  settings,
  onSwitchMode,
  onToggleScheme,
  totalOpenTabs,
  sessionsCount,
  availableUpdateVersion,
  onOpenUpdates,
  onOpenSaveSession,
  onOpenSessionsDrawer,
  onOpenCommandPalette,
  onOpenSettings,
}) => {
  const [addingWs, setAddingWs] = useState(false);
  const [newWsName, setNewWsName] = useState('');
  const [renamingWsId, setRenamingWsId] = useState<string | null>(null);
  const [renameWsDraft, setRenameWsDraft] = useState('');

  const handleCreateWs = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWsName.trim()) return;
    onAddWorkspace(newWsName.trim());
    setNewWsName('');
    setAddingWs(false);
  };

  const commitWorkspaceRename = (wsId: string) => {
    if (onRenameWorkspace && renameWsDraft.trim()) {
      onRenameWorkspace(wsId, renameWsDraft.trim());
    }
    setRenamingWsId(null);
  };

  return (
    <header
      className="sticky top-0 z-30 border-b px-4 py-2.5 backdrop-blur-xl"
      style={{
        background: 'color-mix(in srgb, var(--dy-bg) 82%, transparent)',
        borderColor: 'var(--dy-border)',
      }}
    >
      <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-3">
        {/* Left: Brand + Workspace Tabs */}
        <div className="flex items-center gap-3 min-w-0 flex-wrap">
          <div className="flex items-center gap-2.5 shrink-0 select-none">
            <img
              src="/icon/icon-96.png"
              alt="Dockyard"
              className="w-8 h-8 rounded-lg shadow-sm object-contain"
            />
            <span className="font-bold text-sm tracking-tight">Dockyard</span>
          </div>

          <div className="h-4 w-px hidden sm:block" style={{ background: 'var(--dy-border)' }} />

          <nav className="flex items-center gap-1 overflow-x-auto max-w-full">
            {workspaces.map((ws) => {
              const active = ws.id === activeWorkspaceId;
              const isRenaming = renamingWsId === ws.id;
              return (
                <div key={ws.id} className="group flex items-center">
                  {isRenaming ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        commitWorkspaceRename(ws.id);
                      }}
                    >
                      <input
                        autoFocus
                        value={renameWsDraft}
                        onChange={(e) => setRenameWsDraft(e.target.value)}
                        onBlur={() => commitWorkspaceRename(ws.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') setRenamingWsId(null);
                        }}
                        className="dy-input text-xs px-2 py-1 w-28"
                      />
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSelectWorkspace(ws.id)}
                      onDoubleClick={() => {
                        if (!onRenameWorkspace) return;
                        setRenamingWsId(ws.id);
                        setRenameWsDraft(ws.name);
                      }}
                      title={active ? 'Double-click to rename workspace' : ws.name}
                      className="text-xs px-2.5 py-1.5 rounded-lg transition cursor-pointer whitespace-nowrap font-medium"
                      style={{
                        background: active ? 'var(--dy-surface)' : 'transparent',
                        color: active ? 'var(--dy-accent)' : 'var(--dy-muted)',
                        border: active ? '1px solid var(--dy-border)' : '1px solid transparent',
                      }}
                    >
                      {ws.name}
                    </button>
                  )}
                  {active && !isRenaming && workspaces.length > 1 && (
                    <button
                      type="button"
                      title="Delete workspace"
                      onClick={() => onDeleteWorkspace(ws.id)}
                      className="opacity-0 group-hover:opacity-75 hover:!opacity-100 p-1 cursor-pointer transition"
                      style={{ color: 'var(--dy-muted)' }}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })}

            {addingWs ? (
              <form onSubmit={handleCreateWs} className="flex items-center gap-1 ml-1">
                <input
                  autoFocus
                  value={newWsName}
                  onChange={(e) => setNewWsName(e.target.value)}
                  onBlur={() => {
                    if (!newWsName.trim()) setAddingWs(false);
                  }}
                  placeholder="Page name..."
                  className="dy-input text-xs px-2 py-1 w-28"
                />
                <button type="submit" className="dy-btn-primary text-xs px-2 py-1 cursor-pointer">
                  Add
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setAddingWs(true)}
                title="New Workspace / Page"
                className="p-1.5 rounded-lg transition cursor-pointer hover:opacity-100 opacity-75"
                style={{ color: 'var(--dy-muted)' }}
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            )}
          </nav>
        </div>

        {/* Right: Mode Toggle + Session Actions + Palette + Settings */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Dual Mode Switcher */}
          <div
            className="flex items-center p-0.5 rounded-lg border text-xs"
            style={{ background: 'var(--dy-surface)', borderColor: 'var(--dy-border)' }}
          >
            <button
              type="button"
              onClick={() => onSwitchMode('startpage')}
              title="Board — Multi-column bookmark grid & widgets"
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-md transition cursor-pointer font-medium"
              style={{
                background: settings.layoutMode === 'startpage' ? 'var(--dy-accent)' : 'transparent',
                color: settings.layoutMode === 'startpage' ? 'var(--dy-accent-text)' : 'var(--dy-muted)',
              }}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Board</span>
            </button>
            <button
              type="button"
              onClick={() => onSwitchMode('toby')}
              title="Dock — 3-pane spaces, collections & live open tabs"
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-md transition cursor-pointer font-medium"
              style={{
                background: settings.layoutMode === 'toby' ? 'var(--dy-accent)' : 'transparent',
                color: settings.layoutMode === 'toby' ? 'var(--dy-accent-text)' : 'var(--dy-muted)',
              }}
            >
              <Columns3 className="w-3.5 h-3.5" />
              <span>Dock</span>
            </button>
          </div>

          {/* Command Palette Trigger */}
          <button
            type="button"
            onClick={onOpenCommandPalette}
            className="dy-btn-secondary text-xs px-2.5 py-1.5 flex items-center gap-1.5 cursor-pointer"
            title="Search Bookmarks, Sessions & Open Tabs (Ctrl/Cmd + K)"
          >
            <Search className="w-3.5 h-3.5" style={{ color: 'var(--dy-muted)' }} />
            <span className="hidden md:inline" style={{ color: 'var(--dy-muted)' }}>
              Search
            </span>
            <kbd
              className="text-[10px] font-mono px-1.5 py-0.5 rounded"
              style={{ background: 'var(--dy-bg)', color: 'var(--dy-muted)' }}
            >
              ⌘K
            </kbd>
          </button>

          {/* Save Session Primary CTA */}
          <button
            type="button"
            onClick={onOpenSaveSession}
            className="dy-btn-primary text-xs px-3 py-1.5 flex items-center gap-1.5 cursor-pointer"
          >
            <Anchor className="w-3.5 h-3.5" />
            <span>Save Session</span>
            {totalOpenTabs > 0 && (
              <span className="font-mono text-[11px] opacity-85">({totalOpenTabs})</span>
            )}
          </button>

          {/* Sessions Vault Button */}
          <button
            type="button"
            onClick={onOpenSessionsDrawer}
            className="dy-btn-secondary text-xs px-2.5 py-1.5 flex items-center gap-1.5 cursor-pointer"
          >
            <Archive className="w-3.5 h-3.5" style={{ color: 'var(--dy-accent-2)' }} />
            <span className="hidden sm:inline">Sessions</span>
            <span
              className="font-mono text-[11px] px-1.5 rounded"
              style={{ background: 'var(--dy-bg)', color: 'var(--dy-muted)' }}
            >
              {sessionsCount}
            </span>
          </button>

          {/* Dark / Light Toggle */}
          <button
            type="button"
            onClick={onToggleScheme}
            title="Toggle Dark / Light Mode"
            className="dy-btn-secondary p-1.5 cursor-pointer"
          >
            {settings.colorScheme === 'dark' ? (
              <Sun className="w-4 h-4" style={{ color: 'var(--dy-muted)' }} />
            ) : (
              <Moon className="w-4 h-4" style={{ color: 'var(--dy-muted)' }} />
            )}
          </button>

          {/* Optional Unpacked Update Pill (hidden on store-managed installs) */}
          {availableUpdateVersion && onOpenUpdates && (
            <button
              type="button"
              onClick={onOpenUpdates}
              title={`Dockyard v${availableUpdateVersion} is available — click for 1-click update`}
              className="text-xs px-2.5 py-1.5 rounded-lg border flex items-center gap-1.5 cursor-pointer font-medium transition hover:opacity-90"
              style={{
                background: 'color-mix(in srgb, var(--dy-accent-2) 16%, var(--dy-surface))',
                borderColor: 'var(--dy-accent-2)',
                color: 'var(--dy-accent-2)',
              }}
            >
              <ArrowUpCircle className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">v{availableUpdateVersion}</span>
            </button>
          )}

          {/* Settings */}
          <button
            type="button"
            onClick={onOpenSettings}
            title="Themes, Styles, Sync, Import/Export & Updates"
            className="dy-btn-secondary p-1.5 cursor-pointer"
          >
            <Settings className="w-4 h-4" style={{ color: 'var(--dy-muted)' }} />
          </button>
        </div>
      </div>
    </header>
  );
};
