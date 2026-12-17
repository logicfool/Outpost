import React from 'react';
import { Text, View } from 'react-native';
import type { SessionRecap } from '../core/session';
import { useTheme } from './theme';

function Metric({ value, label, accent }: { value: string; label: string; accent?: string }) {
  const { C, S } = useTheme();
  return (
    <View
      style={{
        flexBasis: '30%',
        flexGrow: 1,
        minWidth: 88,
        backgroundColor: C.background,
        borderRadius: 12,
        paddingVertical: 10,
        paddingHorizontal: 8,
        alignItems: 'center',
      }}
    >
      <Text style={[S.h3, accent ? { color: accent } : undefined]}>{value}</Text>
      <Text style={[S.small, { fontSize: 9, letterSpacing: 0.7, marginTop: 2 }]}>{label}</Text>
    </View>
  );
}

export function SessionCard({ recap }: { recap?: SessionRecap }) {
  const { C, S } = useTheme();
  if (!recap?.games) return null;
  const record = [recap.wins, recap.losses, recap.draws].filter((value) => value > 0).length
      ? `${recap.wins} - ${recap.losses}${recap.draws ? ` - ${recap.draws}` : ''}`
      : `${recap.games} ${recap.games === 1 ? 'game' : 'games'}`,
    minutes = Math.max(1, Math.round((recap.endedAt - recap.startedAt) / 60000)),
    rrColor = recap.rrDelta > 0 ? C.mint : recap.rrDelta < 0 ? C.accent : C.ink;
  return (
    <View style={[S.card, { gap: 12 }]} testID="session-card">
      <View style={S.between}>
        <View style={{ gap: 2 }}>
          <Text style={[S.small, { fontSize: 10, letterSpacing: 0.8 }]}>SESSION</Text>
          <Text style={S.h2}>Current session</Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          {!!recap.rrGames && (
            <Text style={[S.h2, { color: rrColor }]}>
              {recap.rrDelta > 0 ? '+' : ''}
              {recap.rrDelta} RR
            </Text>
          )}
          <Text style={S.small}>
            {minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes}m`} span
          </Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Metric value={record} label="W - L - D" />
        <Metric value={recap.kd === null ? `${recap.kills}.00` : recap.kd.toFixed(2)} label="K/D" />
        <Metric value={recap.acs === null ? '-' : String(recap.acs)} label="AVG SCORE" />
        <Metric value={recap.headshotPct === null ? '-' : `${recap.headshotPct}%`} label="AVG HS" />
        <Metric value={`${recap.kills}/${recap.deaths}/${recap.assists}`} label="K / D / A" />
        <Metric value={String(recap.games)} label="GAMES" />
      </View>
      <Text style={S.small}>
        Matches are grouped automatically when they are less than 2.5 hours apart.
      </Text>
    </View>
  );
}
