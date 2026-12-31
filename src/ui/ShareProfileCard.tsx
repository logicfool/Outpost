import React, { useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, Share, Text, useWindowDimensions, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import ViewShot, { captureRef, releaseCapture } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import type { AppModel } from '../state/useApp';
import { hydrateItem } from '../core/catalog';
import { squareCardCandidates } from '../core/friends';
import { cardArtworkCandidates } from '../core/playerCardArt';
import { buildPublicProfile, DEFAULT_PUBLIC_PROFILE_PRIVACY, type PublicProfilePrivacy } from '../core/publicProfile';
import {
  cloudAvailable,
  cloudEndpoint,
  createPublicProfile,
  deletePublicProfile,
  loadPublicProfile,
  removeStoredPublicProfile,
  savePublicProfile,
  updatePublicProfile,
  type StoredPublicProfile,
} from '../platform/cloud';
import { safeError } from '../core/validation';
import { randomUUID } from 'expo-crypto';

import { Button, ModalHeader, ModalPage, Toggle } from './components';
import { NavSurface } from './NavSurface';
import { Image } from './CachedImage';
import { useTheme } from './theme';

function winRate(wins: number | null, games: number | null): string | undefined {
  if (wins === null || games === null || games <= 0) return;
  return `${Math.round((wins / games) * 100)}%`;
}

/** Renders the share image in-app so native view capture contains exactly what the user previews. */
function ShareCardCanvas({
  model,
  width,
}: {
  model: AppModel;
  width: number;
}) {
  const { C } = useTheme();
  const active = model.active!;
  const rank = model.snapshot?.rank.status === 'ready' ? model.snapshot.rank.data : undefined;
  const loadout = model.snapshot?.loadout.status === 'ready' ? model.snapshot.loadout.data : undefined;
  const xp = model.snapshot?.xp.status === 'ready' ? model.snapshot.xp.data : undefined;
  const card = loadout?.card ? hydrateItem(model.catalog, loadout.card) : undefined;
  const wideArt = card ? cardArtworkCandidates(card, 'wide', model.catalog)[0] : undefined;
  const avatar = card ? squareCardCandidates(card, model.catalog)[0] : undefined;
  const height = Math.round((width * 16) / 9);
  const games = rank?.games ?? null;
  const wins = rank?.wins ?? null;
  const rate = winRate(wins, games);
  const stat = (value: string, label: string) => (
    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
      <Text
        numberOfLines={1}
        style={{
          color: '#FFFFFF',
          fontSize: Math.max(16, width * 0.047),
          fontWeight: '800',
          fontVariant: ['tabular-nums'],
        }}
      >
        {value}
      </Text>
      <Text numberOfLines={1} style={{ color: 'rgba(235,235,245,0.68)', fontSize: 9, fontWeight: '700', letterSpacing: 0.35 }}>
        {label.toUpperCase()}
      </Text>
    </View>
  );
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
      {wideArt ? (
        <Image
          source={{ uri: wideArt }}
          contentFit="cover"
          transition={0}
          style={{ position: 'absolute', width, height }}
        />
      ) : null}
      <LinearGradient
        colors={['rgba(7,11,20,0.16)', 'rgba(7,11,20,0.76)', 'rgba(7,11,20,0.96)']}
        locations={[0, 0.48, 1]}
        style={{ position: 'absolute', width, height }}
      />
      <View style={{ flex: 1, padding: Math.max(16, width * 0.052), justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View
            style={{
              width: width * 0.13,
              height: width * 0.13,
              borderRadius: width * 0.065,
              overflow: 'hidden',
              backgroundColor: 'rgba(255,255,255,0.13)',
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.25)',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {avatar ? (
              <Image source={{ uri: avatar }} contentFit="cover" transition={0} style={{ width: '100%', height: '100%' }} />
            ) : (
              <Feather name="user" size={width * 0.065} color="#FFFFFF" />
            )}
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ color: '#FFFFFF', fontSize: width * 0.058, fontWeight: '800', letterSpacing: -0.5 }}>
              {active.gameName}
              <Text style={{ color: 'rgba(235,235,245,0.66)', fontWeight: '600' }}> #{active.tagLine}</Text>
            </Text>
            <Text numberOfLines={1} style={{ color: 'rgba(235,235,245,0.72)', fontSize: width * 0.032, fontWeight: '600' }}>
              {xp ? `Level ${xp.level}` : active.region.toUpperCase()}
              {xp ? ` · ${active.region.toUpperCase()}` : ''}
            </Text>
          </View>
        </View>
        <View style={{ alignItems: 'center', gap: Math.max(5, width * 0.014) }}>
          {rank?.image ? (
            <Image
              source={{ uri: rank.image }}
              contentFit="contain"
              transition={0}
              style={{ width: width * 0.25, height: width * 0.25 }}
            />
          ) : (
            <Feather name="award" size={width * 0.19} color={C.accent} />
          )}
          <Text numberOfLines={1} style={{ color: '#FFFFFF', fontSize: width * 0.082, fontWeight: '900', letterSpacing: -1 }}>
            {rank?.name ?? 'Unranked'}
          </Text>
          {rank?.rr !== null && rank?.rr !== undefined ? (
            <Text style={{ color: C.accent, fontSize: width * 0.038, fontWeight: '800', fontVariant: ['tabular-nums'] }}>
              {rank.rr} RR
            </Text>
          ) : null}
        </View>
        <View style={{ gap: Math.max(10, width * 0.032) }}>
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
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {games !== null && wins !== null
                ? stat(`${wins}W ${Math.max(0, games - wins)}L`, 'season record')
                : stat(rank?.seasonName ?? 'Current', 'season')}
              {rate ? stat(rate, 'win rate') : stat(rank?.seasonName ?? 'Current', 'season')}
            </View>
            {rank?.peak ? stat(rank.peak.name, 'peak') : stat(new Date().getFullYear().toString(), 'year')}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ color: 'rgba(235,235,245,0.58)', fontSize: 10, fontWeight: '800', letterSpacing: 1.3 }}>
              OUTPOST
            </Text>
            <Text numberOfLines={1} style={{ color: 'rgba(235,235,245,0.48)', fontSize: 10 }}>
              VALORANT companion
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
}


function PrivacyRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange(value: boolean): void;
}) {
  const { S } = useTheme();
  return (
    <View style={S.between}>
      <Text style={S.body}>{label}</Text>
      <Toggle value={value} onValueChange={onChange} accessibilityLabel={label} />
    </View>
  );
}
function PublicProfileSection({ model }: { model: AppModel }) {
  const { C, S } = useTheme();
  const [stored, setStored] = useState<StoredPublicProfile>(),
    [privacy, setPrivacy] = useState<PublicProfilePrivacy>(DEFAULT_PUBLIC_PROFILE_PRIVACY),
    [busy, setBusy] = useState(false),
    [confirmDelete, setConfirmDelete] = useState(false),
    [url, setUrl] = useState(''),
    [notice, setNotice] = useState('');
  const accountId = model.active?.puuid;
  useEffect(() => {
    let live = true;
    setStored(undefined);
    setPrivacy(DEFAULT_PUBLIC_PROFILE_PRIVACY);
    setUrl('');
    setNotice('');
    setConfirmDelete(false);
    if (accountId && !model.active?.demo)
      void loadPublicProfile(accountId).then((saved) => {
        if (!live || !saved) return;
        setStored(saved);
        setPrivacy({ ...DEFAULT_PUBLIC_PROFILE_PRIVACY, ...saved.privacy });
        if (cloudEndpoint()) setUrl(`${cloudEndpoint()}/p/${saved.id}`);
      });
    return () => {
      live = false;
    };
  }, [accountId, model.active?.demo]);
  const setField = (key: keyof PublicProfilePrivacy) => (value: boolean) =>
    setPrivacy((current) => ({ ...current, [key]: value }));
  const publish = async () => {
    if (!accountId || busy) return;
    setBusy(true);
    setNotice('');
    try {
      if (model.active?.demo) throw new Error('Public profiles require a linked Riot account.');
      const rank = model.snapshot?.rank.status === 'ready' ? model.snapshot.rank.data : undefined,
        xp = model.snapshot?.xp.status === 'ready' ? model.snapshot.xp.data : undefined,
        matches = model.snapshot?.matches.status === 'ready' ? model.snapshot.matches.data : undefined,
        loadout = model.snapshot?.loadout.status === 'ready' ? model.snapshot.loadout.data : undefined,
        premier = privacy.premier ? await model.premier().catch(() => undefined) : undefined;
      const payload = buildPublicProfile(
        {
          account: model.active!,
          rank,
          level: xp?.level,
          matches,
          loadout,
          premier,
        },
        privacy,
      );
      const secret = stored?.secret ?? randomUUID();
      let id = stored?.id;
      if (id) await updatePublicProfile(id, secret, payload);
      else {
        const created = await createPublicProfile(secret, payload);
        id = created.id;
      }
      const next = { id: id!, secret, privacy };
      await savePublicProfile(accountId, next);
      setStored(next);
      const publicUrl = `${cloudEndpoint()}/p/${id}`;
      setUrl(publicUrl);
      setNotice(stored ? 'Public profile updated.' : 'Public profile published.');
    } catch (error) {
      setNotice(safeError(error).message);
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!accountId || busy) return;
    setBusy(true);
    setNotice('');
    try {
      if (stored) await deletePublicProfile(stored.id, stored.secret);
      await removeStoredPublicProfile(accountId);
      setStored(undefined);
      setUrl('');
      setConfirmDelete(false);
      setNotice('Public profile removed.');
    } catch (error) {
      setNotice(safeError(error).message);
    } finally {
      setBusy(false);
    }
  };
  if (!cloudAvailable())
    return (
      <View style={[S.card, { width: '100%', maxWidth: 520 }]}>
        <Text style={S.h3}>Public profile link</Text>
        <Text style={[S.small, { color: C.gold }]}>
          Hosted public profiles are not configured in this build yet. Image sharing above is local
          and already available.
        </Text>
      </View>
    );
  return (
    <View style={[S.card, { width: '100%', maxWidth: 520 }]}>
      <Text style={S.h3}>Public profile link</Text>
      <Text style={S.body}>
        Publish a hosted page with only the fields you enable. Your sign-in data, inventory details,
        wishlist, and match reports are never included.
      </Text>
      <PrivacyRow label="Current rank" value={privacy.rank} onChange={setField('rank')} />
      <PrivacyRow label="Season record and win rate" value={privacy.season} onChange={setField('season')} />
      <PrivacyRow label="Peak rank" value={privacy.peak} onChange={setField('peak')} />
      <PrivacyRow label="Account level" value={privacy.level} onChange={setField('level')} />
      <PrivacyRow label="Recent match results" value={privacy.matches} onChange={setField('matches')} />
      <PrivacyRow label="Equipped collection" value={privacy.collection} onChange={setField('collection')} />
      <PrivacyRow label="Premier team standing" value={privacy.premier} onChange={setField('premier')} />
      {url ? (
        <Text selectable style={[S.small, { color: C.accent }]}>
          {url}
        </Text>
      ) : null}
      {notice ? (
        <Text accessibilityRole="alert" style={[S.small, { color: notice.includes('removed') || notice.includes('updated') || notice.includes('published') ? C.mint : C.gold }]}>
          {notice}
        </Text>
      ) : null}
      <Button
        title={busy ? 'Publishing...' : stored ? 'Update public profile' : 'Publish public profile'}
        icon="link"
        disabled={busy || model.active?.demo}
        onPress={() => void publish()}
      />
      {stored && url ? (
        <Button
          title="Share public link"
          secondary
          icon="share-2"
          disabled={busy}
          onPress={() => {
            if (Platform.OS !== 'web') void Share.share({ message: url, title: 'Public VALORANT profile' }).catch(() => {});
          }}
        />
      ) : null}
      {stored ? (
        confirmDelete ? (
          <>
            <Text style={[S.body, { color: C.danger }]}>Remove the hosted public profile?</Text>
            <Button title="Confirm remove public profile" disabled={busy} onPress={() => void remove()} />
            <Button title="Cancel remove" secondary disabled={busy} onPress={() => setConfirmDelete(false)} />
          </>
        ) : (
          <Button title="Remove public profile" secondary icon="trash-2" disabled={busy} onPress={() => setConfirmDelete(true)} />
        )
      ) : null}
    </View>
  );
}

export function ShareProfileButton({ model }: { model: AppModel }) {
  const { C } = useTheme();
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState('');
  const shot = useRef<any>(null);
  const window = useWindowDimensions();
  const width = Math.min(360, Math.max(280, window.width - 32));
  const supported = Platform.OS === 'web' || Platform.OS === 'ios' || Platform.OS === 'android';
  if (!supported) return null;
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
      const name = `outpost-${model.active?.gameName ?? 'profile'}-card.png`.replace(/[^\w.-]+/g, '-');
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
          dialogTitle: 'Share your VALORANT profile',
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
        accessibilityLabel="Share profile card"
        testID="share-profile"
        onPress={() => {
          setMessage('');
          setOpen(true);
        }}
        style={({ pressed }) => ({
          position: 'absolute',
          top: 2,
          left: 2,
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
          <ModalHeader title="Share profile" closeLabel="Close share profile" onClose={() => !busy && setOpen(false)} />
          <ScrollView contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 16, gap: 18 }}>
            <ViewShot ref={shot} options={{ format: 'png', quality: 1 }} style={{ borderRadius: 24 }}>
              <ShareCardCanvas model={model} width={width} />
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
            <PublicProfileSection model={model} />
          </ScrollView>
        </ModalPage>
      </Modal>
    </>
  );
}
