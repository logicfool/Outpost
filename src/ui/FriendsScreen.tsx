import { ChatConnectionNotice } from './ChatConnectionNotice';
import { useFriendPortraits } from '../state/useFriendPortraits';
import { useNavInset } from './NavInsets';
import React, { memo, useCallback, useEffect, useMemo, useState, useDeferredValue } from 'react';
import {
  Animated,
  Platform,
  View,
  Text,
  Pressable,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AppModel } from '../state/useApp';
import type { Friend } from '../core/chatTypes';
import type { Catalog } from '../core/types';
import type { Navigate } from './explorerTypes';
import { friendSections, friendStatus } from '../core/friends';
import { ownLiveProgress, progressLabel } from '../core/liveProgress';
import { invitablePresence } from '../core/party';
import { playerLabel } from '../core/playerNames';
import { Image } from './CachedImage';
import { PlayerAvatar } from './PlayerAvatar';
import { ListGroup, ListRow, SearchInput } from './components';
import {
  PartyInviteButton,
  usePartyInviteActions,
  type PartyInviteController,
} from './PartyInvite';
import { useTheme, useThemedStyles, type Palette } from './theme';
import { TabHeader, useScrollHeader } from './ScrollHeader';

const FriendRow = memo(function FriendRow({
  friend,
  catalog,
  connected,
  model,
  invites,
  onOpen,
  onChat,
  now,
  first,
  last,
  partyBefore = false,
  partyAfter = false,
}: {
  now: number;
  friend: Friend;
  catalog: Catalog;
  connected: boolean;
  model: AppModel;
  invites: PartyInviteController;
  onOpen(friend: Friend): void;
  onChat(subject: string): void;
  first: boolean;
  last: boolean;
  partyBefore?: boolean;
  partyAfter?: boolean;
}) {
  const { C, S } = useTheme(),
    styles = useThemedStyles(makeStyles);
  const { width } = useWindowDimensions();
  const compact = width <= 340;
  const rank = friend.tier !== undefined ? catalog.tiers[String(friend.tier)] : undefined;
  const state = !connected
    ? 'unknown'
    : friend.presence === 'offline'
      ? 'offline'
      : friend.presence === 'away'
        ? 'away'
        : 'online';
  return (
    <View
      style={[
        styles.row,
        styles.cell,
        compact && { gap: 8, paddingHorizontal: 10 },
        first && styles.cellFirst,
        last && styles.cellLast,
      ]}
    >
      {(partyBefore || partyAfter) && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 0,
            top: partyBefore ? -1 : 6,
            bottom: partyAfter ? -1 : 6,
            width: 3,
            backgroundColor: C.accent,
            borderTopLeftRadius: partyBefore ? 0 : 2,
            borderBottomLeftRadius: partyAfter ? 0 : 2,
          }}
        />
      )}
      <Pressable
        style={[styles.person, compact && { gap: 8 }]}
        accessibilityRole="button"
        accessibilityLabel={`View ${playerLabel(friend)} profile`}
        disabled={!connected || !!friend.hidden}
        onPress={() => onOpen(friend)}
      >
        <PlayerAvatar
          card={friend.card}
          catalog={catalog}
          status={state}
          size={compact ? 36 : 40}
          presenceRing="#1C1C1E"
        />
        <View style={styles.identity}>
          <Text style={S.h3} numberOfLines={1}>
            {playerLabel(friend)}
            {friend.tag ? (
              <Text style={{ fontWeight: '400', color: C.subtle }}> #{friend.tag}</Text>
            ) : null}
          </Text>
          <Text
            style={[
              S.small,
              {
                color:
                  connected && ['in_game', 'agent_select', 'queue'].includes(friend.presence)
                    ? C.ink
                    : C.muted,
              },
            ]}
            numberOfLines={2}
          >
            {friendStatus(friend, connected, now)}
          </Text>
        </View>
        {rank?.image && (
          <Image
            source={{ uri: rank.image }}
            transition={0}
            contentFit="contain"
            style={[styles.rank, compact && { width: 22, height: 26 }]}
            accessibilityLabel={`${rank.name}${!connected ? ' (last reported)' : ''}`}
          />
        )}
      </Pressable>
      {connected && friend.presenceSource === 'valorant' && invitablePresence(friend.presence) ? (
        <PartyInviteButton
          model={model}
          player={friend}
          invites={invites}
          compact
          showError={false}
        />
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Chat with ${playerLabel(friend)}`}
        onPress={() => onChat(friend.subject)}
        style={[styles.chat, compact && { width: 36 }]}
        hitSlop={3}
      >
        <Feather name="message-circle" size={19} color={C.muted} />
      </Pressable>
    </View>
  );
});
const friendKey = (friend: Friend) => friend.subject;
export function FriendsScreen({ model, onNavigate }: { model: AppModel; onNavigate: Navigate }) {
  const { C, S } = useTheme(),
    styles = useThemedStyles(makeStyles);
  const navInset = useNavInset();
  const scrollHeader = useScrollHeader();
  const portraits = useFriendPortraits(model);
  const partyInvites = usePartyInviteActions(model);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const [query, setQuery] = useState(''),
    search = useDeferredValue(query);
  const connected = model.chat.status === 'ready',
    busy = ['connecting', 'authenticating'].includes(model.chat.status);
  const sections = useMemo(
    () => friendSections(model.chat.friends, model.savedConversations, connected, search),
    [model.chat.friends, model.savedConversations, connected, search],
  );
  const onOpen = useCallback(
    (friend: Friend) => onNavigate({ type: 'player', player: friend }),
    [onNavigate],
  );
  const onChat = useCallback(
    (subject: string) => onNavigate({ type: 'chat', subject }),
    [onNavigate],
  );
  const renderItem = useCallback(
    ({ item, index, section }: { item: Friend; index: number; section: { data: Friend[] } }) => {
      const before = index > 0 ? section.data[index - 1] : undefined,
        after = index < section.data.length - 1 ? section.data[index + 1] : undefined;
      return (
        <FriendRow
          friend={item}
          catalog={model.catalog}
          connected={connected}
          model={model}
          invites={partyInvites}
          now={now}
          first={index === 0}
          last={index === section.data.length - 1}
          partyBefore={!!item.partyId && before?.partyId === item.partyId}
          partyAfter={!!item.partyId && after?.partyId === item.partyId}
          onOpen={onOpen}
          onChat={onChat}
        />
      );
    },
    [model, model.catalog, connected, partyInvites, onOpen, onChat, now],
  );
  const ownCard =
    model.snapshot?.loadout.status === 'ready'
      ? model.snapshot.loadout.data.card
      : model.observedIdentity?.player.card;
  const rank = model.snapshot?.rank.status === 'ready' ? model.snapshot.rank.data : undefined;
  const game =
    model.snapshot?.liveGame.status === 'ready' ? model.snapshot.liveGame.data : undefined;
  const self = model.chat.selfPresence,
    selfFresh = connected && !!self?.updatedAt && now - self.updatedAt <= 180000;
  const reported = progressLabel(ownLiveProgress(game, self, connected, now), now);
  const ownStatus = selfFresh
    ? friendStatus(self!, connected, now)
    : reported
      ? reported
      : game?.observedAt && Date.now() - game.observedAt > 120000
        ? 'Status last checked earlier'
        : game?.state === 'in_game'
          ? `In game${game.map ? ' · ' + game.map : ''}`
          : game?.state === 'agent_select'
            ? 'Agent select'
            : 'Your account';
  const searchField = (
    <SearchInput
      value={query}
      onChangeText={setQuery}
      accessibilityLabel="Search friends directory"
      placeholder="Find a friend"
    />
  );
  return (
    <View style={{ flex: 1 }}>
      <Animated.SectionList
        {...scrollHeader}
        onViewableItemsChanged={portraits.onViewableItemsChanged}
        viewabilityConfig={portraits.viewabilityConfig}
        sections={sections}
        keyExtractor={friendKey}
        renderItem={renderItem}
        initialNumToRender={10}
        maxToRenderPerBatch={8}
        updateCellsBatchingPeriod={32}
        windowSize={5}
        stickySectionHeadersEnabled={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: 24 + navInset + (Platform.OS === 'ios' ? 62 : 0) },
        ]}
        renderSectionHeader={({ section }) => (
          <Text style={styles.section}>
            {section.title} {section.data.length}
          </Text>
        )}
        ListHeaderComponent={
          <View style={{ gap: 14 }}>
            <TabHeader title="Friends" />
            <ListGroup>
              <ListRow
                icon="users"
                title="Party"
                subtitle="Queue, invites and party code"
                label="Open your party"
                onPress={() => onNavigate({ type: 'party' })}
              />
              <ListRow
                icon="user-plus"
                title="Friend requests"
                value={String(
                  (model.chat.friendRequests ?? []).filter((r) => r.direction === 'incoming')
                    .length,
                )}
                label={`Friend requests (${(model.chat.friendRequests ?? []).filter((r) => r.direction === 'incoming').length})`}
                onPress={() => onNavigate({ type: 'friend-requests' })}
                last
              />
            </ListGroup>
            {searchField}
            <ChatConnectionNotice chat={model.chat} />
            {partyInvites.error ? (
              <Text accessibilityRole="alert" style={[S.small, { color: C.gold }]}>
                {partyInvites.error}
              </Text>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <Text style={[S.body, { paddingVertical: 24, textAlign: 'center' }]}>
            {search
              ? 'No matching friends.'
              : connected
                ? 'No friends available from Riot.'
                : model.historyLoading
                  ? 'Loading saved friends...'
                  : busy
                    ? 'Connecting to chat...'
                    : 'Friends will appear when the connection returns.'}
          </Text>
        }
      />
    </View>
  );
}
const makeStyles = (C: Palette) =>
  StyleSheet.create({
    content: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 24 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: C.surface,
      borderRadius: 18,
      paddingHorizontal: 14,
      paddingVertical: 10,
      marginBottom: 8,
      minHeight: 64,
    },
    cell: {
      borderRadius: 0,
      marginBottom: 0,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: C.border,
    },
    cellFirst: { borderTopLeftRadius: 18, borderTopRightRadius: 18 },
    cellLast: {
      borderBottomLeftRadius: 18,
      borderBottomRightRadius: 18,
      borderBottomWidth: 0,
    },
    person: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 },
    identity: { flex: 1, minWidth: 0, gap: 5 },
    rank: { width: 27, height: 32, flexShrink: 0 },
    chat: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    section: {
      color: C.subtle,
      fontWeight: '600',
      fontSize: 12,
      letterSpacing: 0.6,
      paddingTop: 22,
      paddingBottom: 8,
      textTransform: 'uppercase',
    },
  });
