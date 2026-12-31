import React, { useCallback, useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import type { AppModel } from '../state/useApp';
import type { DeletableStorageKind, StorageUsageGroup } from '../platform/storage.types';
import { safeError } from '../core/validation';
import { Button, InfoRow, ModalHeader, ModalPage } from './components';
import { useTheme } from './theme';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (bytes < 1073741824) return `${(bytes / 1048576).toFixed(bytes < 10485760 ? 1 : 0)} MB`;
  return `${(bytes / 1073741824).toFixed(2)} GB`;
}

const LABELS: Record<string, [string, string]> = {
  'match-reports': ['Full match reports', 'Round-by-round reports saved for instant opening'],
  'match-index': ['Match history index', 'Compact rows used by Profile, stats and player history'],
  'market-history': ['Store rotation history', 'Observed daily shops, Night Markets and bundles'],
  snapshots: ['Account cache', 'Current profile, rank, missions, store and live snapshots'],
  catalog: ['Game catalog', 'Skins, agents, maps, ranks, seasons and artwork metadata'],
  settings: ['Preferences & markers', 'App settings, notification state and local flags'],
  presets: ['Loadouts & aim presets', 'Your saved equipment and training presets'],
  purchases: ['Purchase records', 'Local VP purchase history'],
  wishlist: ['Wishlist', 'Saved skin wishes'],
  accounts: ['Accounts & refresh state', 'Signed-in account metadata and refresh guards'],
  chats: ['Encrypted chats', 'Private message databases stored on this device'],
};

export function StoragePanel({ model }: { model: AppModel }) {
  const { C, S } = useTheme();
  const [open, setOpen] = useState(false),
    [groups, setGroups] = useState<StorageUsageGroup[]>(),
    [loading, setLoading] = useState(false),
    [busy, setBusy] = useState(false),
    [confirm, setConfirm] = useState<DeletableStorageKind>(),
    [message, setMessage] = useState('');
  const load = useCallback(async () => {
    setLoading(true);
    try {
      setGroups(await model.storageUsage());
    } catch (error) {
      setMessage(safeError(error).message);
    } finally {
      setLoading(false);
    }
  }, [model.storageUsage]);
  useEffect(() => {
    if (open) void load();
  }, [open, load]);
  const total = groups?.reduce((sum, group) => sum + group.bytes, 0) ?? 0;
  const remove = async () => {
    if (!confirm || busy) return;
    setBusy(true);
    setMessage('');
    try {
      await model.deleteStorageData(confirm);
      setConfirm(undefined);
      await load();
      setMessage(
        confirm === 'match-reports' ? 'Saved full match reports deleted.' : 'Store rotation history deleted.',
      );
    } catch (error) {
      setMessage(safeError(error).message);
    } finally {
      setBusy(false);
    }
  };
  const row = (group: StorageUsageGroup) => {
    const [label, detail] = LABELS[group.kind] ?? [group.kind, 'Local app data'];
    const deletable = group.kind === 'match-reports' || group.kind === 'market-history';
    return (
      <View key={group.kind} style={{ gap: 7 }}>
        <View style={S.between}>
          <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
            <Text style={S.body}>{label}</Text>
            <Text style={S.small} numberOfLines={2}>
              {detail}
            </Text>
          </View>
          <Text style={[S.body, { fontVariant: ['tabular-nums'] }]}>{formatBytes(group.bytes)}</Text>
        </View>
        <View style={S.between}>
          <Text style={S.small}>{group.entries.toLocaleString()} stored {group.entries === 1 ? 'entry' : 'entries'}</Text>
          {deletable ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Delete ${label}`}
              disabled={busy || group.entries === 0}
              onPress={() => setConfirm(group.kind as DeletableStorageKind)}
              style={({ pressed }) => ({
                minHeight: 34,
                justifyContent: 'center',
                paddingHorizontal: 12,
                borderRadius: 10,
                backgroundColor: C.raised,
                opacity: busy || group.entries === 0 ? 0.45 : pressed ? 0.75 : 1,
              })}
            >
              <Text style={[S.small, { color: C.ink, fontWeight: '600' }]}>Delete</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    );
  };
  return (
    <>
      <Button title="Storage breakdown" secondary icon="hard-drive" onPress={() => setOpen(true)} />
      <Modal visible={open} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => !busy && setOpen(false)}>
        <ModalPage>
          <ModalHeader title="Storage breakdown" closeLabel="Close storage breakdown" onClose={() => !busy && setOpen(false)} />
          <ScrollView contentContainerStyle={S.content}>
            <View style={S.card}>
              <InfoRow label="Measured local data" value={formatBytes(total)} />
              <Text style={S.small}>
                Logical database content size. Encrypted chat database files are included when present;
                artwork and operating-system caches can use additional temporary space.
              </Text>
              <Button title={loading ? 'Measuring...' : 'Refresh breakdown'} secondary disabled={loading || busy} onPress={() => void load()} />
            </View>
            {groups?.length ? (
              <View style={[S.card, { gap: 16 }]}>{groups.map(row)}</View>
            ) : (
              !loading && (
                <View style={S.card}>
                  <Text style={S.body}>Storage details are unavailable in this build.</Text>
                </View>
              )
            )}
            <Text style={S.small}>
              Full match reports and store rotation history can be deleted selectively. Use Clear cached
              data for account snapshots and the game catalog. Chat deletion stays tied to removing an
              account so encrypted messages are never orphaned.
            </Text>
            {confirm ? (
              <View style={[S.card, { borderWidth: 1, borderColor: C.gold }]}>
                <Text style={S.h3}>
                  {confirm === 'match-reports' ? 'Delete full match reports?' : 'Delete store rotation history?'}
                </Text>
                <Text style={S.body}>
                  {confirm === 'match-reports'
                    ? 'Saved round-by-round reports are removed from this device. Compact match rows stay, and reports can be downloaded again when opened.'
                    : 'Observed daily shop, Night Market and bundle history is removed from this device. New rotations will be recorded going forward.'}
                </Text>
                <Button title={busy ? 'Deleting...' : 'Confirm delete'} disabled={busy} onPress={() => void remove()} />
                <Button title="Cancel" secondary disabled={busy} onPress={() => setConfirm(undefined)} />
              </View>
            ) : null}
            {message ? (
              <Text accessibilityRole="alert" style={[S.body, { color: C.gold }]}>
                {message}
              </Text>
            ) : null}
          </ScrollView>
        </ModalPage>
      </Modal>
    </>
  );
}
