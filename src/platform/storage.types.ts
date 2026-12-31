import type { BackupStore as importBackupStore } from '../core/backup';
import type { MatchArchiveStore } from '../core/matchArchive';
import type { AimStore as importAimStore } from '../core/aimTypes';
import type { Account, Catalog, HistoryEntry, Settings, Snapshot } from '../core/types';

export type StorageUsageKind =
  | 'match-reports'
  | 'match-index'
  | 'market-history'
  | 'snapshots'
  | 'catalog'
  | 'settings'
  | 'presets'
  | 'purchases'
  | 'wishlist'
  | 'accounts';
export type DeletableStorageKind = 'match-reports' | 'market-history';
export interface StorageUsageGroup {
  kind: StorageUsageKind | 'chats';
  bytes: number;
  entries: number;
}

export interface Repository extends importAimStore, MatchArchiveStore, importBackupStore {
  presets(id: string): Promise<import('../core/presets').LoadoutPreset[]>;
  savePreset(preset: import('../core/presets').LoadoutPreset): Promise<void>;
  deletePreset(id: string, presetId: string): Promise<void>;
  purchaseRecords(id: string): Promise<import('../core/purchases').PurchaseRecord[]>;
  savePurchaseRecord(record: import('../core/purchases').PurchaseRecord): Promise<void>;
  refreshGate(
    id: string,
    purpose: import('../core/refreshPolicy').RefreshPurpose,
  ): Promise<import('../core/refreshPolicy').RefreshGateState | null>;
  saveRefreshGate(
    id: string,
    purpose: import('../core/refreshPolicy').RefreshPurpose,
    gate: import('../core/refreshPolicy').RefreshGateState,
  ): Promise<void>;
  accounts(): Promise<Account[]>;
  selectedAccount(): Promise<string | null>;
  selectAccount(id: string | null): Promise<void>;
  saveAccount(account: Account): Promise<void>;
  removeAccount(id: string): Promise<void>;
  snapshot(id: string): Promise<Snapshot | null>;
  saveSnapshot(snapshot: Snapshot): Promise<void>;
  history(id: string): Promise<HistoryEntry[]>;
  wishlist(id: string): Promise<string[]>;
  toggleWish(id: string, itemId: string): Promise<string[]>;
  settings(): Promise<Settings>;
  saveSettings(settings: Settings): Promise<void>;
  catalog(): Promise<Catalog | null>;
  saveCatalog(catalog: Catalog): Promise<void>;
  notificationStamp(key: string): Promise<string | null>;
  setNotificationStamp(key: string, value: string): Promise<void>;
  storageUsage(): Promise<StorageUsageGroup[]>;
  deleteStorageData(kind: DeletableStorageKind): Promise<void>;
  clearCache(): Promise<void>;
}
