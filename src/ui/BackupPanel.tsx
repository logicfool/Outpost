import React, { useEffect, useRef, useState } from 'react';
import { Modal, Platform, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import type { AppModel } from '../state/useApp';
import { backupCounts, decodeBackup, encodeBackup, validateBackupData, type BackupFile } from '../core/backup';
import { mergeCloudBackup, slimCloudBackup } from '../core/cloudBackup';
import { cloudIdentityFromKey, deriveCloudIdentity } from '../core/cloudCrypto';
import {
  cloudAvailable,
  decryptCloudBackup,
  deleteCloudBackup,
  downloadCloudBackup,
  encryptCloudBackup,
  removeCloudKey,
  savedCloudKey,
  saveCloudKey,
  uploadCloudBackup,
} from '../platform/cloud';
import { Feather } from '@expo/vector-icons';

import { backupHash, saveBackupFile, selectBackupFile } from '../platform/backupFile';
import { AppError, safeError } from '../core/validation';
import { Button, ModalHeader, ModalPage, Toggle } from './components';
import { useTheme } from './theme';
function CloudBackupSection({
  model,
  busy,
  run,
}: {
  model: AppModel;
  busy: boolean;
  run: (fn: (guard: () => void) => Promise<string>) => void;
}) {
  const { C, S } = useTheme();
  const [passphrase, setPassphrase] = useState(''),
    [hasKey, setHasKey] = useState(false),
    [confirmDelete, setConfirmDelete] = useState(false);
  const accountId = model.active?.puuid;
  useEffect(() => {
    let live = true;
    setHasKey(false);
    setPassphrase('');
    setConfirmDelete(false);
    if (accountId && !model.active?.demo && ['ios', 'android'].includes(Platform.OS))
      void savedCloudKey(accountId).then((key) => {
        if (live) setHasKey(!!key);
      });
    return () => {
      live = false;
    };
  }, [accountId, model.active?.demo]);
  const identity = async () => {
    if (!accountId) throw new AppError('NO_ACCOUNT', 'Select an account.');
    const saved = await savedCloudKey(accountId);
    if (saved) return cloudIdentityFromKey(saved, accountId);
    const derived = await deriveCloudIdentity(passphrase, accountId);
    await saveCloudKey(accountId, derived);
    setHasKey(true);
    return derived;
  };
  const sync = () =>
    run(async (guard) => {
      if (model.active?.demo) throw new AppError('CLOUD_DEMO', 'Cloud backup requires a linked Riot account.');
      const cloudIdentity = await identity();
      guard();
      const local = slimCloudBackup(await model.exportBackupData(false));
      const remote = await downloadCloudBackup(cloudIdentity);
      guard();
      let merged = local,
        created = !remote?.payload;
      if (remote?.payload) {
        const decrypted = validateBackupData(await decryptCloudBackup(remote.payload, cloudIdentity.key));
        merged = mergeCloudBackup(local, slimCloudBackup(decrypted));
      }
      await model.restoreBackupData(merged, false, true);
      guard();
      const payload = await encryptCloudBackup(merged, cloudIdentity.key);
      try {
        await uploadCloudBackup(cloudIdentity, payload, remote?.revision);
      } catch (error) {
        if ((error as AppError).code === 'REVISION')
          throw new AppError(
            'CLOUD_REVISION',
            'Another device changed the cloud backup. Sync once more to merge it safely.',
          );
        throw error;
      }
      guard();
      return created
        ? 'Encrypted cloud backup created. Wishlist, presets and store history are protected locally before upload.'
        : 'Encrypted cloud backup synced.';
    });
  const remove = () =>
    run(async (guard) => {
      const cloudIdentity = await identity();
      guard();
      await deleteCloudBackup(cloudIdentity);
      guard();
      setConfirmDelete(false);
      return 'Cloud backup deleted. The passphrase key remains only on this device.';
    });
  return (
    <View style={S.card}>
      <Text style={S.h3}>Cloud backup</Text>
      <Text style={S.body}>
        End-to-end encrypted sync for your wishlist, loadout and aim presets, and store history.
        Outpost encrypts data on this device before upload; full match reports and Riot sign-in data
        are never included.
      </Text>
      {!cloudAvailable() ? (
        <Text style={[S.small, { color: C.gold }]}>
          Cloud sync is not configured in this build yet. Local backup export remains available.
        </Text>
      ) : model.active?.demo ? (
        <Text style={S.small}>Sign in to a real Riot account to use cloud backup.</Text>
      ) : (
        <>
          {hasKey ? (
            <View style={[S.row, { gap: 8 }]}>
              <Feather name="key" size={14} color={C.mint} />
              <Text style={[S.small, { flex: 1 }]}>Cloud key saved securely on this device.</Text>
            </View>
          ) : (
            <>
              <TextInput
                value={passphrase}
                onChangeText={setPassphrase}
                accessibilityLabel="Cloud backup passphrase"
                placeholder="Cloud backup passphrase"
                placeholderTextColor={C.subtle}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                style={S.input}
              />
              <Text style={S.small}>
                Use at least 12 characters. You need the same passphrase on a new phone; it is never
                sent to the cloud service.
              </Text>
            </>
          )}
          <Button
            title={busy ? 'Syncing...' : 'Sync encrypted backup now'}
            icon="upload-cloud"
            disabled={busy || (!hasKey && passphrase.length < 12)}
            onPress={sync}
          />
          {confirmDelete ? (
            <>
              <Text style={[S.body, { color: C.danger }]}>
                Delete this account's cloud backup? Local data on this device is kept.
              </Text>
              <Button title="Confirm delete cloud backup" disabled={busy} onPress={remove} />
              <Button title="Cancel delete" secondary disabled={busy} onPress={() => setConfirmDelete(false)} />
            </>
          ) : (
            <Button
              title="Delete cloud backup"
              secondary
              icon="trash-2"
              disabled={busy}
              onPress={() => setConfirmDelete(true)}
            />
          )}
          {hasKey ? (
            <Button
              title="Forget saved cloud key"
              secondary
              disabled={busy}
              onPress={() =>
                void removeCloudKey(accountId!).then(() => {
                  setHasKey(false);
                  setPassphrase('');
                })
              }
            />
          ) : null}
        </>
      )}
    </View>
  );
}

export function BackupPanel({ model }: { model: AppModel }) {
  const { C, S } = useTheme();
  const [open, setOpen] = useState(false),
    [reports, setReports] = useState(true),
    [restoreSettings, setRestoreSettings] = useState(false);
  const [estimate, setEstimate] = useState<number | undefined>(undefined);
  const [pending, setPending] = useState<BackupFile>(),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState('');
  const alive = useRef(true),
    selected = useRef(model.active?.puuid),
    lock = useRef(false),
    generation = useRef(0);
  selected.current = model.active?.puuid;
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      generation.current++;
    };
  }, []);
  useEffect(() => {
    let live = true;
    setEstimate(undefined);
    model
      .estimateBackupSize(reports)
      .then((bytes) => {
        if (live) setEstimate(bytes || undefined);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [reports, model]);
  useEffect(() => {
    generation.current++;
    setPending(undefined);
    setOpen(false);
    setMessage('');
  }, [model.active?.puuid]);
  const run = async (fn: (guard: () => void) => Promise<string>) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setMessage('');
    const id = selected.current,
      g = generation.current;
    const guard = () => {
      if (!alive.current || selected.current !== id || generation.current !== g)
        throw new AppError(
          'ACCOUNT_CHANGED',
          'The account changed. Start the backup operation again.',
        );
    };
    try {
      const text = await fn(guard);
      guard();
      setMessage(text);
    } catch (e) {
      if (alive.current) setMessage(safeError(e).message);
    } finally {
      lock.current = false;
      if (alive.current) setBusy(false);
    }
  };
  const exportFile = () =>
    void run(async (guard) => {
      const data = await model.exportBackupData(reports);
      guard();
      const json = await encodeBackup(data, backupHash);
      guard();
      const name =
        'Outpost-backup-' +
        data.account.puuid.slice(0, 8) +
        '-' +
        new Date().toISOString().replace(/[:.]/g, '-') +
        '.json';
      return saveBackupFile(json, name, guard);
    });
  const chooseFile = () =>
    void run(async (guard) => {
      const text = await selectBackupFile(guard);
      if (text === null) return 'Restore cancelled.';
      const file = await decodeBackup(text, backupHash);
      guard();
      setPending(file);
      setRestoreSettings(false);
      return '';
    });
  const counts = pending ? backupCounts(pending.data) : null,
    matching = pending?.data.account.puuid === model.active?.puuid;
  return (
    <>
      <Button title="Backup & restore" secondary icon="save" onPress={() => setOpen(true)} />
      <Modal
        visible={open}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => {
          if (!busy) {
            setOpen(false);
            setPending(undefined);
          }
        }}
      >
        <ModalPage>
          <ModalHeader
            title="Backup & restore"
            closeLabel="Close backup and restore"
            onClose={() => {
              if (!busy) {
                setOpen(false);
                setPending(undefined);
              }
            }}
          />
          <ScrollView contentContainerStyle={S.content}>
            <Text style={S.h2}>
              {model.active?.gameName} #{model.active?.tagLine}
            </Text>
            {pending ? (
              <View style={S.card}>
                <Text style={S.h3}>
                  Restore {pending.data.account.gameName} #{pending.data.account.tagLine}?
                </Text>
                <Text style={S.small}>{new Date(pending.createdAt).toLocaleString()}</Text>
                <Text style={S.body}>
                  {counts?.loadouts} loadouts - {counts?.aimPresets} aim presets
                </Text>
                <Text style={S.body}>
                  {counts?.matches} matches - {counts?.reports} full reports
                </Text>
                <Text style={S.body}>
                  {counts?.nightMarkets} Night Markets - {counts?.storeRotations} daily stores -{' '}
                  {counts?.bundles} bundles
                </Text>
                <Text style={S.small}>
                  Merge saved data into this account. Existing entries win. No settings are sent to
                  Riot.
                </Text>
                {!matching && (
                  <Text style={[S.body, { color: C.gold }]}>
                    Switch to the Riot account named in this backup first.
                  </Text>
                )}
                <View style={S.between}>
                  <Text style={[S.body, { flex: 1 }]}>Restore app preferences</Text>
                  <Toggle
                    accessibilityLabel="Restore app preferences"
                    value={restoreSettings}
                    onValueChange={setRestoreSettings}
                  />
                </View>
                <Text style={S.small}>Phone-purchase permission is not changed.</Text>
                <Button
                  title={busy ? 'Restoring...' : 'Confirm restore backup'}
                  disabled={busy || !matching}
                  onPress={() =>
                    void run(async (guard) => {
                      guard();
                      await model.restoreBackupData(pending.data, restoreSettings);
                      guard();
                      setPending(undefined);
                      return 'Backup restored. Existing entries and sign-in sessions were kept.';
                    })
                  }
                />
                <Button
                  title="Cancel restore"
                  secondary
                  disabled={busy}
                  onPress={() => setPending(undefined)}
                />
              </View>
            ) : (
              <>
                <View style={S.card}>
                  <Text style={S.h3}>Keep your data</Text>
                  <Text style={S.body}>
                    Loadouts, buddies, aim presets, wishlist, saved matches, profile and observed
                    store history.
                  </Text>
                  <View style={S.between}>
                    <Text style={[S.body, { flex: 1 }]}>Include full match reports</Text>
                    <Toggle
                      accessibilityLabel="Include full match reports"
                      value={reports}
                      onValueChange={setReports}
                    />
                  </View>
                  {estimate !== undefined && (
                    <Text style={[S.small, { color: C.subtle }]}>
                      Estimated archive: {estimate < 1048576 ? `${Math.max(1, Math.round(estimate / 1024))} KB` : `≈${Math.round(estimate / 1048576)} MB`}
                      {estimate > 200 * 1048576 ? ' — large archives take longer to write' : ''}
                    </Text>
                  )}
                  <Button
                    title={busy ? 'Working...' : 'Export account backup'}
                    icon="download"
                    disabled={busy}
                    onPress={exportFile}
                  />
                </View>
                <CloudBackupSection model={model} busy={busy} run={run} />
                <View style={S.card}>
                  <Text style={S.h3}>Restore a backup</Text>
                  <Text style={S.body}>
                    Sign in to the same Riot account, then choose your backup file.
                  </Text>
                  <Button
                    title="Choose backup file"
                    secondary
                    icon="upload"
                    disabled={busy}
                    onPress={chooseFile}
                  />
                </View>
                <Text style={S.small}>
                  Save the file outside Outpost, such as Downloads or your private cloud drive, so
                  it survives uninstall. Backups are not encrypted. Sign-in tokens, cookies, chat
                  messages and pending purchases are not included.
                </Text>
              </>
            )}
            {message && (
              <Text accessibilityRole="alert" style={[S.body, { color: C.gold }]}>
                {message}
              </Text>
            )}
          </ScrollView>
        </ModalPage>
      </Modal>
    </>
  );
}
