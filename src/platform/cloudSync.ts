import { mergeCloudBackup, slimCloudBackup } from '../core/cloudBackup';
import type { BackupData } from '../core/backup';
import type { CloudIdentity } from '../core/cloudCrypto';
import { AppError } from '../core/validation';
import {
  decryptCloudBackup,
  downloadCloudBackup,
  encryptCloudBackup,
  uploadCloudBackup,
} from './cloud';
import { validateBackupData } from '../core/backup';

/** Merges and uploads one end-to-end encrypted backup, retrying one revision race. */
export async function syncEncryptedCloudBackup(
  identity: CloudIdentity,
  exportLocal: () => Promise<BackupData>,
  restoreMerged: (data: BackupData) => Promise<void>,
  options: { allowRecreate?: boolean } = {},
): Promise<'created' | 'synced'> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const local = slimCloudBackup(await exportLocal());
    const remote = await downloadCloudBackup(identity);
    let merged = local;
    if (remote?.payload) {
      const decrypted = validateBackupData(await decryptCloudBackup(remote.payload, identity.key));
      merged = mergeCloudBackup(local, slimCloudBackup(decrypted));
      await restoreMerged(merged);
    }
    const payload = await encryptCloudBackup(merged, identity.key);
    try {
      await uploadCloudBackup(identity, payload, remote?.revision, { recreate: options.allowRecreate });
      return remote?.payload ? 'synced' : 'created';
    } catch (error) {
      if ((error as AppError).code === 'REVISION' && attempt === 0) continue;
      throw error;
    }
  }
  throw new AppError('CLOUD_REVISION', 'The cloud backup changed while syncing. Try again.');
}
