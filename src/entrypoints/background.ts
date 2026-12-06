import { ensureSeedData, getSettings, db, createId } from '@/lib/db';
import { getBrowserApi, isRestorableUrl, openDockyardDashboardTab } from '@/lib/browser-api';
import { captureAndSaveSession, runAutoSaveSnapshot } from '@/lib/sessions';

const AUTOSAVE_ALARM = 'dockyard-autosave';

async function scheduleAutoSaveAlarm() {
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
    // Ignore duplicate menu registration errors on quick reload
  }
}

export default defineBackground(() => {
  const api = getBrowserApi();

  api?.runtime?.onInstalled?.addListener(async () => {
    await ensureSeedData();
    await scheduleAutoSaveAlarm();
    await registerContextMenus();
  });

  api?.runtime?.onStartup?.addListener(async () => {
    await scheduleAutoSaveAlarm();
  });

  api?.alarms?.onAlarm?.addListener(async (alarm) => {
    if (alarm.name === AUTOSAVE_ALARM) {
      await runAutoSaveSnapshot('auto-interval').catch(() => {});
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

    const url = info.linkUrl || info.pageUrl || tab?.url;
    if (!url || !isRestorableUrl(url)) return;
    await ensureSeedData();
    const cols = await db.collections.orderBy('order').toArray();
    const target = cols[0];
    if (!target) return;

    await db.collections.put({
      ...target,
      items: [
        ...target.items,
        {
          id: createId('bm'),
          title: info.selectionText?.trim() || tab?.title || url,
          url,
          favicon: tab?.favIconUrl,
          tags: ['context-menu'],
          createdAt: Date.now(),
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
      scheduleAutoSaveAlarm().catch(() => {});
    }
  });
});
