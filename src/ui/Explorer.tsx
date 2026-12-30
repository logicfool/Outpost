import { hydrateMatchSummary } from '../core/maps';
import { FriendActions } from './FriendActions';
import { FriendRequestsPanel } from './FriendRequestsPanel';
import { ChatsPanel } from './ChatsPanel';
import { BrowseMemory } from '../core/browseMemory';
import { ChatDirectoryMemory } from '../core/chatDirectory';
import { MarketHistoryPanel } from './MarketHistoryPanel';
import { LiveMatchPanel } from './LiveMatchPanel';
import { LivePlayerPanel } from './LivePlayerPanel';
import { LiveMatchMemory } from '../core/livePresentation';
import { AimPanel } from './AimPanel';
import { IdentityPanel } from './IdentityPanel';
import { Bone, Skeleton, SkeletonGroup } from './Skeleton';
import { BuddiesPanel } from './BuddiesPanel';
import { CollectionBrowser, CollectionValuePanel, EquippedPanel } from './CollectionHub';
import { RoundPanel } from './RoundPanel';
import { LiveEquipmentPanel } from './LiveEquipmentPanel';
import { ownLiveProgress, progressLabel } from '../core/liveProgress';
import { performanceSummary, performanceTrend } from '../core/performance';
import { invitablePresence } from '../core/party';
import { BundlePanel } from './BundlePanel';
import { ItemModal } from './screens';
import { useMatchPreviews, useReplayDownloads } from '../state/useMatchPreviews';
import { ChatPanel } from './ChatPanel';
import { ChatSettings } from './ChatSettings';
import { PlayerAvatar } from './PlayerAvatar';
import { PresetsPanel } from './PresetsPanel';
import { PartyPanel } from './PartyPanel';
import { PremierPanel } from './PremierPanel';
import { MailboxPanel } from './MailboxPanel';
import { EsportsPanel } from './EsportsPanel';
import { PartyInviteButton, usePartyInviteActions } from './PartyInvite';
import { ComparisonCard } from './ComparisonCard';
import { PerformanceCard } from './PerformanceCard';
import { TrendCard } from './TrendCard';
import { RankHistoryPanel } from './RankHistoryPanel';
import { RankedRewindPanel } from './RankedRewindPanel';
import { AgentsPanel } from './AgentsPanel';
import { MapsPanel } from './MapsPanel';
import { WeaponsPanel } from './WeaponsPanel';
import {
  MatchFilterBar,
  applyMatchFilter,
  activeFilterCount,
  matchFilterOptions,
  reconcileFilter,
  EMPTY_FILTER,
  type MatchFilter,
} from './MatchFilters';
import { SpraysPanel } from './SpraysPanel';
import { MissionsPanel } from './MissionsPanel';
import { Image } from './CachedImage';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AppModel } from '../state/useApp';
import type { ExplorerRoute, Navigate } from './explorerTypes';
import type { PlayerProfile, PlayerRef } from '../core/playerTypes';
import type { CatalogItem, Loadout, MatchDetail, MatchSummary, Ranked } from '../core/types';
import type { Friend } from '../core/chatTypes';
import { safeError } from '../core/validation';
import { queueName } from '../core/normalize';
import { useLivePolling } from '../state/useLivePolling';
import {
  Button,
  Badge,
  Empty,
  IconButton,
  ItemArt,
  ModalHeader,
  ModalPage,
  ProgressBar,
  Resource,
  SectionHeader,
  Tabs,
} from './components';
import { CareerModal, HistoryRow, MatchCard, MatchReport } from './screens';
import { playerLabel , hasPlayerName } from '../core/playerNames';
import { PlayerCover } from './profileViews';
import { RankComparisonCard } from './RankCard';
import { useTheme, type Palette } from './theme';

type PanelProps = { model: AppModel; onNavigate: Navigate; onBack(): void };
const time = (at: number) =>
  new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const statusName: Record<Friend['presence'], string> = {
  in_game: 'In game',
  agent_select: 'Agent select',
  queue: 'In queue',
  replay: 'Watching a replay',
  online: 'Online',
  away: 'Away',
  offline: 'Offline',
};
function RankSummary({ rank, onCareer }: { rank: Ranked; onCareer(): void }) {
  const { C, S } = useTheme();
  const hasStats = rank.wins !== null || rank.games !== null;
  return (
    <RankComparisonCard
      title="Rank"
      actionLabel="Career & acts"
      accessibilityLabel="View career summary"
      onPress={onCareer}
      note={rank.note}
      left={{
        label: rank.currentSeason ? 'CURRENT' : 'LAST REPORTED',
        name: rank.name,
        image: rank.image,
        detail: rank.rr === null ? 'Unranked' : `${rank.rr} RR`,
        progress: rank.rr !== null ? { value: rank.rr, max: 100 } : undefined,
        fallbackIcon: 'award',
      }}
      right={{
        label: 'PEAK',
        name: rank.peak?.name ?? 'Unavailable',
        image: rank.peak?.image,
        detail: rank.peak?.seasonName,
        fallbackIcon: 'trending-up',
      }}
      footer={
        hasStats ? (
          <View style={{ borderTopWidth: 1, borderTopColor: C.border, paddingTop: 10 }}>
            <Text style={[S.small, { color: C.muted, fontVariant: ['tabular-nums'] }]}>
              {rank.wins ?? '-'} {rank.wins === 1 ? 'win' : 'wins'} · {rank.games ?? '-'} {rank.games === 1 ? 'game' : 'games'}
              {rank.wins !== null && rank.games
                ? ` · ${((100 * rank.wins) / rank.games).toFixed(1)}% win rate`
                : ''}
            </Text>
          </View>
        ) : undefined
      }
    />
  );
}
function PlayerPanel({ model, player, onBack, onNavigate }: PanelProps & { player: PlayerRef }) {
  const { C, S, isDark } = useTheme();

  const [data, setData] = useState<PlayerProfile | null>(null),
    [error, setError] = useState<string | null>(null),
    [version, setVersion] = useState(0);
  const [queue, setQueue] = useState<MatchFilter>(EMPTY_FILTER),
    [loading, setLoading] = useState(false),
    [checking, setChecking] = useState(true),
    [finished, setFinished] = useState(false);
  const previews = useMatchPreviews(model, player.subject),
    details = previews.details,
    replayDownloads = useReplayDownloads(model, player.subject);
  const partyInvites = usePartyInviteActions(model);
  const generation = useRef(0);
  useEffect(() => {
    const stamp = ++generation.current;
    setChecking(true);
    setError(null);
    setFinished(false);
    setLoading(false);
    setQueue(EMPTY_FILTER);
    let freshArrived = false;
    void model
      .cachedPlayerProfile(player)
      .then((value) => {
        if (value && generation.current === stamp && !freshArrived) setData(value);
      })
      .catch(() => {});
    model
      .playerProfile(player)
      .then((value) => {
        freshArrived = true;
        if (generation.current === stamp) setData(value);
      })
      .catch((e) => {
        if (generation.current === stamp) setError(safeError(e).message);
      })
      .finally(() => {
        if (generation.current === stamp) setChecking(false);
      });
    return () => {
      generation.current++;
    };
  }, [player.subject, version, model.playerProfile]);
  const friend =
    model.chat.status === 'ready'
      ? model.chat.friends.find((f) => f.subject === player.subject)
      : undefined;
  const live =
    model.snapshot?.liveGame.status === 'ready' ? model.snapshot.liveGame.data : undefined;
  const liveParticipant =
    !!live?.matchId && !!live.players?.some((p) => p.subject === player.subject);
  const matches = useMemo(
    () =>
      (data?.matches.status === 'ready' ? data.matches.data : []).map((row) =>
        hydrateMatchSummary(model.catalog, row),
      ),
    [data?.matches, model.catalog.maps],
  );
  useEffect(() => {
    if (matches.length) previews.preload(matches.slice(0, 8).map((match) => match.id));
  }, [matches, previews.preload]);
  const more = async () => {
    if (loading) return;
    const stamp = generation.current;
    setLoading(true);
    try {
      const next = await model.playerMatches(player.subject, matches.length);
      if (generation.current !== stamp) return;
      setFinished(!next.length);
      setData((old) =>
        old
          ? {
              ...old,
              matches: {
                status: 'ready',
                data: [...new Map([...matches, ...next].map((m) => [m.id, m])).values()],
                fetchedAt: Date.now(),
              },
            }
          : old,
      );
    } catch (e) {
      if (generation.current === stamp) setError(safeError(e).message);
    } finally {
      if (generation.current === stamp) setLoading(false);
    }
  };
  const filterOptions = useMemo(() => matchFilterOptions(matches, details), [matches, details]);
  const active = useMemo(() => reconcileFilter(queue, filterOptions), [queue, filterOptions]);
  const shown = useMemo(
    () => applyMatchFilter(matches, active, details),
    [matches, active, details],
  );
  const performance = useMemo(
    () =>
      performanceSummary(
        shown.map((summary) => ({ summary, detail: details[summary.id] })),
        player.subject,
      ),
    [shown, details, player.subject],
  );
  const trend = useMemo(
    () =>
      performanceTrend(
        shown.map((summary) => ({ summary, detail: details[summary.id] })),
        player.subject,
      ),
    [shown, details, player.subject],
  );
  const comparisonPerformance = useMemo(
    () =>
      performanceSummary(
        matches.map((summary) => ({ summary, detail: details[summary.id] })),
        player.subject,
      ),
    [matches, details, player.subject],
  );
  const open = useCallback(
    (id: string) => onNavigate({ type: 'match', id, subject: player.subject }),
    [onNavigate, player.subject],
  );
  const render = useCallback(
    ({ item }: { item: MatchSummary }) => (
      <View style={{ marginBottom: 12 }}>
        <HistoryRow
          catalog={model.catalog}
          match={item}
          detail={details[item.id]}
          issue={previews.issue}
          replayState={replayDownloads.downloads[item.id]}
          rank={data?.rank.status === 'ready' ? data.rank.data : undefined}
          onDownload={() => void replayDownloads.download(item.id)}
          onOpen={open}
        />
      </View>
    ),
    [details, previews.issue, replayDownloads, open, model.catalog, data?.rank],
  );
  const resolved = data?.player ?? player;
  const headerTitle = playerLabel(resolved, model.active?.puuid);
  const canInteract =
    (!resolved.hidden && resolved.subject !== model.active?.puuid) || !!friend || liveParticipant;
  const presenceText = friend
    ? friend.presence === 'in_game'
      ? [friend.activity ?? 'In game', progressLabel(friend.progress), friend.map]
          .filter(Boolean)
          .join(' · ')
      : (friend.activity ?? friend.presence)
    : undefined;
  const inviteAvailable =
    !!liveParticipant ||
    (!!friend && invitablePresence(friend.presence)) ||
    (!friend &&
      !resolved.hidden &&
      resolved.subject !== model.active?.puuid &&
      hasPlayerName(resolved.name) &&
      !!resolved.tag?.trim());

  return (
    <ModalPage>
      <ModalHeader title={headerTitle} closeLabel="Back from player profile" onClose={onBack} />
      <FlatList
        refreshControl={
          <RefreshControl
            refreshing={checking && !!data}
            onRefresh={() => {
              if (!checking) setVersion((v) => v + 1);
            }}
            tintColor={C.accent}
          />
        }
        data={shown}
        keyExtractor={(m) => m.id}
        onViewableItemsChanged={previews.onViewableItemsChanged}
        viewabilityConfig={previews.viewabilityConfig}
        renderItem={render}
        initialNumToRender={6}
        maxToRenderPerBatch={6}
        windowSize={5}
        updateCellsBatchingPeriod={32}
        contentContainerStyle={[S.content, { gap: 0 }]}
        ListHeaderComponent={
          <View style={{ gap: 16, paddingBottom: 16 }}>
            <>
              {!data && !player.card && checking ? (
                <Skeleton kind="profile" label="Loading player profile" />
              ) : (
                <PlayerCover
                  player={resolved}
                  ownId={model.active?.puuid}
                  catalog={model.catalog}
                  note={
                    data?.identitySource === 'friend'
                      ? 'Identity from friend presence'
                      : 'Card and level last seen in a match'
                  }
                />
              )}
            </>
            {canInteract ? (
              <View style={[S.card, { padding: 14, gap: 10 }]}>
                {(friend || presenceText) && (
                  <View style={[S.between, { flexWrap: 'wrap', gap: 8 }]}>
                    {friend ? <FriendActions model={model} player={resolved} /> : <View />}
                    {presenceText ? (
                      <Text style={[S.small, { color: C.subtle, fontWeight: '600' }]}>
                        {presenceText}
                      </Text>
                    ) : null}
                  </View>
                )}
                {!friend && <FriendActions model={model} player={resolved} />}
                {inviteAvailable ? (
                  <PartyInviteButton model={model} player={resolved} invites={partyInvites} />
                ) : null}
                {liveParticipant && (
                  <Button
                    title="View match skins"
                    secondary
                    icon="crosshair"
                    onPress={() =>
                      onNavigate({
                        type: 'live-loadout',
                        matchId: live!.matchId!,
                        subject: player.subject,
                      })
                    }
                  />
                )}
              </View>
            ) : null}
            {error && !data ? (
              <Empty title="Profile unavailable" detail={error} icon="alert-circle" />
            ) : (
              <>
                {error && (
                  <Empty
                    title="Some profile data is unavailable"
                    detail={error}
                    icon="alert-circle"
                  />
                )}
                <Resource
                  title="Rank"
                  section={
                    checking &&
                    data?.rank.status === 'error' &&
                    data.rank.code === 'RANK_NOT_CACHED'
                      ? undefined
                      : data?.rank
                  }
                >
                  {(rank) => (
                    <RankSummary
                      rank={rank}
                      onCareer={() =>
                        onNavigate({
                          type: 'career',
                          rank,
                          own: player.subject === model.active?.puuid,
                        })
                      }
                    />
                  )}
                </Resource>
                <PerformanceCard
                  performance={performance}
                  title={
                    activeFilterCount(active)
                      ? `${performance.games} filtered ${performance.games === 1 ? 'match' : 'matches'}`
                      : undefined
                  }
                />
                <TrendCard trend={trend} />
                {player.subject !== model.active?.puuid && (
                  <ComparisonCard model={model} opponent={comparisonPerformance} />
                )}
                {player.subject !== model.active?.puuid && (
                  <SharedMatchesCard model={model} player={resolved} onNavigate={onNavigate} />
                )}
                <SectionHeader title="Match history" />
                {data?.matches.status === 'ready' ? (
                  <MatchFilterBar
                    matches={matches}
                    details={details}
                    value={active}
                    onChange={setQueue}
                  />
                ) : (
                  <Resource title="Match history" section={data?.matches}>
                    {() => null}
                  </Resource>
                )}
              </>
            )}
          </View>
        }
        ListEmptyComponent={
          data?.matches.status === 'ready' ? (
            <Empty
              title="No matches in this view"
              detail={activeFilterCount(active) ? 'Clear a filter to see more matches.' : undefined}
            />
          ) : null
        }
        ListFooterComponent={
          !!matches.length && !finished && matches.length < 1000 && !model.active?.demo ? (
            <View style={{ gap: 12 }}>
              {loading && <Skeleton kind="match" count={2} label="Loading older matches" />}
              <Button
                title="Load older matches"
                secondary
                disabled={loading}
                onPress={() => void more()}
              />
            </View>
          ) : null
        }
      />
    </ModalPage>
  );
}

function SharedMatchesCard({
  model,
  player,
  onNavigate,
}: {
  model: AppModel;
  player: PlayerRef;
  onNavigate: Navigate;
}) {
  const { C, S } = useTheme();
  const [state, setState] = useState<
    | { kind: 'idle' }
    | { kind: 'loading' }
    | { kind: 'ready'; rows: MatchSummary[] }
    | { kind: 'error'; message: string }
  >({ kind: 'idle' });
  const load = useCallback(async () => {
    if (state.kind === 'loading') return;
    setState({ kind: 'loading' });
    try {
      const rows = await model.sharedMatchesWith(player.subject);
      setState({ kind: 'ready', rows });
    } catch (e) {
      setState({ kind: 'error', message: safeError(e).message });
    }
  }, [state.kind, model, player.subject]);
  return (
    <View style={[S.card, { padding: 14, gap: 10 }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Matches together"
        onPress={() => void load()}
        style={[S.between, { minHeight: 32 }]}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Feather name="users" size={16} color={C.accent} />
          <Text style={[S.body, { fontWeight: '700' }]}>Matches together</Text>
        </View>
        {state.kind === 'loading' ? (
          <ActivityIndicator color={C.accent} />
        ) : (
          <Feather
            name={state.kind === 'ready' ? 'chevron-up' : 'chevron-down'}
            size={18}
            color={C.subtle}
          />
        )}
      </Pressable>
      {state.kind === 'error' && (
        <Text style={[S.small, { color: C.danger }]}>{state.message}</Text>
      )}
      {state.kind === 'ready' &&
        (state.rows.length ? (
          <View style={{ gap: 12 }}>
            {state.rows.map((match) => (
              <HistoryRow
                key={match.id}
                catalog={model.catalog}
                match={match}
                onOpen={(id) => onNavigate({ type: 'match', id, subject: player.subject })}
              />
            ))}
          </View>
        ) : (
          <Text style={[S.small, { color: C.subtle }]}>
            No shared matches in the synced history. Load older matches on both profiles to look
            further back.
          </Text>
        ))}
    </View>
  );
}

function SlideInLayer({
  animate,
  children,
}: {
  animate: boolean;
  children: React.ReactNode;
}) {
  const { C } = useTheme();
  const slide = useRef(new Animated.Value(animate ? 1 : 0)).current;
  useEffect(() => {
    if (!animate) return;
    const animation = Animated.timing(slide, { toValue: 0, duration: 240, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [animate, slide]);
  const width = Dimensions.get('window').width;
  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        {
          backgroundColor: C.background,
          transform: [
            { translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [0, width] }) },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}
export function ExplorerModal({
  model,
  routes,
  onNavigate,
  onBack,
}: {
  model: AppModel;
  routes: ExplorerRoute[];
  onNavigate: Navigate;
  onBack(): void;
}) {
  const retained = useRef<ExplorerRoute[]>([]);
  if (routes.length) retained.current = routes;
  const shownRoutes =
    routes.length || Platform.OS === 'web' ? routes : retained.current;
  const route = routes.at(-1),
    props = { model, onNavigate, onBack };
  const chatViews = useRef(new ChatDirectoryMemory()).current;
  const browseViews = useRef(new BrowseMemory()).current;
  const liveViews = useRef(new LiveMatchMemory()).current;
  const currentMatch =
    model.snapshot?.liveGame.status === 'ready' ? model.snapshot.liveGame.data.matchId : undefined;
  browseViews.syncAccount(model.active?.puuid);
  const liveViewFor = (r: ExplorerRoute) =>
    liveViews.forMatch(
      model.active?.puuid,
      r.type === 'live-player' || r.type === 'live-loadout' ? r.matchId : currentMatch,
    );
  const renderRoute = (route: ExplorerRoute) => (
    <>
  {route.type === 'market-history' && (
    <MarketHistoryPanel
      key={`${model.active?.puuid}:${browseViews.markets(model.active?.puuid, route).navigationId}`}
      {...props}
      view={browseViews.markets(model.active?.puuid, route)}
    />
  )}
  {route.type === 'bundle' && <BundlePanel {...props} id={route.id} />}
  {route.type === 'item' && (
    <ItemModal key={route.item.id} model={model} item={route.item} onClose={onBack} />
  )}
  {route.type === 'player' && (
    <PlayerPanel key={`player:${route.player.subject}`} {...props} player={route.player} />
  )}
  {route.type === 'match' && (
    <MatchReport
      key={`match:${route.subject}:${route.id}`}
      id={route.id}
      subject={route.subject}
      model={model}
      onNavigate={onNavigate}
      onClose={onBack}
    />
  )}
  {route.type === 'career' && (
    <CareerModal
      model={model}
      rank={route.rank}
      onClose={onBack}
      onNavigate={onNavigate}
      own={route.own}
    />
  )}
  {route.type === 'rank-history' && <RankHistoryPanel model={model} onBack={onBack} />}
  {route.type === 'ranked-rewind' && (
    <RankedRewindPanel model={model} onBack={onBack} onNavigate={onNavigate} />
  )}
  {route.type === 'premier' && (
    <PremierPanel model={model} onBack={onBack} onNavigate={onNavigate} />
  )}
  {route.type === 'mailbox' && <MailboxPanel model={model} onBack={onBack} />}
  {route.type === 'esports' && <EsportsPanel model={model} onBack={onBack} />}
  {route.type === 'live' && (
    <LiveMatchPanel key={`${model.active?.puuid}:${currentMatch}`} {...props} view={liveViewFor(route)} />
  )}
  {route.type === 'live-player' && (
    <LivePlayerPanel
      key={`${model.active?.puuid}:${route.matchId}:${route.subject}`}
      {...props}
      matchId={route.matchId}
      subject={route.subject}
      view={liveViewFor(route)}
    />
  )}
  {route.type === 'live-loadout' && (
    <LiveEquipmentPanel
      key={`${model.active?.puuid}:${route.matchId}:${route.subject}`}
      model={model}
      matchId={route.matchId}
      subject={route.subject}
      view={liveViewFor(route)}
      onNavigate={onNavigate}
      onBack={onBack}
    />
  )}
  {route.type === 'aim' && (
    <AimPanel key={model.active?.puuid} model={model} initialTab={route.tab} onBack={onBack} />
  )}
  {route.type === 'buddies' && (
    <BuddiesPanel key={model.active?.puuid} model={model} onBack={onBack} />
  )}
  {route.type === 'presets' && (
    <PresetsPanel key={model.active?.puuid} model={model} onBack={onBack} />
  )}
  {route.type === 'party' && (
    <PartyPanel
      key={`party:${model.active?.puuid}`}
      model={model}
      onBack={onBack}
      onNavigate={onNavigate}
    />
  )}
  {route.type === 'sprays' && (
    <SpraysPanel key={`sprays:${model.active?.puuid}`} model={model} onBack={onBack} />
  )}
  {route.type === 'missions' && (
    <MissionsPanel key={`missions:${model.active?.puuid}`} model={model} onBack={onBack} />
  )}
  {route.type === 'identity' && (
    <IdentityPanel
      key={`${model.active?.puuid}:${route.initialTab}`}
      {...props}
      initialTab={route.initialTab}
    />
  )}
  {route.type === 'collection' && (
    <CollectionBrowser
      key={`${model.active?.puuid}:${browseViews.collection(model.active?.puuid, route, route.kind, route.scope).navigationId}`}
      {...props}
      initialKind={route.kind}
      initialScope={route.scope}
      view={browseViews.collection(model.active?.puuid, route, route.kind, route.scope)}
    />
  )}
  {route.type === 'collection-value' && <CollectionValuePanel model={model} onBack={onBack} />}
  {route.type === 'equipped' && <EquippedPanel {...props} />}
  {route.type === 'weapons' && <WeaponsPanel model={model} onBack={onBack} />}
  {route.type === 'agents' && <AgentsPanel model={model} onBack={onBack} />}
  {route.type === 'maps' && <MapsPanel model={model} onBack={onBack} />}
  {route.type === 'round' && (
    <RoundPanel
      key={`${route.detail.id}:${route.round}:${route.eventId}`}
      detail={route.detail}
      initialRound={route.round}
      eventId={route.eventId}
      ownId={model.active?.puuid}
      onBack={onBack}
      onNavigate={onNavigate}
    />
  )}
  {route.type === 'friends' && (
    <ChatsPanel
      key={`chats:${model.active?.puuid}:${routes.length}`}
      {...props}
      view={chatViews.forRoute(model.active?.puuid, route)!}
    />
  )}
  {route.type === 'friend-requests' && <FriendRequestsPanel model={model} onBack={onBack} />}
  {route.type === 'chat-settings' && (
    <ModalPage>
      <ModalHeader
        title="Chat settings"
        closeLabel="Back from chat settings"
        onClose={onBack}
      />
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <ChatSettings model={model} subject={route.subject} />
      </ScrollView>
    </ModalPage>
  )}
  {route.type === 'chat' && (
    <ChatPanel key={`chat:${route.subject}`} {...props} subject={route.subject} />
  )}
    </>
  );

  return (
    <Modal
      visible={!!route}
      transparent
      presentationStyle="overFullScreen"
      onRequestClose={onBack}
    >
      {shownRoutes.map((stacked, index) => {
        const top = index === shownRoutes.length - 1;
        return (
          <View
            key={`${index}`}
            style={[StyleSheet.absoluteFill, !top && Platform.OS === 'web' && { display: 'none' }]}
            pointerEvents={top ? 'auto' : 'none'}
            accessibilityElementsHidden={!top}
            importantForAccessibility={top ? 'auto' : 'no-hide-descendants'}
            {...(Platform.OS === 'web' ? ({ 'aria-hidden': !top } as object) : {})}
          >
            <SlideInLayer animate={Platform.OS !== 'web'}>
              {renderRoute(stacked)}
            </SlideInLayer>
          </View>
        );
      })}
    </Modal>
  );
}
