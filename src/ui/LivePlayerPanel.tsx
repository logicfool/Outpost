import { liveLoadoutRows, liveLoadoutCategories } from '../core/liveLoadoutView';
import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, RefreshControl, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AppModel } from '../state/useApp';
import type { MatchSummary } from '../core/types';
import type { Navigate } from './explorerTypes';
import type { LiveViewState } from '../core/livePresentation';
import { liveRank } from '../core/livePresentation';
import { hydrateItem } from '../core/catalog';
import { playerLabel } from '../core/playerNames';
import { mergeMatchSummaries } from '../core/matchArchive';
import { performanceSummary } from '../core/performance';
import { safeError } from '../core/validation';
import { useLiveRanks, useLiveLoadout } from '../state/useLiveMatchData';
import { useLivePolling } from '../state/useLivePolling';
import { useMatchPreviews } from '../state/useMatchPreviews';
import { Button, Empty, ModalHeader, ModalPage, Resource, SearchInput, Tabs } from './components';
import { PerformanceCard } from './PerformanceCard';
import { RankComparisonCard } from './RankCard';
import { Skeleton } from './Skeleton';
import { Image } from './CachedImage';
import { FriendActions } from './FriendActions';
import { PartyInviteButton, usePartyInviteActions } from './PartyInvite';
import { LiveWeaponRow } from './LiveWeaponRow';
import { useTheme } from './theme';

const recentCompetitive = (rows: readonly MatchSummary[]) =>
  rows.filter((match) => match.queue === 'competitive').slice(0, 5);

function useRecentCompetitive(
  model: AppModel,
  player?: import('../core/playerTypes').LivePlayer,
) {
  const key = `${model.active?.puuid ?? ''}:${player?.subject ?? ''}`,
    subject = player?.subject,
    previews = useMatchPreviews(model, subject);
  const [version, setVersion] = useState(0);
  const [state, setState] = useState<{
    key: string;
    matches: MatchSummary[];
    loading: boolean;
    error?: string;
  }>({ key, matches: [], loading: false });
  useEffect(() => {
    let alive = true;
    if (!player || !subject) {
      setState({ key, matches: [], loading: false });
      return;
    }
    setState({ key, matches: [], loading: true });
    void (async () => {
      let cached: MatchSummary[] = [];
      if (model.active?.demo) {
        const profile = await model.playerProfile(player).catch(() => undefined);
        if (profile?.matches.status === 'ready') cached = profile.matches.data;
      } else {
        const local = await model.cachedPlayerProfile(player).catch(() => null);
        if (local?.matches.status === 'ready') cached = local.matches.data;
      }
      const localMatches = recentCompetitive(cached);
      if (alive) setState({ key, matches: localMatches, loading: true });
      let fresh: MatchSummary[] = [],
        error: string | undefined;
      if (!model.active?.demo) {
        try {
          fresh = await model.playerMatches(subject, 0);
        } catch (reason) {
          error = safeError(reason).message;
        }
      }
      const matches = recentCompetitive(mergeMatchSummaries(cached, fresh));
      if (alive) setState({ key, matches, loading: false, error });
    })();
    return () => {
      alive = false;
    };
  }, [key, subject, model.active?.demo, model.cachedPlayerProfile, model.playerMatches, model.playerProfile, version]);
  const matches = state.key === key ? state.matches : [],
    ids = matches.map((match) => match.id).join('|');
  useEffect(() => {
    if (ids) previews.preload(ids.split('|'));
  }, [ids, previews.preload]);
  const rows = useMemo(
    () => matches.map((summary) => ({ summary, detail: previews.details[summary.id] })),
    [matches, previews.details],
  );
  const performance = useMemo(
    () => (subject ? performanceSummary(rows, subject) : undefined),
    [rows, subject],
  );
  return {
    matches,
    performance,
    loading: state.key === key && state.loading,
    error: state.key === key ? state.error : undefined,
    detailLoading:
      !previews.issue && matches.some((match) => !previews.details[match.id] && !match.preview),
    detailError: previews.issue?.message,
    refresh: () => setVersion((value) => value + 1),
  };
}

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
    players = valid ? (game.players ?? []) : [];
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
  const recent = useRecentCompetitive(model, allowSwitch ? undefined : player);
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
    recent.refresh();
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
                      <Text style={S.h2} numberOfLines={2}>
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
                {!allowSwitch ? (
                  recent.performance?.games ? (
                    <PerformanceCard
                      performance={recent.performance}
                      title={
                        recent.detailLoading
                          ? `Loading last ${recent.matches.length} competitive match${recent.matches.length === 1 ? '' : 'es'}`
                          : `Last ${recent.matches.length} competitive match${recent.matches.length === 1 ? '' : 'es'}`
                      }
                    />
                  ) : recent.loading || recent.detailLoading ? (
                    <View
                      testID="recent-competitive-loading"
                      style={[S.card, { padding: 14, gap: 4 }]}
                    >
                      <Text style={[S.small, { fontSize: 10, letterSpacing: 0.8 }]}>
                        RECENT COMPETITIVE
                      </Text>
                      <Text style={S.body}>Loading recent competitive performance...</Text>
                    </View>
                  ) : (
                    <View
                      testID="recent-competitive-empty"
                      style={[S.card, { padding: 14, gap: 4 }]}
                    >
                      <Text style={[S.small, { fontSize: 10, letterSpacing: 0.8 }]}>
                        RECENT COMPETITIVE
                      </Text>
                      <Text style={S.small}>
                        {recent.error ||
                          recent.detailError ||
                          'No recent competitive matches are available.'}
                      </Text>
                    </View>
                  )
                ) : null}
                {!allowSwitch && (
                  <Button
                    title="Full match history"
                    secondary
                    icon="clock"
                    onPress={() => onNavigate({ type: 'player', player })}
                  />
                )}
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
