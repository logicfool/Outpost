import React, { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AppModel } from '../state/useApp';
import type { Navigate } from './explorerTypes';
import type { LiveViewState } from '../core/livePresentation';
import type { LiveGame } from '../core/types';
import { liveTeams } from '../core/livePresentation';
import { useLivePolling } from '../state/useLivePolling';
import { useLiveRanks, useLiveScore } from '../state/useLiveMatchData';
import { LiveMatchHero, LiveRoster } from './LiveMatchView';
import { Button, Empty, ModalHeader, ModalPage, Resource, Tabs } from './components';
import { AgentSelectPanel } from './AgentSelectPanel';
import { useTheme } from './theme';
import { safeError } from '../core/validation';
import { PenaltyCard } from './PenaltyCard';
import { RefreshTimer } from './RefreshTimer';

function LiveQuitCard({ model, game }: { model: AppModel; game: LiveGame }) {
  const { C, S } = useTheme();
  const [confirming, setConfirming] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const safeMode = !model.active?.demo && model.settings?.safeMode === true;
  if (game.state !== 'in_game' || !game.matchId) return null;
  const quit = async () => {
    if (busy || safeMode) return;
    if (!confirming) {
      setConfirming(true);
      return;
    }
    setBusy(true);
    setError('');
    try {
      await model.quitMatch(game.matchId!);
    } catch (reason) {
      setError(safeError(reason).message);
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  };
  return (
    <View testID="live-quit-card" style={[S.card, { gap: 8 }]}>
      <Text style={S.h3}>Leave this match?</Text>
      <Text style={[S.small, { color: safeMode ? C.subtle : C.gold }]}>
        {safeMode
          ? 'Safe Mode is on. Turn it off in Settings before leaving a running match.'
          : 'Leaving a running match can cause a queue restriction, RR loss, or other penalties.'}
      </Text>
      <Button
        title={busy ? 'Leaving match...' : confirming ? 'Confirm leave match' : 'Leave match'}
        label={confirming ? 'Confirm leaving this running match' : 'Leave this running match'}
        secondary={!confirming}
        icon="log-out"
        disabled={busy || safeMode}
        onPress={() => void quit()}
      />
      {error ? <Text style={[S.small, { color: C.accent }]}>{error}</Text> : null}
    </View>
  );
}

export function LiveMatchPanel({
  model,
  onBack,
  onNavigate,
  view,
}: {
  model: AppModel;
  onBack(): void;
  onNavigate: Navigate;
  view: LiveViewState;
}) {
  const { C, S } = useTheme(),
    polling = useLivePolling(model),
    section = model.snapshot?.liveGame;
  const game = section?.status === 'ready' ? section.data : undefined,
    score = useLiveScore(model, view);
  const [teamId, setTeamId] = useState(view.teamId),
    [livePanel, setLivePanel] = useState<'agents' | 'roster'>('agents');
  const teams = game ? liveTeams(game, model.active?.puuid) : [],
    selected = teams.find((t) => t.id === teamId) ?? teams[0];
  const rankState = useLiveRanks(model, selected?.players ?? [], view);
  const selectTeam = (id: string) => {
    view.teamId = id;
    setTeamId(id);
  };
  return (
    <ModalPage>
      <ModalHeader
        title="Live match"
        closeLabel="Back from live match"
        onClose={onBack}
        action={
          <RefreshTimer
            testID="live-refresh-timer"
            intervalMs={10000}
            dueAt={game?.nextCheckAt ?? (section?.status === 'error' ? section.retryAt : undefined)}
            since={game?.observedAt}
            active={model.settings?.autoDetect !== false}
            busy={polling.busy}
            onRefresh={() => {
              polling.refresh();
              rankState.refresh();
            }}
            accessibilityLabel="Refresh live match now"
          />
        }
      />
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={polling.refreshing}
            onRefresh={() => {
              polling.refresh();
              rankState.refresh();
            }}
            tintColor={C.accent}
          />
        }
        contentContainerStyle={[S.content, { gap: 12 }]}
      >
        <Resource
          title="Live game"
          section={section}
          loading={polling.busy}
          skeleton="row"
          count={5}
        >
          {(value) => (
            <>
              <PenaltyCard model={model} />
              {['idle', 'offline'].includes(value.state) ? (
                <Empty
                  title="No current match"
                  detail="Start a match in VALORANT. This view updates automatically."
                  icon="moon"
                />
              ) : (
                <LiveMatchHero
                  game={value}
                  progress={score.progress}
                  stale={!score.live}
                  region={model.active?.region}
                />
              )}
              {value.detailError && (
                <Text style={[S.small, { color: C.gold }]}>{value.detailError.message}</Text>
              )}
              {(!!value.players?.length || !!value.gauntlet?.teams.length) && (
                <>
                  {value.state === 'agent_select' ? (
                    <Tabs
                      value={livePanel}
                      onChange={setLivePanel}
                      items={[
                        { id: 'agents', label: 'Agents' },
                        { id: 'roster', label: 'Match roster' },
                      ]}
                    />
                  ) : null}
                  <View style={S.between}>
                    <Text style={[S.h3, { color: C.muted, fontSize: 13 }]}>
                      {value.state === 'agent_select' && livePanel === 'agents'
                        ? 'Agent select'
                        : 'Match roster'}
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Match skins"
                      onPress={() =>
                        value.matchId &&
                        onNavigate({ type: 'live-loadout', matchId: value.matchId })
                      }
                      style={{
                        minHeight: 44,
                        paddingHorizontal: 10,
                        flexDirection: 'row',
                        gap: 6,
                        alignItems: 'center',
                      }}
                    >
                      <Text style={[S.small, { color: C.ink }]}>Skins</Text>
                      <Feather name="chevron-right" size={15} color={C.subtle} />
                    </Pressable>
                  </View>
                  {value.state === 'agent_select' && livePanel === 'agents' ? (
                    <AgentSelectPanel model={model} game={value} />
                  ) : (
                    <LiveRoster
                      game={value}
                      ownId={model.active?.puuid}
                      teamId={selected?.id}
                      onTeamChange={selectTeam}
                      ranks={rankState.ranks}
                      ranksLoading={rankState.loading}
                      onPlayer={(player) =>
                        value.matchId &&
                        onNavigate({
                          type: 'live-player',
                          matchId: value.matchId,
                          subject: player.subject,
                        })
                      }
                    />
                  )}
                  <LiveQuitCard model={model} game={value} />
                </>
              )}
              {value.state === 'in_game' && !value.players?.length && !value.gauntlet?.teams.length ? (
                <LiveQuitCard model={model} game={value} />
              ) : null}
            </>
          )}
        </Resource>
      </ScrollView>
    </ModalPage>
  );
}
