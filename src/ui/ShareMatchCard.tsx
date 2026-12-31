import React, { useRef, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import ViewShot, { captureRef, releaseCapture } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import type { MatchDetail } from '../core/types';
import { queueName } from '../core/normalize';
import { safeError } from '../core/validation';
import { Button, ModalHeader, ModalPage } from './components';
import { NavSurface } from './NavSurface';
import { Image } from './CachedImage';
import { useTheme } from './theme';

const outcome = (result?: MatchDetail['result']) =>
  result === 'WIN' ? 'VICTORY' : result === 'LOSS' ? 'DEFEAT' : result === 'DRAW' ? 'DRAW' : 'MATCH';
const clock = (ms?: number) => {
  if (!ms) return;
  const minutes = Math.round(ms / 60000);
  return minutes >= 1 ? `${minutes} min` : undefined;
};

/** Renders the exact match image that native view capture exports. */
function ShareMatchCanvas({ detail, width }: { detail: MatchDetail; width: number }) {
  const { C } = useTheme();
  const height = Math.round((width * 16) / 9),
    self = detail.players.find((player) => player.self),
    own = detail.teams.find((team) => team.id === detail.teamId),
    other = detail.teams.find((team) => team.id !== detail.teamId),
    teamScore =
      own?.roundsWon !== null && own?.roundsWon !== undefined && other?.roundsWon !== null && other?.roundsWon !== undefined
        ? { own: own.roundsWon, other: other.roundsWon }
        : undefined;
  const tone = detail.result === 'WIN' ? '#48D597' : detail.result === 'LOSS' ? '#FF6874' : '#B8C0D8';
  const stat = (value: string | number | null | undefined, label: string) =>
    value === null || value === undefined || value === '' ? null : (
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text
          numberOfLines={1}
          style={{ color: '#FFFFFF', fontSize: Math.max(16, width * 0.048), fontWeight: '800', fontVariant: ['tabular-nums'] }}
        >
          {String(value)}
        </Text>
        <Text numberOfLines={1} style={{ color: 'rgba(235,235,245,0.68)', fontSize: 9, fontWeight: '700', letterSpacing: 0.45 }}>
          {label}
        </Text>
      </View>
    );
  const stats = [
    stat(`${detail.kills ?? '-'}/${detail.deaths ?? '-'}/${detail.assists ?? '-'}`, 'K / D / A'),
    stat(detail.performanceScore ?? detail.acs, detail.performanceScore != null ? 'PERFORMANCE' : 'SCORE'),
    stat(detail.headshotPct !== null ? `${detail.headshotPct}%` : undefined, 'HEADSHOT'),
    stat(self?.damagePerRound?.toFixed(0), 'ADR'),
  ].filter(Boolean);
  return (
    <View
      style={{
        width,
        height,
        borderRadius: 24,
        overflow: 'hidden',
        backgroundColor: '#070B14',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.12)',
      }}
    >
      {detail.mapImage ? (
        <Image source={{ uri: detail.mapImage }} contentFit="cover" transition={0} style={{ position: 'absolute', width, height }} />
      ) : null}
      <LinearGradient
        colors={['rgba(7,11,20,0.20)', 'rgba(7,11,20,0.70)', 'rgba(7,11,20,0.97)']}
        locations={[0, 0.43, 1]}
        style={{ position: 'absolute', width, height }}
      />
      {detail.agentImage ? (
        <Image
          source={{ uri: detail.agentImage }}
          contentFit="contain"
          transition={0}
          style={{ position: 'absolute', right: -width * 0.08, bottom: height * 0.13, width: width * 0.58, height: height * 0.53, opacity: 0.78 }}
        />
      ) : null}
      <LinearGradient
        colors={['rgba(7,11,20,0.94)', 'rgba(7,11,20,0.68)', 'rgba(7,11,20,0.08)']}
        locations={[0, 0.48, 0.82]}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={{ position: 'absolute', width, height }}
      />
      <LinearGradient
        colors={['transparent', 'rgba(7,11,20,0.84)']}
        locations={[0.45, 1]}
        style={{ position: 'absolute', width, height }}
      />
      <View style={{ flex: 1, padding: Math.max(16, width * 0.052), justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ color: 'rgba(235,235,245,0.62)', fontSize: 10, fontWeight: '800', letterSpacing: 1.25 }}>
            OUTPOST MATCH
          </Text>
          <Text numberOfLines={1} style={{ color: 'rgba(235,235,245,0.50)', fontSize: 10 }}>
            {new Date(detail.startedAt).toLocaleDateString()}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-start', gap: Math.max(4, width * 0.01), marginTop: height * 0.11 }}>
          <Text style={{ color: tone, fontSize: Math.max(12, width * 0.035), fontWeight: '900', letterSpacing: 1.4 }}>
            {outcome(detail.result)}
          </Text>
          {teamScore ? (
            <Text style={{ color: '#FFFFFF', fontSize: width * 0.18, lineHeight: width * 0.18, fontWeight: '900', letterSpacing: -2, fontVariant: ['tabular-nums'] }}>
              {teamScore.own}
              <Text style={{ color: 'rgba(235,235,245,0.48)' }}> — </Text>
              {teamScore.other}
            </Text>
          ) : (
            <Text numberOfLines={1} style={{ color: '#FFFFFF', fontSize: width * 0.13, fontWeight: '900', letterSpacing: -1 }}>
              {detail.score}
            </Text>
          )}
          <Text numberOfLines={1} style={{ color: 'rgba(235,235,245,0.74)', fontSize: width * 0.037, fontWeight: '700' }}>
            {detail.map} · {queueName(detail.queue)}{clock(detail.durationMs) ? ` · ${clock(detail.durationMs)}` : ''}
          </Text>
        </View>
        <View style={{ gap: Math.max(10, width * 0.03) }}>
          <View style={{ gap: 3 }}>
            <Text numberOfLines={1} style={{ color: '#FFFFFF', fontSize: width * 0.055, fontWeight: '900', letterSpacing: -0.4 }}>
              {detail.agent}
            </Text>
            {self?.name ? (
              <Text numberOfLines={1} style={{ color: 'rgba(235,235,245,0.64)', fontSize: width * 0.031, fontWeight: '600' }}>
                {self.name} #{self.tag}
              </Text>
            ) : null}
          </View>
          <View
            style={{
              gap: 9,
              borderRadius: 16,
              paddingHorizontal: 14,
              paddingVertical: 12,
              backgroundColor: 'rgba(255,255,255,0.09)',
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.12)',
            }}
          >
            <View style={{ flexDirection: 'row', gap: 10 }}>{stats.slice(0, 2)}</View>
            {stats.length > 2 ? <View style={{ flexDirection: 'row', gap: 10 }}>{stats.slice(2)}</View> : null}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ color: 'rgba(235,235,245,0.58)', fontSize: 10, fontWeight: '800', letterSpacing: 1.3 }}>OUTPOST</Text>
            <Text numberOfLines={1} style={{ color: 'rgba(235,235,245,0.48)', fontSize: 10 }}>
              VALORANT companion
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
}

export function ShareMatchButton({ detail }: { detail: MatchDetail }) {
  const { C } = useTheme();
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState('');
  const shot = useRef<any>(null);
  const window = useWindowDimensions();
  const width = Math.min(360, Math.max(280, window.width - 32));
  if (!['web', 'ios', 'android'].includes(Platform.OS)) return null;
  const share = async () => {
    if (busy) return;
    setBusy(true);
    setMessage('');
    let uri: string | undefined;
    try {
      await new Promise((resolve) => setTimeout(resolve, 350));
      uri = await captureRef(shot, {
        format: 'png',
        quality: 1,
        result: Platform.OS === 'web' ? 'data-uri' : 'tmpfile',
      });
      const name = `outpost-${detail.map}-${detail.startedAt}-match.png`.replace(/[^\w.-]+/g, '-');
      if (Platform.OS === 'web') {
        const documentRef = globalThis.document;
        if (!documentRef) throw new Error('Browser downloads are unavailable.');
        const link = documentRef.createElement('a');
        link.href = uri;
        link.download = name;
        link.click();
        setMessage('Share image downloaded.');
      } else {
        if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is unavailable on this device.');
        await Sharing.shareAsync(uri, {
          mimeType: 'image/png',
          dialogTitle: 'Share this VALORANT match',
          UTI: 'public.png',
        });
      }
    } catch (error) {
      setMessage(safeError(error).message);
    } finally {
      if (uri && Platform.OS !== 'web') releaseCapture(uri);
      setBusy(false);
    }
  };
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Share match card"
        testID="share-match"
        onPress={() => {
          setMessage('');
          setOpen(true);
        }}
        style={({ pressed }) => ({
          position: 'absolute',
          top: 10,
          right: 10,
          width: 44,
          height: 44,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: pressed ? 0.78 : 1,
        })}
      >
        <NavSurface
          pointerEvents="none"
          glassRadius={14}
          style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface }}
        >
          <Feather name="share-2" size={13} color={C.ink} />
        </NavSurface>
      </Pressable>
      <Modal visible={open} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => !busy && setOpen(false)}>
        <ModalPage>
          <ModalHeader title="Share match" closeLabel="Close match share" onClose={() => !busy && setOpen(false)} />
          <ScrollView contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 16, gap: 18 }}>
            <ViewShot ref={shot} options={{ format: 'png', quality: 1 }} style={{ borderRadius: 24 }}>
              <ShareMatchCanvas detail={detail} width={width} />
            </ViewShot>
            <Text style={{ color: C.subtle, fontSize: 13, lineHeight: 18, textAlign: 'center', maxWidth: width }}>
              Creates a local image. Nothing is uploaded unless you choose where to share it.
            </Text>
            {message ? (
              <Text accessibilityRole="alert" style={{ color: C.gold, fontSize: 14, textAlign: 'center' }}>
                {message}
              </Text>
            ) : null}
            <View style={{ width: Math.min(width, 320), gap: 10 }}>
              <Button title={busy ? 'Creating image...' : Platform.OS === 'web' ? 'Download image' : 'Share image'} icon="share-2" disabled={busy} onPress={() => void share()} />
              <Button title="Close" secondary disabled={busy} onPress={() => setOpen(false)} />
            </View>
          </ScrollView>
        </ModalPage>
      </Modal>
    </>
  );
}
