import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AppModel } from '../state/useApp';
import type { Navigate } from './explorerTypes';
import type { Leaderboard } from '../core/leaderboard';
import { safeError } from '../core/validation';
import { Badge, Button } from './components';
import { PlayerAvatar } from './PlayerAvatar';
import { Image } from './CachedImage';
import { useTheme } from './theme';

const PAGE_SIZE = 10;

export function LeaderboardCard({
  model,
  seasonId,
  seasonName,
  onNavigate,
}: {
  model: AppModel;
  seasonId?: string;
  seasonName?: string;
  onNavigate?: Navigate;
}) {
  const { C, S } = useTheme();
  const [start, setStart] = useState(0),
    [input, setInput] = useState(''),
    [query, setQuery] = useState(''),
    [findingMe, setFindingMe] = useState(false),
    [state, setState] = useState<{
      status: 'loading' | 'ready' | 'error';
      data?: Leaderboard;
      message?: string;
    }>({ status: 'loading' });
  const generation = useRef(0);
  const load = useCallback(
    (fresh = false) => {
      const stamp = ++generation.current;
      setState((old) => ({ status: 'loading', data: fresh ? undefined : old.data }));
      model
        .leaderboard({ seasonId, startIndex: start, size: PAGE_SIZE, query, fresh })
        .then((data) => {
          if (generation.current !== stamp) return;
          setState((old) => {
            if (!start || !old.data) return { status: 'ready', data };
            const seen = new Set(old.data.entries.map((e) => e.subject + ':' + e.leaderboardRank));
            return {
              status: 'ready',
              data: {
                ...data,
                entries: [
                  ...old.data.entries,
                  ...data.entries.filter((e) => !seen.has(e.subject + ':' + e.leaderboardRank)),
                ],
              },
            };
          });
        })
        .catch((reason) => {
          if (generation.current === stamp)
            setState((old) => ({
              status: 'error',
              data: old.data,
              message: safeError(reason).message,
            }));
        });
    },
    [model.leaderboard, seasonId, start, query],
  );
  useEffect(() => load(false), [load]);
  const data = state.data,
    entries = data?.entries ?? [],
    total = data?.totalPlayers ?? 0;
  const search = () => {
    setStart(0);
    setQuery(input.trim());
  };
  const findMe = () => {
    const name = model.active?.gameName ?? '';
    if (!name || findingMe) return;
    setFindingMe(true);
    model
      .leaderboard({ ...(seasonId ? { seasonId } : {}), startIndex: 0, size: 510, query: name, fresh: true })
      .then((result) => {
        const me = result.entries.find((entry) => entry.subject === model.active?.puuid);
        if (me) {
          const target = Math.max(0, me.leaderboardRank - Math.ceil(PAGE_SIZE / 2));
          if (target) setState({ status: 'loading' });
          setInput('');
          setQuery('');
          setStart(target);
        } else {
          setInput(name);
          setStart(0);
          setQuery(name);
        }
      })
      .catch(() => {
        setInput(name);
        setStart(0);
        setQuery(name);
      })
      .finally(() => setFindingMe(false));
  };
  return (
    <View testID="leaderboard-card" style={[S.card, { gap: 12 }]}>
      <View style={S.between}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[S.small, { fontSize: 10, letterSpacing: 0.8 }]}>
            COMPETITIVE LEADERBOARD
          </Text>
          <Text style={S.h3}>{seasonName ?? 'Current act'}</Text>
          {data ? (
            <Text style={S.small}>
              {total.toLocaleString()} ranked players
              {query ? ` matching “${query}”` : ''}
            </Text>
          ) : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Refresh leaderboard"
          onPress={() => { setStart(0); load(true); }}
          style={{ padding: 10 }}
        >
          {state.status === 'loading' ? (
            <ActivityIndicator size="small" color={C.accent} />
          ) : (
            <Feather name="refresh-cw" size={17} color={C.ink} />
          )}
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <TextInput
          value={input}
          onChangeText={setInput}
          onSubmitEditing={search}
          placeholder="Search player name"
          placeholderTextColor={C.subtle}
          returnKeyType="search"
          autoCapitalize="none"
          autoCorrect={false}
          style={[S.input, { flex: 1, minWidth: 0, minHeight: 42, paddingHorizontal: 12, paddingVertical: 8 }]}
        />
        <Button title="Search" onPress={search} />
      </View>
      <View style={{ flexDirection: 'row' }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Button title={findingMe ? "Finding..." : "Me"} icon="user" secondary disabled={findingMe} onPress={findMe} />
        </View>
      </View>
      {state.status === 'error' ? (
        <View style={{ gap: 8 }}>
          <Text style={[S.small, { color: C.gold }]}>{state.message}</Text>
          <Button title="Retry" onPress={() => load(true)} />
        </View>
      ) : null}
      {entries.length ? (
        <View style={{ gap: 2 }}>
          {entries.map((entry) => {
            const self = entry.subject === model.active?.puuid,
              name = entry.anonymized ? 'Hidden player' : entry.gameName || 'Name unavailable';
            return (
              <Pressable
                key={`${entry.subject}:${entry.leaderboardRank}`}
                accessibilityRole="button"
                accessibilityLabel={
                  entry.anonymized
                    ? `Hidden player rank ${entry.leaderboardRank}`
                    : `View ${name} profile`
                }
                disabled={entry.anonymized || !onNavigate}
                onPress={() =>
                  onNavigate?.({
                    type: 'player',
                    player: {
                      subject: entry.subject,
                      name,
                      tag: entry.tagLine,
                      card: entry.card,
                      title: entry.title,
                    },
                  })
                }
                style={({ pressed }) => ({
                  opacity: pressed ? 0.76 : 1,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  minHeight: 52,
                  paddingVertical: 7,
                  paddingHorizontal: 7,
                  marginHorizontal: -7,
                  borderRadius: 12,
                  backgroundColor: self ? `${C.accent}16` : 'transparent',
                })}
              >
                <Text
                  style={[
                    S.h3,
                    {
                      width: 31,
                      textAlign: 'right',
                      color: entry.leaderboardRank <= 3 ? C.gold : C.ink,
                      fontVariant: ['tabular-nums'],
                    },
                  ]}
                >
                  {entry.leaderboardRank}
                </Text>
                <PlayerAvatar card={entry.card} catalog={model.catalog} size={38} />
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <View style={[S.row, { gap: 6 }]}>
                    <Text numberOfLines={1} style={[S.body, { color: C.ink, flexShrink: 1 }]}>
                      {name}
                      {!entry.anonymized && entry.tagLine ? ` #${entry.tagLine}` : ''}
                    </Text>
                    {entry.banned ? <Badge text="BANNED" color={C.accent} /> : null}
                  </View>
                  <Text numberOfLines={1} style={S.small}>
                    {entry.tierName} · {entry.wins} wins
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 2 }}>
                  {entry.tierImage ? (
                    <Image
                      source={{ uri: entry.tierImage }}
                      contentFit="contain"
                      style={{ width: 24, height: 24 }}
                      transition={0}
                    />
                  ) : null}
                  <Text style={[S.small, { color: C.ink, fontVariant: ['tabular-nums'] }]}>
                    {entry.rankedRating} RR
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : state.status === 'loading' ? (
        <Text style={S.small}>Loading leaderboard…</Text>
      ) : (
        <Text style={S.small}>No players matched this leaderboard view.</Text>
      )}
      {entries.length < total ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Show more leaderboard players"
          disabled={state.status === 'loading'}
          onPress={() => setStart(start + PAGE_SIZE)}
          style={({ pressed }) => ({
            minHeight: 44,
            borderRadius: 12,
            backgroundColor: `${C.raised}`,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed || state.status === 'loading' ? 0.6 : 1,
          })}
        >
          {state.status === 'loading' && entries.length ? (
            <ActivityIndicator size="small" color={C.accent} />
          ) : (
            <Text style={[S.body, { color: C.accent, fontWeight: '600' }]}>
              Show more · {entries.length} of {total.toLocaleString()}
            </Text>
          )}
        </Pressable>
      ) : null}
    </View>
  );
}
