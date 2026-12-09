import { ensureSeedData, getSettings, db, createId } from '@/lib/db';
import {
  getBrowserApi,
  getHostname,
  isRestorableUrl,
  openDockyardDashboardTab,
} from '@/lib/browser-api';
import { captureAndSaveSession, runAutoSaveSnapshot } from '@/lib/sessions';
import { captureCurrentDeviceHeartbeat, syncNowBiDirectional } from '@/lib/sync/manager';
import { getSessionPassphrase } from '@/lib/sync/session-key';

const AUTOSAVE_ALARM = 'dockyard-autosave';
const AUTOSYNC_ALARM = 'dockyard-autosync';

async function scheduleAlarms() {
  const api = getBrowserApi();
  if (!api?.alarms) return;
  const settings = await getSettings();

  await api.alarms.clear(AUTOSAVE_ALARM);
  if (settings.autoSaveEnabled) {
    const periodInMinutes = Math.max(5, settings.autoSaveIntervalMinutes || 15);
    api.alarms.create(AUTOSAVE_ALARM, {
      delayInMinutes: periodInMinutes,
      periodInMinutes,
    });
  }

  await api.alarms.clear(AUTOSYNC_ALARM);
  const sessionPass = await getSessionPassphrase();
  const canAutoSync =
    settings.sync.activeProvider !== 'none' &&
    settings.sync.autoSyncOnSave &&
    (!settings.sync.encryptPayload || Boolean(sessionPass));

  if (canAutoSync) {
    const syncPeriod = Math.max(5, settings.sync.autoSyncIntervalMinutes || 10);
    api.alarms.create(AUTOSYNC_ALARM, {
      delayInMinutes: syncPeriod,
      periodInMinutes: syncPeriod,
    });
  }
}

async function registerContextMenus() {
  const api = getBrowserApi();
  if (!api?.contextMenus) return;
  try {
    await api.contextMenus.removeAll();
    api.contextMenus.create({
      id: 'dockyard-save-page',
      title: 'Save page to Dockyard',
      contexts: ['page'],
    });
    api.contextMenus.create({
      id: 'dockyard-save-link',
      title: 'Save link to Dockyard',
      contexts: ['link'],
    });
    api.contextMenus.create({
      id: 'dockyard-save-session',
      title: 'Save current window as Dockyard Session',
      contexts: ['page', 'action'],
    });
  } catch {
    // Ignore duplicate registration errors on reload
  }
}

export default defineBackground(() => {
  const api = getBrowserApi();

  api?.runtime?.onInstalled?.addListener(async () => {
    await ensureSeedData();
    await scheduleAlarms();
    await registerContextMenus();
    await captureCurrentDeviceHeartbeat().catch(() => {});
  });

  api?.runtime?.onStartup?.addListener(async () => {
    await scheduleAlarms();
    await captureCurrentDeviceHeartbeat().catch(() => {});
    const settings = await getSettings();
    const sessionPass = await getSessionPassphrase();
    if (
      settings.sync.activeProvider !== 'none' &&
      settings.sync.autoSyncOnSave &&
      (!settings.sync.encryptPayload || Boolean(sessionPass))
    ) {
      await syncNowBiDirectional(sessionPass, db, { interactive: false }).catch(() => {});
    }
  });

  api?.alarms?.onAlarm?.addListener(async (alarm) => {
    if (alarm.name === AUTOSAVE_ALARM) {
      await runAutoSaveSnapshot('auto-interval').catch(() => {});
      await captureCurrentDeviceHeartbeat().catch(() => {});
    } else if (alarm.name === AUTOSYNC_ALARM) {
      const settings = await getSettings();
      const sessionPass = await getSessionPassphrase();
      if (
        settings.sync.activeProvider !== 'none' &&
        (!settings.sync.encryptPayload || Boolean(sessionPass))
      ) {
        await syncNowBiDirectional(sessionPass, db, { interactive: false }).catch(() => {});
        api.runtime?.sendMessage?.({ type: 'DOCKYARD_DATA_UPDATED' }).catch?.(() => {});
      }
    }
  });

  api?.windows?.onRemoved?.addListener(async () => {
    const settings = await getSettings();
    if (settings.autoSaveEnabled && settings.autoSaveOnWindowClose) {
      await runAutoSaveSnapshot('auto-window-close').catch(() => {});
    }
  });

  api?.contextMenus?.onClicked?.addListener(async (info, tab) => {
    if (info.menuItemId === 'dockyard-save-session') {
      await captureAndSaveSession({ scope: 'current', kind: 'manual' }).catch(() => {});
      api.runtime?.sendMessage?.({ type: 'DOCKYARD_DATA_UPDATED' }).catch?.(() => {});
      return;
    }

    const isLinkSave = info.menuItemId === 'dockyard-save-link' && Boolean(info.linkUrl);
    const url = isLinkSave ? info.linkUrl : info.pageUrl || tab?.url;
    if (!url || !isRestorableUrl(url)) return;
    await ensureSeedData();
    const cols = (await db.collections.orderBy('order').toArray()).filter((c) => !c.deletedAt);
    const target = cols[0];
    if (!target) return;

    const linkText = (info as { linkText?: string }).linkText?.trim();
    const title = isLinkSave
      ? info.selectionText?.trim() || linkText || getHostname(url)
      : info.selectionText?.trim() || tab?.title || getHostname(url);

    await db.collections.put({
      ...target,
      items: [
        ...target.items,
        {
          id: createId('bm'),
          title,
          url,
          favicon: isLinkSave ? undefined : tab?.favIconUrl,
          tags: ['context-menu'],
          createdAt: Date.now(),
          updatedAt: Date.now(),
        },
      ],
      updatedAt: Date.now(),
    });
    api.runtime?.sendMessage?.({ type: 'DOCKYARD_DATA_UPDATED' }).catch?.(() => {});
  });

  api?.commands?.onCommand?.addListener(async (command) => {
    if (command === 'quick-save-session') {
      await captureAndSaveSession({ scope: 'current', kind: 'manual' }).catch(() => {});
      api.runtime?.sendMessage?.({ type: 'DOCKYARD_DATA_UPDATED' }).catch?.(() => {});
    } else if (command === 'open-dashboard') {
      await openDockyardDashboardTab();
    }
  });

  api?.runtime?.onMessage?.addListener((msg: { type?: string }) => {
    if (msg?.type === 'DOCKYARD_RESCHEDULE_ALARM') {
      scheduleAlarms().catch(() => {});
    }
  });
});
