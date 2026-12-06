import { defineConfig } from 'wxt';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-react'],
  vite: () => ({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    plugins: [tailwindcss() as any],
  }),
  manifest: ({ browser }) => {
    const basePermissions = ['tabs', 'storage', 'alarms', 'bookmarks', 'contextMenus'];
    if (browser === 'chrome' || browser === 'edge' || browser === 'firefox') {
      basePermissions.push('tabGroups');
    }

    return {
      name: 'Dockyard',
      short_name: 'Dockyard',
      description:
        'Open-source dual-mode Startpage, Bookmark & Session Manager for Chrome and Firefox. Local-first with GitHub Gist, WebDAV & Google Drive sync.',
      permissions: basePermissions,
      optional_permissions: ['identity'],
      optional_host_permissions: [
        'https://api.github.com/*',
        'https://www.googleapis.com/*',
        'https://*/*',
        'http://*/*',
      ],
      commands: {
        'quick-save-session': {
          suggested_key: {
            default: 'Alt+Shift+S',
          },
          description: 'Quick-save the current window as a Dockyard session',
        },
        'open-dashboard': {
          suggested_key: {
            default: 'Alt+Shift+D',
          },
          description: 'Open Dockyard dashboard tab',
        },
      },
      icons: {
        16: 'icon/icon-16.png',
        32: 'icon/icon-32.png',
        48: 'icon/icon-48.png',
        96: 'icon/icon-96.png',
        128: 'icon/icon-128.png',
      },
      ...(browser === 'firefox'
        ? {
            browser_specific_settings: {
              gecko: {
                id: 'dockyard@ish4ra.dev',
                strict_min_version: '128.0',
              },
            },
          }
        : {}),
    };
  },
});
