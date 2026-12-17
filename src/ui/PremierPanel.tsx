import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AppModel } from '../state/useApp';
import type { PremierOverview } from '../core/premier';
import { premierWinRate } from '../core/premier';
import { hasPlayerName } from '../core/playerNames';
import { safeError } from '../core/validation';
import { Badge, Button, Empty, ModalHeader, ModalPage } from './components';
import { Skeleton } from './Skeleton';
import type { Navigate } from './explorerTypes';
import { useNavInset } from './NavInsets';
import { useTheme } from './theme';

function Metric({ label, value, color }: { label: string; value: string; color?: string }) {
  const { C, S } = useTheme();
  return (
    <View
      style={{
        flex: 1,
        flexBasis: '47%',
        minWidth: 112,
        borderRadius: 13,
        backgroundColor: C.background,
        padding: 10,
        gap: 2,
      }}
    >
      <Text style={[S.small, { fontSize: 10, letterSpacing: 0.6 }]} numberOfLines={1}>
        {label}
      </Text>
      <Text
        style={[S.h3, { color: color ?? C.ink, fontVariant: ['tabular-nums'] }]}
        numberOfLines={1}
      >
        {value}
      </Text>
    </View>
  );
}
function outcomeColor(outcome: string | undefined, C: ReturnType<typeof useTheme>['C']) {
  if (outcome === 'win') return C.mint;
  if (outcome === 'loss') return C.accent;
  return C.gold;
}
export function PremierPanel({
  model,
  onBack,
  onNavigate,
}: {
  model: AppModel;
  onBack(): void;
  onNavigate: Navigate;
}) {
  const { C, S } = useTheme(),
    bottom = useNavInset(),
    [state, setState] = useState<
      | { status: 'loading' }
      | { status: 'ready'; data: PremierOverview }
      | { status: 'error'; message: string }
    >({ status: 'loading' }),
    [refreshing, setRefreshing] = useState(false);
  const load = useCallback(
    async (fresh = false) => {
      if (fresh) setRefreshing(true);
      else setState({ status: 'loading' });
      try {
        const data = await model.premier(fresh);
        setState({ status: 'ready', data });
      } catch (reason) {
        setState({ status: 'error', message: safeError(reason).message });
      } finally {
        setRefreshing(false);
      }
    },
    [model.premier],
  );
  useEffect(() => {
    void load();
  }, [load]);
  const data = state.status === 'ready' ? state.data : undefined,
    season = data?.season,
    losses = season ? Math.max(0, season.gamesPlayed - season.wins) : 0,
    winRate = premierWinRate(season);
  return (
    <ModalPage>
      <ModalHeader title="Premier" closeLabel="Back from Premier" onClose={onBack} />
      <ScrollView
        contentContainerStyle={[S.content, { paddingBottom: bottom + 24 }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void load(true)}
            tintColor={C.accent}
          />
        }
      >
        {state.status === 'loading' ? (
          <Skeleton kind="row" count={4} label="Loading Premier roster" />
        ) : state.status === 'error' ? (
          <View style={{ gap: 12 }}>
            <Empty title="Premier unavailable" detail={state.message} icon="alert-circle" />
            <Button title="Try again" onPress={() => void load(true)} />
          </View>
        ) : !data?.rosterId ? (
          <Empty
            title="No Premier roster"
            detail="This account is not currently enrolled in a Premier team."
            icon="shield"
          />
        ) : (
          <View style={{ gap: 14 }}>
            <View style={[S.card, { gap: 14 }]} testID="premier-team-card">
              <View style={S.row}>
                <View
                  style={{
                    width: 58,
                    height: 58,
                    borderRadius: 18,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: data.primaryColor ?? C.accent,
                  }}
                >
                  <Text style={[S.h2, { color: '#FFFFFF' }]}>
                    {(data.name ?? 'P').slice(0, 1).toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                  <Text style={S.h2} numberOfLines={1}>
                    {data.name ?? 'Premier roster'}
                  </Text>
                  <Text style={S.small}>
                    {data.tag ? `#${data.tag}` : 'Premier team'} ·{' '}
                    {season?.conference?.replaceAll('_', ' ') ?? 'Conference unavailable'}
                  </Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {season?.enrolled ? <Badge text="ENROLLED" color={C.mint} /> : null}
                    {season?.division ? (
                      <Badge text={`DIVISION ${season.division}`} color={C.violet} />
                    ) : null}
                    {season?.provisional ? <Badge text="PROVISIONAL" color={C.gold} /> : null}
                  </View>
                </View>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <Metric label="POINTS" value={String(season?.points ?? 0)} color={C.accent} />
                <Metric label="RECORD" value={`${season?.wins ?? 0}W - ${losses}L`} />
                <Metric
                  label="WIN RATE"
                  value={winRate === undefined ? '-' : `${winRate}%`}
                  color={C.mint}
                />
                <Metric
                  label="ROUNDS"
                  value={
                    season?.roundsPlayed
                      ? `${Math.round((season.roundWins / season.roundsPlayed) * 100)}%`
                      : '-'
                  }
                />
              </View>
            </View>
            <View style={{ gap: 8 }}>
              <Text style={S.h2}>Roster</Text>
              <View style={{ backgroundColor: C.surface, borderRadius: 20, overflow: 'hidden' }}>
                {data.members.map((member, index) => {
                  const named = hasPlayerName(member.name);
                  return (
                    <Pressable
                      key={member.subject}
                      accessibilityRole="button"
                      accessibilityLabel={
                        named ? `View ${member.name} profile` : `${member.name} profile unavailable`
                      }
                      disabled={!named}
                      onPress={() => named && onNavigate({ type: 'player', player: member })}
                      style={{
                        minHeight: 56,
                        paddingHorizontal: 15,
                        paddingVertical: 11,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 11,
                        borderBottomWidth: index === data.members.length - 1 ? 0 : 0.5,
                        borderBottomColor: C.border,
                      }}
                    >
                      <View
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: 12,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: member.role === 'OWNER' ? `${C.gold}22` : C.raised,
                        }}
                      >
                        <Feather
                          name={member.role === 'OWNER' ? 'award' : 'user'}
                          size={16}
                          color={member.role === 'OWNER' ? C.gold : C.subtle}
                        />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={S.h3} numberOfLines={1}>
                          {member.name}
                        </Text>
                        {member.tag ? <Text style={S.small}>#{member.tag}</Text> : null}
                      </View>
                      {member.role === 'OWNER' ? <Badge text="OWNER" color={C.gold} /> : null}
                      {named ? <Feather name="chevron-right" size={17} color={C.subtle} /> : null}
                    </Pressable>
                  );
                })}
              </View>
            </View>
            <View style={{ gap: 8 }}>
              <Text style={S.h2}>Premier matches</Text>
              {data.matches.length ? (
                data.matches.map((match) => (
                  <Pressable
                    key={match.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Open Premier match from ${new Date(match.startedAt).toLocaleDateString()}`}
                    onPress={() => onNavigate({ type: 'match', id: match.id })}
                    style={[S.card, S.row, { marginBottom: 2, paddingVertical: 12 }]}
                  >
                    <View
                      style={{
                        width: 8,
                        height: 42,
                        borderRadius: 5,
                        backgroundColor: outcomeColor(match.outcome, C),
                      }}
                    />
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <Text style={S.h3}>
                        {match.outcome === 'win'
                          ? 'Win'
                          : match.outcome === 'loss'
                            ? 'Loss'
                            : 'Match'}
                      </Text>
                      <Text style={S.small}>
                        {new Date(match.startedAt).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                        })}
                        {match.pointsBefore !== undefined && match.pointsAfter !== undefined
                          ? ` · ${match.pointsBefore} → ${match.pointsAfter} pts`
                          : ''}
                      </Text>
                    </View>
                    {match.pointsEarned !== undefined ? (
                      <Text
                        style={[
                          S.h3,
                          {
                            color: match.pointsEarned >= 0 ? C.mint : C.accent,
                            fontVariant: ['tabular-nums'],
                          },
                        ]}
                      >
                        {match.pointsEarned >= 0 ? '+' : ''}
                        {match.pointsEarned}
                      </Text>
                    ) : null}
                    <Feather name="chevron-right" size={17} color={C.subtle} />
                  </Pressable>
                ))
              ) : (
                <Empty
                  title="No Premier matches"
                  detail="League matches will appear here after your roster plays."
                  icon="calendar"
                />
              )}
            </View>
            {data.tournaments.length ? (
              <View style={{ gap: 8 }}>
                <Text style={S.h2}>Tournaments</Text>
                {data.tournaments.map((tournament) => (
                  <View key={tournament.id} style={[S.card, S.row, { paddingVertical: 12 }]}>
                    <Feather name="target" size={20} color={C.violet} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={S.h3}>
                        {tournament.placement ? `#${tournament.placement} placement` : 'Tournament'}
                      </Text>
                      <Text style={S.small}>
                        {tournament.startedAt
                          ? new Date(tournament.startedAt).toLocaleDateString()
                          : 'Date unavailable'}
                      </Text>
                    </View>
                    {tournament.pointsEarned !== undefined ? (
                      <Text style={[S.h3, { color: C.mint }]}>+{tournament.pointsEarned}</Text>
                    ) : null}
                  </View>
                ))}
              </View>
            ) : null}
            <Text style={[S.small, { fontSize: 11 }]}>
              Premier data is read-only and comes from Riot for the signed-in account. Opponent
              names are not exposed by this endpoint.
            </Text>
          </View>
        )}
      </ScrollView>
    </ModalPage>
  );
}
