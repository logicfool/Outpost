import { NativeModules, Platform } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import type { Account, Snapshot } from '../core/types';
import { buildHomeWidgetPayload } from '../core/homeWidgets';

const downloads = new Map<string, Promise<string | undefined>>();
let lastStorePayload = '',
  lastRankPayload = '',
  lastAndroidPayload = '';

function hash(value: string): string {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

function expoWidgets(): typeof import('expo-widgets') | undefined {
  if (Platform.OS !== 'ios') return;
  try {
    return require('expo-widgets');
  } catch {
    return;
  }
}

function storeWidget(): typeof import('../widgets/OutpostStoreWidget').default | undefined {
  if (Platform.OS !== 'ios') return;
  try {
    return require('../widgets/OutpostStoreWidget').default;
  } catch {
    return;
  }
}

function rankWidget(): typeof import('../widgets/OutpostRankWidget').default | undefined {
  if (Platform.OS !== 'ios') return;
  try {
    return require('../widgets/OutpostRankWidget').default;
  } catch {
    return;
  }
}

async function cacheImage(url?: string): Promise<string | undefined> {
  if (!url || !/^https:\/\//.test(url)) return;
  const existing = downloads.get(url);
  if (existing) return existing;
  const work = (async () => {
    const module = expoWidgets(),
      root =
        Platform.OS === 'ios' && module?.widgetsDirectory
          ? new Directory(module.widgetsDirectory)
          : Platform.OS === 'android'
            ? new Directory(Paths.cache, 'outpost-widgets')
            : undefined;
    if (!root) return;
    try {
      const directory = root;
      if (!directory.exists) directory.create({ intermediates: true, idempotent: true });
      const extension = /\.(png|jpe?g|webp)(?:[?#]|$)/i.exec(url)?.[1]?.toLowerCase() ?? 'png';
      const file = new File(directory, `outpost-${hash(url)}.${extension === 'jpeg' ? 'jpg' : extension}`);
      if (file.exists) return file.uri;
      const downloaded = await File.downloadFileAsync(url, file, { idempotent: true });
      return downloaded.uri;
    } catch {
      return;
    }
  })();
  downloads.set(url, work);
  try {
    return await work;
  } finally {
    if (downloads.get(url) === work) downloads.delete(url);
  }
}

function widgetImageUrls(
  accounts: Account[],
  snapshots: Record<string, Snapshot | null>,
): string[] {
  const urls = new Set<string>();
  for (const account of accounts
    .slice()
    .sort((a, b) => (a.addedAt ?? 0) - (b.addedAt ?? 0))
    .slice(0, 10)) {
    const snapshot = snapshots[account.puuid];
    if (snapshot?.rank.status === 'ready' && snapshot.rank.data.image) urls.add(snapshot.rank.data.image);
    if (snapshot?.store.status === 'ready')
      for (const offer of snapshot.store.data.daily.slice(0, 4))
        if (offer.item.image) urls.add(offer.item.image);
  }
  return [...urls];
}

/** Pushes current shop/rank data and locally cached artwork into the platform home-screen widgets. */
export async function syncHomeWidgets(
  accounts: Account[],
  snapshots: Record<string, Snapshot | null>,
  activeId?: string,
): Promise<void> {
  const entries = await Promise.all(
    widgetImageUrls(accounts, snapshots).map(async (url) => [url, await cacheImage(url)] as const),
  );
  const images = Object.fromEntries(entries),
    payload = buildHomeWidgetPayload(accounts, snapshots, activeId, images),
    serialized = JSON.stringify({
      updatedAt: undefined,
      activeSlot: payload.activeSlot,
      accounts: payload.accounts,
    });
  if (Platform.OS === 'ios') {
    const module = expoWidgets(),
      store = storeWidget(),
      rank = rankWidget();
    if (!module?.widgetsDirectory || !store || !rank) return;
    if (serialized !== lastStorePayload) {
      store.updateSnapshot(payload);
      lastStorePayload = serialized;
    }
    if (serialized !== lastRankPayload) {
      rank.updateSnapshot(payload);
      lastRankPayload = serialized;
    }
    return;
  }
  if (Platform.OS === 'android' && serialized !== lastAndroidPayload) {
    const native = NativeModules.OutpostHomeWidgets as
      | { updateWidgets?: (payload: string) => Promise<boolean> }
      | undefined;
    if (!native?.updateWidgets) return;
    const updated = await native.updateWidgets(JSON.stringify(payload)).catch(() => false);
    if (updated) lastAndroidPayload = serialized;
  }
}

/** Test hook: permits a changed payload after the process has already pushed one. */
export function resetHomeWidgetSyncForTests() {
  lastStorePayload = '';
  lastRankPayload = '';
  lastAndroidPayload = '';
}
