import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  RotateCcw,
} from 'lucide-react';
import { exportFullBackupToJson, triggerFileDownload } from '@/lib/import-export';
import { APP_VERSION } from '@/lib/version';

export interface DockyardErrorBoundaryProps {
  children: React.ReactNode;
  scope?: 'newtab' | 'dashboard' | 'popup';
  compact?: boolean;
}

export interface DockyardErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  componentStack: string;
  backupStatus: 'idle' | 'exporting' | 'saved' | 'error';
  backupMessage: string;
  copied: boolean;
}

export function buildEmergencyBackupFilename(now = new Date()): string {
  const stamp = now.toISOString().slice(0, 19).replace(/[:T]/g, '-');
  return `dockyard-emergency-backup-${stamp}.json`;
}

export function formatBoundaryErrorReport(
  error: Error | null,
  componentStack: string,
  scope = 'app',
): string {
  const lines = [
    `Dockyard v${APP_VERSION} (${scope})`,
    `Error: ${error ? `${error.name || 'Error'}: ${error.message}` : 'Unknown rendering error'}`,
  ];
  if (error?.stack) {
    lines.push('', 'Stack trace:', error.stack);
  }
  if (componentStack.trim()) {
    lines.push('', 'Component stack:', componentStack.trim());
  }
  return lines.join('\n');
}

export class DockyardErrorBoundary extends React.Component<
  DockyardErrorBoundaryProps,
  DockyardErrorBoundaryState
> {
  constructor(props: DockyardErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      componentStack: '',
      backupStatus: 'idle',
      backupMessage: '',
      copied: false,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<DockyardErrorBoundaryState> {
    return {
      hasError: true,
      error,
    };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    this.setState({
      componentStack: errorInfo.componentStack ?? '',
    });
    console.error('[DockyardErrorBoundary] Uncaught UI error:', error, errorInfo);
  }

  private handleReload = (): void => {
    window.location.reload();
  };

  private handleEmergencyBackup = async (): Promise<void> => {
    if (this.state.backupStatus === 'exporting') return;
    this.setState({ backupStatus: 'exporting', backupMessage: '' });
    try {
      const json = await exportFullBackupToJson();
      const filename = buildEmergencyBackupFilename();
      triggerFileDownload(filename, json, 'application/json');
      this.setState({
        backupStatus: 'saved',
        backupMessage: `Saved ${filename} — all bookmarks, workspaces, and sessions are safe.`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to read IndexedDB storage.';
      this.setState({
        backupStatus: 'error',
        backupMessage: `Backup export failed: ${msg}`,
      });
    }
  };

  private handleCopyDetails = async (): Promise<void> => {
    const report = formatBoundaryErrorReport(
      this.state.error,
      this.state.componentStack,
      this.props.scope ?? 'app',
    );
    try {
      await navigator.clipboard?.writeText(report);
      this.setState({ copied: true });
      setTimeout(() => {
        this.setState({ copied: false });
      }, 2000);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const { compact = false, scope = 'app' } = this.props;
    const { error, componentStack, backupStatus, backupMessage, copied } = this.state;
    const errorReport = formatBoundaryErrorReport(error, componentStack, scope);

    return (
      <div
        role="alert"
        className={
          compact
            ? 'w-[410px] dy-app-bg p-4 text-xs'
            : 'min-h-screen dy-app-bg flex items-center justify-center p-6 text-sm'
        }
      >
        <div
          className={`dy-card w-full ${compact ? 'p-4 space-y-3' : 'max-w-lg p-6 space-y-4'}`}
          style={{
            background: 'var(--dy-card-solid)',
            borderColor: 'var(--dy-border)',
            color: 'var(--dy-text)',
          }}
        >
          <div className="flex items-start gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border"
              style={{
                background: 'color-mix(in srgb, #F59E0B 14%, var(--dy-surface))',
                borderColor: 'color-mix(in srgb, #F59E0B 40%, var(--dy-border))',
                color: '#F59E0B',
              }}
            >
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <h1 className={compact ? 'text-sm font-semibold' : 'text-base font-semibold'}>
                Dockyard ran into an unexpected display error
              </h1>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--dy-muted)' }}>
                Your local bookmarks, workspaces, and saved sessions are still intact in browser
                storage. You can reload Dockyard or download a full emergency JSON backup right now.
              </p>
            </div>
          </div>

          <div className={`flex ${compact ? 'flex-col' : 'flex-wrap'} gap-2.5`}>
            <button
              type="button"
              onClick={this.handleReload}
              className="dy-btn-primary px-3.5 py-2 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reload Dockyard
            </button>

            <button
              type="button"
              onClick={() => void this.handleEmergencyBackup()}
              disabled={backupStatus === 'exporting'}
              className="dy-btn-secondary px-3.5 py-2 text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              {backupStatus === 'exporting'
                ? 'Exporting Backup…'
                : 'Download Emergency Backup (.json)'}
            </button>
          </div>

          {backupMessage && (
            <div
              className="rounded-lg px-3 py-2 text-xs flex items-start gap-2 border"
              style={{
                background: 'var(--dy-surface)',
                borderColor:
                  backupStatus === 'saved'
                    ? 'color-mix(in srgb, #34D399 45%, var(--dy-border))'
                    : 'color-mix(in srgb, #F43F5E 45%, var(--dy-border))',
                color: backupStatus === 'saved' ? '#34D399' : '#FB7185',
              }}
            >
              {backupStatus === 'saved' ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              )}
              <span className="break-words">{backupMessage}</span>
            </div>
          )}

          <details
            className="rounded-lg border overflow-hidden"
            style={{
              background: 'var(--dy-surface)',
              borderColor: 'var(--dy-border)',
            }}
          >
            <summary
              className="px-3 py-2 text-xs font-medium flex items-center justify-between cursor-pointer select-none list-none"
              style={{ color: 'var(--dy-muted)' }}
            >
              <span>Technical error details (for bug reports)</span>
              <ChevronDown className="w-3.5 h-3.5 shrink-0" />
            </summary>
            <div
              className="px-3 pb-3 pt-2 border-t space-y-2"
              style={{ borderColor: 'var(--dy-border)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px]" style={{ color: 'var(--dy-muted)' }}>
                  Version v{APP_VERSION} · {scope}
                </span>
                <button
                  type="button"
                  onClick={() => void this.handleCopyDetails()}
                  className="dy-btn-secondary px-2 py-1 text-[11px] inline-flex items-center gap-1 cursor-pointer"
                >
                  {copied ? (
                    <>
                      <CheckCircle2 className="w-3 h-3" style={{ color: '#34D399' }} />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      Copy details
                    </>
                  )}
                </button>
              </div>
              <pre
                className="text-[11px] leading-relaxed font-mono whitespace-pre-wrap break-all max-h-48 overflow-y-auto p-2 rounded-md border"
                style={{
                  background: 'var(--dy-bg)',
                  borderColor: 'var(--dy-border)',
                  color: 'var(--dy-text)',
                }}
              >
                {errorReport}
              </pre>
            </div>
          </details>
        </div>
      </div>
    );
  }
}
