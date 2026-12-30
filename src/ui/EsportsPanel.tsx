import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AppModel } from '../state/useApp';
import type { EsportsLeague, EsportsMatch } from '../core/esports';
import { esportsLeague, filterEsportsMatches } from '../core/esports';
import { safeError } from '../core/validation';
import { Badge, Button, Empty, ModalHeader, ModalPage } from './components';
import { Image } from './CachedImage';
import { Skeleton } from './Skeleton';
import { useNavInset } from './NavInsets';
import { useTheme } from './theme';

type Tab = 'schedule' | 'results';
const LEAGUES: { id: EsportsLeague | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'international', label: 'International' },
  { id: 'americas', label: 'Americas' },
  { id: 'emea', label: 'EMEA' },
  { id: 'pacific', label: 'Pacific' },
  { id: 'china', label: 'China' },
  { id: 'game-changers', label: 'Game Changers' },
  { id: 'challengers', label: 'Challengers' },
];
const timeLabel = (match: EsportsMatch) => {
  if (match.status === 'live') return 'Live now';
  if (!match.startAt) return match.timeLabel || match.eta || 'Time TBD';
  const date = new Date(match.startAt);
  return `${date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })} · ${date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
};
function TeamLine({ match, index }: { match: EsportsMatch; index: 0 | 1 }) {
  const { C, S } = useTheme(),
    team = match.teams[index],
    won = match.winner === index + 1;
  return (
    <View style={[S.row, { minHeight: 24 }]}>
      <Text
        style={[S.body, { flex: 1, minWidth: 0, fontWeight: won ? '800' : '600' }]}
        numberOfLines={1}
      >
        {team.name}
      </Text>
      {team.score !== undefined ? (
        <Text style={[S.h2, { color: won ? C.accent : C.ink, minWidth: 24, textAlign: 'right' }]}>
          {team.score}
        </Text>
      ) : null}
    </View>
  );
}
function MatchCard({ match }: { match: EsportsMatch }) {
  const { C, S } = useTheme(),
    league = esportsLeague(match.event);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open VLR match, ${match.teams[0].name} versus ${match.teams[1].name}`}
      onPress={() => void Linking.openURL(match.url).catch(() => {})}
      style={[S.card, { gap: 10, paddingVertical: 13 }]}
    >
      <View style={S.row}>
        {match.icon ? (
          <Image source={{ uri: match.icon }} style={{ width: 32, height: 32, borderRadius: 10 }} />
        ) : (
          <View
            style={{
              width: 32,
              height: 32,
              borderRadius: 10,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: C.raised,
            }}
          >
            <Feather name="award" size={16} color={C.accent} />
          </View>
        )}
        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
          <Text style={S.small} numberOfLines={1}>
            {match.event}
          </Text>
          {!!match.series && (
            <Text style={[S.small, { fontSize: 11 }]} numberOfLines={1}>
              {match.series}
            </Text>
          )}
        </View>
        {match.status === 'live' ? (
          <Badge text="LIVE" color={C.danger} />
        ) : league !== 'other' ? (
          <Badge text={league.replace('-', ' ').toUpperCase()} color={C.subtle} />
        ) : null}
      </View>
      <View style={{ gap: 4 }}>
        <TeamLine match={match} index={0} />
        <TeamLine match={match} index={1} />
      </View>
      <View style={S.row}>
        <Feather
          name={match.status === 'completed' ? 'check-circle' : 'clock'}
          size={13}
          color={match.status === 'live' ? C.danger : C.subtle}
        />
        <Text style={[S.small, { flex: 1 }]} numberOfLines={1}>
          {timeLabel(match)}
        </Text>
        <Feather name="external-link" size={13} color={C.subtle} />
      </View>
    </Pressable>
  );
}
export function EsportsPanel({ model, onBack }: { model: AppModel; onBack(): void }) {
  const { C, S } = useTheme(),
    bottom = useNavInset(),
    [tab, setTab] = useState<Tab>('schedule'),
    [league, setLeague] = useState<EsportsLeague | 'all'>('all'),
    [state, setState] = useState<
      | { status: 'loading' }
      | { status: 'ready'; schedule: EsportsMatch[]; results: EsportsMatch[] }
      | { status: 'error'; message: string }
    >({ status: 'loading' }),
    [refreshing, setRefreshing] = useState(false);
  const load = useCallback(
    async (fresh = false) => {
      if (fresh) setRefreshing(true);
      else setState({ status: 'loading' });
      try {
        const data = await model.esports(fresh);
        setState({ status: 'ready', ...data });
      } catch (reason) {
        setState({ status: 'error', message: safeError(reason).message });
      } finally {
        setRefreshing(false);
      }
    },
    [model.esports],
  );
  useEffect(() => {
    void load();
  }, [load]);
  const matches = useMemo(() => {
    if (state.status !== 'ready') return [];
    return filterEsportsMatches(tab === 'schedule' ? state.schedule : state.results, league);
  }, [state, tab, league]);
  return (
    <ModalPage>
      <ModalHeader title="VCT" closeLabel="Back from VCT" onClose={onBack} />
      <ScrollView
        testID="esports-screen"
        contentContainerStyle={[S.content, { paddingBottom: bottom + 24 }]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={C.accent} />
        }
      >
        <View style={[S.card, { gap: 12 }]}>
          <View style={S.row}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={S.h2}>Schedule & results</Text>
              <Text style={S.small}>Live VLR match data, exact start times and final scores.</Text>
            </View>
            <Feather name="award" size={22} color={C.accent} />
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(['schedule', 'results'] as const).map((item) => (
              <Pressable
                key={item}
                accessibilityRole="button"
                accessibilityLabel={`Show esports ${item}`}
                testID={`esports-tab-${item}`}
                onPress={() => setTab(item)}
                style={{
                  flex: 1,
                  minHeight: 38,
                  borderRadius: 14,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: tab === item ? C.accent : C.raised,
                }}
              >
                <Text style={[S.h3, { color: tab === item ? '#fff' : C.ink, fontSize: 13 }]}>
                  {item === 'schedule' ? 'Schedule' : 'Results'}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {LEAGUES.map((item) => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityLabel={`Filter ${item.label} esports matches`}
              onPress={() => setLeague(item.id)}
              style={{
                minHeight: 34,
                paddingHorizontal: 13,
                borderRadius: 17,
                justifyContent: 'center',
                backgroundColor: league === item.id ? `${C.accent}22` : C.surface,
                borderWidth: 1,
                borderColor: league === item.id ? C.accent : C.border,
              }}
            >
              <Text style={[S.small, { color: league === item.id ? C.accent : C.ink, fontWeight: '700' }]}>
                {item.label}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
        {state.status === 'loading' ? (
          <Skeleton kind="row" count={5} label="Loading VCT matches" />
        ) : state.status === 'error' ? (
          <View style={{ gap: 12 }}>
            <Empty title="VCT data unavailable" detail={state.message} icon="award" />
            <Button title="Try again" onPress={() => void load(true)} />
          </View>
        ) : matches.length ? (
          matches.map((match) => <MatchCard key={`${tab}:${match.id}`} match={match} />)
        ) : (
          <Empty
            title="No matches in this league"
            detail="Try All leagues or check again when the next match is posted."
            icon="award"
          />
        )}
      </ScrollView>
    </ModalPage>
  );
}
