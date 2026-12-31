import type { Repository, StorageUsageKind } from './storage.types';
import type { Settings, Catalog } from '../core/types';
import { DEFAULT_SETTINGS } from '../core/types';
import { themePreference, accentPreference } from '../core/theme';
import { AppError } from '../core/validation';
let settings: Settings = { ...DEFAULT_SETTINGS },
  catalog: Catalog | null = null;
try {
  if (typeof localStorage !== 'undefined') {
    settings.theme = themePreference(localStorage.getItem('outpost.theme'));
    settings.accent = accentPreference(localStorage.getItem('outpost.accent'));
    settings.autoChatHistory = localStorage.getItem('outpost.autoChatHistory') !== 'false';
    settings.autoplayVideos = localStorage.getItem('outpost.autoplayVideos') !== 'false';
    settings.videoSound = localStorage.getItem('outpost.videoSound') !== 'false';
  }
} catch {}
const unavailable = async (): Promise<never> => {
  throw new AppError('NATIVE_REQUIRED', 'Real account access is available only in the native app.');
};
const repository: Repository = {
  exportAccountData: unavailable,
  restoreAccountData: unavailable,
  archivedMatchTrusted: async () => false,
  archivedMatches: async () => [],
  saveArchivedMatches: unavailable,
  archivedReport: async () => null,
  saveArchivedReport: unavailable,
  marketHistory: async () => [],
  aimState: async () => null,
  saveAimState: unavailable,
  aimPresets: async () => [],
  saveAimPreset: unavailable,
  deleteAimPreset: unavailable,
  presets: async () => [],
  savePreset: unavailable,
  deletePreset: unavailable,
  purchaseRecords: async () => [],
  savePurchaseRecord: unavailable,
  refreshGate: async () => null,
  saveRefreshGate: async () => {},
  selectedAccount: async () => null,
  selectAccount: async () => {},
  accounts: async () => [],
  saveAccount: unavailable,
  removeAccount: unavailable,
  snapshot: async () => null,
  saveSnapshot: unavailable,
  history: async () => [],
  wishlist: async () => [],
  toggleWish: unavailable,
  settings: async () => settings,
  saveSettings: async (s) => {
    settings = { ...s, theme: themePreference(s.theme), accent: accentPreference(s.accent) };
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('outpost.theme', settings.theme!);
        localStorage.setItem('outpost.accent', settings.accent ?? 'red');
        localStorage.setItem('outpost.autoChatHistory', String(settings.autoChatHistory !== false));
        localStorage.setItem('outpost.autoplayVideos', String(settings.autoplayVideos !== false));
        localStorage.setItem('outpost.videoSound', String(settings.videoSound !== false));
      }
    } catch {}
  },
  catalog: async () => catalog,
  saveCatalog: async (c) => {
    catalog = c;
  },
  notificationStamp: async () => null,
  setNotificationStamp: async () => {},
  storageUsage: async () =>
    [
      'match-reports',
      'match-index',
      'market-history',
      'snapshots',
      'catalog',
      'settings',
      'presets',
      'purchases',
      'wishlist',
      'accounts',
    ].map((kind) => ({ kind: kind as StorageUsageKind, bytes: 0, entries: 0 })),
  deleteStorageData: async () => {},
  clearCache: async () => {
    catalog = null;
  },
};
export async function openRepository(): Promise<Repository> {
  return repository;
}
