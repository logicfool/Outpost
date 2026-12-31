import React, { useCallback, useEffect, useState } from 'react';
import { Linking, Modal, Platform, ScrollView, Text, View } from 'react-native';
import Constants from 'expo-constants';
import * as Legacy from 'expo-file-system/legacy';
import { File } from 'expo-file-system';
import * as Crypto from 'expo-crypto';
import * as IntentLauncher from 'expo-intent-launcher';
import { safeError } from '../core/validation';
import { Button, InfoRow, ModalHeader, ModalPage, ProgressBar } from './components';
import { useTheme } from './theme';

type ReleaseAsset = {
  name: string;
  browser_download_url: string;
  size: number;
};
type Release = {
  tag_name: string;
  html_url: string;
  published_at?: string;
  assets: ReleaseAsset[];
};

function versionParts(value: string): number[] {
  return value
    .replace(/^v/i, '')
    .split(/[.-]/)
    .slice(0, 3)
    .map((part) => Number.parseInt(part, 10) || 0);
}
function compareVersions(left: string, right: string): number {
  const a = versionParts(left),
    b = versionParts(right);
  for (let i = 0; i < 3; i++) {
    if ((a[i] ?? 0) > (b[i] ?? 0)) return 1;
    if ((a[i] ?? 0) < (b[i] ?? 0)) return -1;
  }
  return 0;
}
function bytesHex(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}
function formatBytes(bytes: number): string {
  return bytes < 1048576 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1048576).toFixed(1)} MB`;
}
async function expectedHash(sumsUrl: string | undefined, name: string): Promise<string | undefined> {
  if (!sumsUrl) return;
  const response = await fetch(sumsUrl);
  if (!response.ok) return;
  const text = await response.text();
  for (const line of text.split(/\r?\n/)) {
    const match = /^([a-f0-9]{64})\s+\*?(.+)$/i.exec(line.trim());
    const file = match?.[2]?.replace(/^\.\//, '');
    if (match?.[1] && file === name) return match[1].toLowerCase();
  }
}

/** Android release updater. APK installation is still confirmed by Android itself. */
export function UpdatePanel() {
  const { C, S } = useTheme();
  const [open, setOpen] = useState(false),
    [release, setRelease] = useState<Release>(),
    [checking, setChecking] = useState(false),
    [downloading, setDownloading] = useState(false),
    [progress, setProgress] = useState(0),
    [message, setMessage] = useState('');
  const current = Constants.expoConfig?.version ?? '0.0.0';
  const check = useCallback(async () => {
    if (checking) return;
    setChecking(true);
    setMessage('');
    try {
      const response = await fetch('https://api.github.com/repos/logicfool/Outpost/releases/latest', {
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (!response.ok) throw new Error(`GitHub returned ${response.status} while checking for updates.`);
      setRelease((await response.json()) as Release);
    } catch (error) {
      setRelease(undefined);
      setMessage(safeError(error).message);
    } finally {
      setChecking(false);
    }
  }, [checking]);
  useEffect(() => {
    if (open) void check();
  }, [open, check]);
  if (Platform.OS !== 'android') return null;
  const apk = release?.assets.find((asset) => /^Outpost-.*-android\.apk$/.test(asset.name));
  const sums = release?.assets.find((asset) => /^SHA256SUMS.*\.txt$/i.test(asset.name));
  const versionComparison = release ? compareVersions(release.tag_name, current) : 0;
  const newer = versionComparison > 0,
    installable = versionComparison >= 0;
  const install = async () => {
    if (!release || !apk || downloading) return;
    setDownloading(true);
    setProgress(0);
    setMessage('');
    try {
      if (!Legacy.cacheDirectory) throw new Error('Temporary storage is unavailable.');
      const expected = await expectedHash(sums?.browser_download_url, apk.name);
      if (!expected)
        throw new Error('The release checksum file is missing. Update cancelled for safety.');
      const target = Legacy.cacheDirectory + apk.name;
      await Legacy.deleteAsync(target, { idempotent: true }).catch(() => {});
      const task = Legacy.createDownloadResumable(
        apk.browser_download_url,
        target,
        {},
        (event) => {
          if (event.totalBytesExpectedToWrite > 0)
            setProgress(event.totalBytesWritten / event.totalBytesExpectedToWrite);
        },
      );
      const result = await task.downloadAsync();
      if (!result?.uri) throw new Error('The update download did not complete.');
      const downloaded = new File(result.uri);
      const digest = bytesHex(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, await downloaded.arrayBuffer()));
      if (digest.toLowerCase() !== expected)
        throw new Error('The downloaded update checksum does not match the published release.');
      const contentUri = await Legacy.getContentUriAsync(result.uri);
      await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
        data: contentUri,
        type: 'application/vnd.android.package-archive',
        flags: 1,
      });
      setMessage('Android received the verified update package. Confirm installation in the system installer.');
    } catch (error) {
      setMessage(safeError(error).message);
    } finally {
      setDownloading(false);
    }
  };
  return (
    <>
      <Button title="Check for updates" secondary icon="download-cloud" onPress={() => setOpen(true)} />
      <Modal visible={open} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => !downloading && setOpen(false)}>
        <ModalPage>
          <ModalHeader title="App updates" closeLabel="Close app updates" onClose={() => !downloading && setOpen(false)} />
          <ScrollView contentContainerStyle={S.content}>
            <View style={S.card}>
              <InfoRow label="Installed" value={`Outpost ${current}`} />
              <InfoRow
                label="Latest release"
                value={checking ? 'Checking...' : release ? release.tag_name.replace(/^v/i, '') : 'Unavailable'}
              />
              {release?.published_at ? (
                <InfoRow label="Published" value={new Date(release.published_at).toLocaleDateString()} />
              ) : null}
              {release ? (
                <Text style={[S.body, { color: newer ? C.mint : C.subtle }]}>
                  {newer
                    ? 'A newer Android release is available.'
                    : versionComparison === 0
                      ? 'This installation is current for the latest published release.'
                      : 'This build is newer than the latest public release. No downgrade is offered.'}
                </Text>
              ) : null}
              <Button title={checking ? 'Checking...' : 'Check again'} secondary disabled={checking || downloading} onPress={() => void check()} />
            </View>
            {release && apk && installable ? (
              <View style={S.card}>
                <Text style={S.h3}>Android package</Text>
                <Text style={S.body}>
                  {apk.name} · {formatBytes(apk.size)}
                </Text>
                {downloading ? (
                  <>
                    <ProgressBar value={progress} max={1} />
                    <Text style={S.small}>{Math.round(progress * 100)}% downloaded</Text>
                  </>
                ) : null}
                <Button
                  title={downloading ? 'Downloading...' : newer ? 'Download and install update' : 'Reinstall this release'}
                  icon="download"
                  disabled={downloading}
                  onPress={() => void install()}
                />
                <Button
                  title="Open release page"
                  secondary
                  disabled={downloading}
                  onPress={() => void Linking.openURL(release.html_url).catch(() => {})}
                />
              </View>
            ) : null}
            <Text style={S.small}>
              Updates are downloaded only from the public logicfool/Outpost GitHub release over HTTPS,
              checked against its published SHA-256 checksum, then handed to Android. Android still shows
              the normal install confirmation and verifies the app signature.
            </Text>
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
