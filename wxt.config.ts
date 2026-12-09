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
    const isFirefox = browser === 'firefox';
    const basePermissions = ['tabs', 'storage', 'alarms', 'contextMenus'];
    if (browser === 'chrome' || browser === 'edge' || isFirefox) {
      basePermissions.push('tabGroups');
    }
    // Firefox does not permit "identity" in optional_permissions (AMO addons-linter);
    // it is a silent permission on Firefox and requested on-demand in Chrome/Edge.
    if (isFirefox) {
      basePermissions.push('identity');
    }

    const optionalPermissions = isFirefox ? ['bookmarks'] : ['identity', 'bookmarks'];

    return {
      name: 'Dockyard',
      short_name: 'Dockyard',
      description:
        'Open-source dual-mode Startpage, Bookmark & Session Manager for Chrome, Edge and Firefox. Local-first with GitHub Gist, WebDAV & Google Drive sync.',
      homepage_url: 'https://github.com/ish4ra/dockyard',
      permissions: basePermissions,
      optional_permissions: optionalPermissions,
      optional_host_permissions: [
        'https://api.github.com/*',
        'https://gist.githubusercontent.com/*',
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
      ...(isFirefox
        ? {
            browser_specific_settings: {
              gecko: {
                id: 'dockyard@ish4ra.dev',
                strict_min_version: '128.0',
                // Required by Mozilla AMO for all new Firefox extensions (zero data collection)
                data_collection_permissions: {
                  required: ['none'],
                },
              } as Record<string, unknown>,
            },
          }
        : {}),
    };
  },
});
