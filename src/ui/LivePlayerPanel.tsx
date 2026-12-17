import { liveLoadoutRows, liveLoadoutCategories } from '../core/liveLoadoutView';
import React, { useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AppModel } from '../state/useApp';
import type { Navigate } from './explorerTypes';
import type { LiveViewState } from '../core/livePresentation';
import { liveRank } from '../core/livePresentation';
import { hydrateItem } from '../core/catalog';
import { playerLabel } from '../core/playerNames';
import { useLiveRanks, useLiveLoadout } from '../state/useLiveMatchData';
import { useLivePolling } from '../state/useLivePolling';
import { Empty, ModalHeader, ModalPage, Resource, SearchInput, Tabs } from './components';
import { RankComparisonCard } from './RankCard';
import { Skeleton } from './Skeleton';
import { Image } from './CachedImage';
import { FriendActions } from './FriendActions';
import { PartyInviteButton, usePartyInviteActions } from './PartyInvite';
import { LiveWeaponRow } from './LiveWeaponRow';
import { useTheme } from './theme';

export function LivePlayerPanel({
  model,
  matchId,
  subject,
  view,
  onBack,
  onNavigate,
  allowSwitch = false,
}: {
  model: AppModel;
  matchId: string;
  subject?: string;
  view: LiveViewState;
  onBack(): void;
  onNavigate: Navigate;
  allowSwitch?: boolean;
}) {
  const { C, S } = useTheme(),
    [selected, setSelected] = useState(
      subject ?? (allowSwitch ? view.loadoutSubject : undefined) ?? model.active?.puuid,
    ),
    polling = useLivePolling(model);
  const game =
    model.snapshot?.liveGame.status === 'ready' ? model.snapshot.liveGame.data : undefined;
  const valid =
      view.accountId === model.active?.puuid &&
      view.matchId === matchId &&
      game?.matchId === matchId &&
      ['in_game', 'agent_select'].includes(game.state),
    players = valid ? (game.players ?? []).filter((p) => !p.hidden) : [];
  const player = players.find((p) => p.subject === selected),
    rankState = useLiveRanks(model, player ? [player] : [], view, true),
    loadout = useLiveLoadout(model, matchId, view, !!player);
  const partyInvites = usePartyInviteActions(model);
  const rank = player ? rankState.ranks[player.subject] : undefined,
    current = player ? liveRank(player, rank, model.catalog) : undefined;
  const card = player?.card ? hydrateItem(model.catalog, player.card) : undefined,
    cover = card?.wideArt ?? card?.wallpaper ?? card?.image;
  const equipment =
    player && loadout.data?.status === 'ready'
      ? loadout.data.data.players.find((p) => p.subject === player.subject)
      : undefined;
  const [category, setCategory] = useState('All'),
    [query, setQuery] = useState('');
  const categories = liveLoadoutCategories(equipment?.weapons ?? [], model.catalog),
    activeCategory = categories.includes(category) ? category : 'All';
  const visibleWeapons = liveLoadoutRows(
    equipment?.weapons ?? [],
    model.catalog,
    activeCategory,
    query,
  );
  const label = player ? playerLabel(player, model.active?.puuid) : 'Player details';
  const refresh = () => {
    polling.refresh();
    rankState.refresh();
    loadout.refresh();
  };
  return (
    <ModalPage>
      <ModalHeader
        title={allowSwitch ? 'Match skins' : label}
        closeLabel={allowSwitch ? 'Back from match skins' : 'Back from player profile'}
        onClose={onBack}
      />
      <FlatList
        data={visibleWeapons}
        keyExtractor={(w) => w.weaponId}
        initialNumToRender={7}
        maxToRenderPerBatch={6}
        windowSize={5}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[S.content, { gap: 0 }]}
        refreshControl={
          <RefreshControl
            refreshing={polling.refreshing}
            onRefresh={refresh}
            tintColor={C.accent}
          />
        }
        ListHeaderComponent={
          <View style={{ gap: 13, paddingBottom: 10 }}>
            {allowSwitch && players.length > 0 && (
              <Tabs
                value={selected ?? ''}
                onChange={(id) => {
                  view.loadoutSubject = id;
                  setSelected(id);
                  setCategory('All');
                  setQuery('');
                }}
                items={players.map((p) => ({
                  id: p.subject,
                  label: playerLabel(p, model.active?.puuid),
                }))}
              />
            )}
            {!valid ? (
              <Empty
                title="This match is no longer current"
                detail="Return to Live match to see the current roster."
                icon="clock"
              />
            ) : !player ? (
              <Empty
                title="Player unavailable"
                detail="This player is no longer visible in the current roster."
                icon="lock"
              />
            ) : (
              <>
                <View
                  style={{
                    width: '100%',
                    backgroundColor: C.surface,
                    borderRadius: 18,
                    borderWidth: 1,
                    borderColor: C.border,
                    overflow: 'hidden',
                  }}
                >
                  <View
                    testID="live-player-cover"
                    style={{
                      width: '100%',
                      aspectRatio: 3.1,
                      backgroundColor: C.raised,
                      overflow: 'hidden',
                    }}
                  >
                    {cover ? (
                      <Image
                        source={{ uri: cover }}
                        contentFit="cover"
                        style={{ width: '100%', height: '100%' }}
                      />
                    ) : (
                      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                        <Feather name="image" color={C.subtle} size={26} />
                      </View>
                    )}
                  </View>
                  <View
                    style={{ padding: 14, flexDirection: 'row', gap: 12, alignItems: 'center' }}
                  >
                    {player.agentImage && (
                      <View
                        style={{
                          width: 44,
                          height: 44,
                          borderRadius: 11,
                          backgroundColor: C.raised,
                          overflow: 'hidden',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Image
                          source={{ uri: player.agentImage }}
                          contentFit="cover"
                          style={{ width: 44, height: 44 }}
                        />
                      </View>
                    )}
                    <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                      <Text style={S.h2} numberOfLines={1}>
                        {label}
                        {player.tag && player.subject !== model.active?.puuid ? (
                          <Text style={{ color: C.muted, fontSize: 16, fontWeight: '500' }}>
                            {' '}
                            #{player.tag}
                          </Text>
                        ) : null}
                      </Text>
                      <Text style={[S.small, { fontVariant: ['tabular-nums'] }]} numberOfLines={1}>
                        {[
                          player.agent,
                          player.level != null && !player.hideLevel
                            ? `Level ${player.level}`
                            : undefined,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="View full player profile"
                      onPress={() => onNavigate({ type: 'player', player })}
                      style={({ pressed }) => ({
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                        minHeight: 36,
                        paddingHorizontal: 11,
                        borderRadius: 999,
                        backgroundColor: C.raised,
                        borderWidth: 1,
                        borderColor: C.border,
                        opacity: pressed ? 0.75 : 1,
                      })}
                    >
                      <Text style={[S.small, { color: C.ink, fontWeight: '600' }]}>Profile</Text>
                      <Feather name="chevron-right" color={C.subtle} size={14} />
                    </Pressable>
                  </View>
                </View>
                <RankComparisonCard
                  iconSize={52}
                  left={{
                    label: current!.label,
                    name:
                      rankState.loading && current!.name === 'Unavailable'
                        ? 'Loading...'
                        : current!.name,
                    image: current!.image,
                    detail: current!.rr != null ? `${current!.rr} RR` : undefined,
                    loading: rankState.loading && !current!.image,
                    testID: 'live-player-rank',
                    fallbackIcon: 'award',
                  }}
                  right={{
                    label: 'Peak',
                    name:
                      rankState.loading && !rank?.peak?.name
                        ? 'Loading...'
                        : (rank?.peak?.name ?? 'Unavailable'),
                    image: rank?.peak?.image,
                    detail: rank?.peak?.seasonName,
                    loading: rankState.loading && !rank?.peak?.image,
                    fallbackIcon: 'trending-up',
                  }}
                  footerAction={{
                    label: 'Career summary',
                    accessibilityLabel: 'View career summary',
                    disabled: !rank,
                    onPress: () =>
                      rank &&
                      onNavigate({
                        type: 'career',
                        rank,
                        own: player.subject === model.active?.puuid,
                      }),
                  }}
                />
                {player.subject !== model.active?.puuid && !player.hidden ? (
                  <View style={[S.card, { padding: 14, gap: 10 }]}>
                    <FriendActions model={model} player={player} />
                    <PartyInviteButton model={model} player={player} invites={partyInvites} />
                  </View>
                ) : null}
                <View style={S.between}>
                  <Text style={S.h2}>Loadout</Text>
                  <Text style={[S.small, { fontVariant: ['tabular-nums'] }]}>
                    {equipment ? `${equipment.weapons.length} slots` : ''}
                  </Text>
                </View>
                <Text style={S.small}>Equipped skins and buddies for this match.</Text>
                {!!equipment?.weapons.length && (
                  <>
                    <SearchInput
                      accessibilityLabel="Search match loadout"
                      value={query}
                      onChangeText={setQuery}
                      placeholder="Find a weapon, skin or buddy"
                    />
                    <Tabs
                      value={activeCategory}
                      onChange={setCategory}
                      items={categories.map((id) => ({ id, label: id }))}
                    />
                  </>
                )}
                {(loadout.data?.status === 'error' ||
                  (loadout.data?.status === 'ready' && loadout.data.warning)) && (
                  <Resource title="Match loadout" section={loadout.data}>
                    {() => null}
                  </Resource>
                )}
              </>
            )}
          </View>
        }
        renderItem={({ item, index }) => (
          <View
            style={{
              backgroundColor: C.surface,
              borderLeftWidth: 1,
              borderRightWidth: 1,
              borderTopWidth: index === 0 ? 1 : 0,
              borderBottomWidth: index === visibleWeapons.length - 1 ? 1 : 0,
              borderColor: C.border,
              borderTopLeftRadius: index === 0 ? 18 : 0,
              borderTopRightRadius: index === 0 ? 18 : 0,
              borderBottomLeftRadius: index === visibleWeapons.length - 1 ? 18 : 0,
              borderBottomRightRadius: index === visibleWeapons.length - 1 ? 18 : 0,
              overflow: 'hidden',
            }}
          >
            <LiveWeaponRow
              weapon={item}
              catalog={model.catalog}
              last={index === visibleWeapons.length - 1}
              onItem={(item) => onNavigate({ type: 'item', item })}
            />
          </View>
        )}
        ListEmptyComponent={
          valid && player ? (
            loadout.busy || !loadout.data ? (
              <Skeleton kind="loadout" count={4} label="Loading match skins" />
            ) : loadout.data.status === 'ready' ? (
              <Empty
                title={equipment?.weapons.length ? 'No matching equipment' : 'Loadout unavailable'}
                detail={
                  equipment?.weapons.length
                    ? 'Try another category or search.'
                    : 'Riot did not return equipped cosmetics for this player.'
                }
                icon="crosshair"
              />
            ) : null
          ) : null
        }
      />
    </ModalPage>
  );
}
