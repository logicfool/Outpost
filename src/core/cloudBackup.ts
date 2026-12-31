import { validateBackupData, type BackupData } from './backup';
import { DEFAULT_SETTINGS } from './types';

/** Cloud backup intentionally excludes bulky match reports/history and local-only settings. */
export function slimCloudBackup(data: BackupData): BackupData {
  const slim = {
    ...data,
    matches: [],
    reports: [],
    settings: { ...DEFAULT_SETTINGS },
  } as Partial<BackupData> & BackupData;
  delete slim.profile;
  delete slim.aimSnapshot;
  return validateBackupData(slim);
}
const newer = <T extends { id: string; updatedAt: number }>(local: T[], cloud: T[]): T[] => {
  const rows = new Map<string, T>();
  for (const row of [...cloud, ...local]) {
    const existing = rows.get(row.id);
    if (!existing || row.updatedAt >= existing.updatedAt) rows.set(row.id, row);
  }
  return [...rows.values()];
};
const byId = <T extends { id: string }>(local: T[], cloud: T[]): T[] => {
  const rows = new Map<string, T>();
  for (const row of [...cloud, ...local]) if (!rows.has(row.id)) rows.set(row.id, row);
  return [...rows.values()];
};

/** Union-merges cloud-restorable user data. Deletions are not propagated as destructive sync operations. */
export function mergeCloudBackup(local: BackupData, cloud: BackupData): BackupData {
  const merged = {
    ...local,
    presets: newer(local.presets, cloud.presets),
    aimPresets: newer(local.aimPresets, cloud.aimPresets),
    wishlist: [...new Set([...cloud.wishlist, ...local.wishlist])],
    markets: byId(local.markets, cloud.markets),
    storeHistory: byId(local.storeHistory, cloud.storeHistory),
    matches: [],
    reports: [],
    settings: { ...DEFAULT_SETTINGS },
  } as Partial<BackupData> & BackupData;
  delete merged.profile;
  delete merged.aimSnapshot;
  return validateBackupData(merged);
}
