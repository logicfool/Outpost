import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Image } from './CachedImage';
import { useTheme } from './theme';
import type { PerformanceSummary } from '../core/performance';

const digits = { fontVariant: ['tabular-nums'] as 'tabular-nums'[] };
const ratio = (value: number | null) => (value === null ? '-' : value.toFixed(2));
const whole = (value: number | null) => (value === null ? '-' : String(Math.round(value)));

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  const { C, S } = useTheme();
  return (
    <View
      style={{
        flexBasis: '30%',
        flexGrow: 1,
        minWidth: 82,
        alignItems: 'center',
        gap: 2,
        paddingVertical: 8,
        borderRadius: 12,
        backgroundColor: `${C.raised}88`,
      }}
    >
      <Text style={[digits, { color: color ?? C.ink, fontSize: 17, fontWeight: '800' }]}>
        {value}
      </Text>
      <Text style={[S.small, { fontSize: 10, letterSpacing: 0.3 }]}>{label}</Text>
    </View>
  );
}

function BreakdownLine({
  image,
  wide = false,
  name,
  value,
  detail,
}: {
  image?: string;
  wide?: boolean;
  name: string;
  value: string;
  detail: string;
}) {
  const { C, S } = useTheme();
  return (
    <View style={[S.row, { gap: 9, minHeight: 34 }]}>
      {image ? (
        <Image
          source={{ uri: image }}
          contentFit={wide ? 'cover' : 'contain'}
          style={wide ? { width: 46, height: 22, borderRadius: 5 } : { width: 27, height: 27 }}
          transition={0}
        />
      ) : (
        <View style={wide ? { width: 46, height: 22 } : { width: 27, height: 27 }} />
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={[S.body, { color: C.ink, fontSize: 13 }]}>
          {name}
        </Text>
        <Text numberOfLines={1} style={[S.small, { fontSize: 10 }]}>
          {detail}
        </Text>
      </View>
      <Text style={[digits, S.small, { color: C.ink, fontWeight: '700' }]}>{value}</Text>
    </View>
  );
}

export function PerformanceCard({
  performance,
  title,
}: {
  performance: PerformanceSummary;
  title?: string;
}) {
  const { C, S } = useTheme(),
    [expanded, setExpanded] = useState(false);
  if (!performance.games) return null;
  const record = [performance.wins, performance.losses, performance.draws]
    .filter((value) => value > 0)
    .join(' - ');
  return (
    <View testID="performance-card" style={[S.card, { gap: 13 }]}>
      <View style={S.between}>
        <View style={{ gap: 2 }}>
          <Text style={[S.small, { fontSize: 10, letterSpacing: 0.8 }]}>PERFORMANCE</Text>
          <Text style={S.h2}>{title ?? `Latest ${performance.games} matches`}</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 4 }}>
          {performance.form.map((result, index) => (
            <View
              key={`${result}-${index}`}
              accessibilityLabel={`Match ${index + 1}: ${result.toLowerCase()}`}
              style={{
                width: 19,
                height: 19,
                borderRadius: 10,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor:
                  result === 'WIN'
                    ? `${C.mint}26`
                    : result === 'LOSS'
                      ? `${C.accent}24`
                      : `${C.subtle}20`,
              }}
            >
              <Text
                style={{
                  fontSize: 9,
                  fontWeight: '900',
                  color: result === 'WIN' ? C.mint : result === 'LOSS' ? C.accent : C.subtle,
                }}
              >
                {result === 'WIN' ? 'W' : result === 'LOSS' ? 'L' : result === 'DRAW' ? 'D' : '?'}
              </Text>
            </View>
          ))}
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Stat
          label="WIN RATE"
          value={`${Math.round(performance.winRate)}%`}
          color={performance.winRate >= 50 ? C.mint : C.accent}
        />
        <Stat label="K/D" value={ratio(performance.kd)} color={C.blue} />
        <Stat label="KDA" value={ratio(performance.kda)} />
        <Stat label="AVG ACS" value={whole(performance.acs)} color={C.violet} />
        <Stat
          label="AVG HS"
          value={performance.headshotPct === null ? '-' : `${Math.round(performance.headshotPct)}%`}
        />
        <Stat label="W - L - D" value={record || '-'} color={C.gold} />
      </View>
      {expanded ? (
        <>
          {performance.medals.mvps ||
          performance.medals.topFrags ||
          performance.medals.aces ||
          performance.medals.firstBloods ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
              {(
                [
                  ['MVP', performance.medals.mvps, 'award'],
                  ['Top frag', performance.medals.topFrags, 'target'],
                  ['Ace', performance.medals.aces, 'zap'],
                  ['First blood', performance.medals.firstBloods, 'crosshair'],
                ] as const
              )
                .filter(([, count]) => count > 0)
                .map(([label, count, icon]) => (
                  <View
                    key={label}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 5,
                      paddingHorizontal: 9,
                      paddingVertical: 7,
                      borderRadius: 999,
                      backgroundColor: `${C.gold}18`,
                      borderWidth: 1,
                      borderColor: `${C.gold}38`,
                    }}
                  >
                    <Feather name={icon} size={12} color={C.gold} />
                    <Text style={[digits, { color: C.ink, fontSize: 11, fontWeight: '700' }]}>
                      {count} {label}
                      {count === 1 ? '' : 's'}
                    </Text>
                  </View>
                ))}
            </View>
          ) : null}
          {performance.maps.length ? (
            <View style={{ gap: 8 }}>
              <Text style={[S.small, { fontSize: 10, letterSpacing: 0.7 }]}>TOP MAPS</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {performance.maps.slice(0, 3).map((map) => (
                  <View
                    key={map.map}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      overflow: 'hidden',
                      borderRadius: 12,
                      backgroundColor: `${C.raised}66`,
                    }}
                  >
                    {map.image ? (
                      <Image
                        source={{ uri: map.image }}
                        contentFit="cover"
                        style={{ width: '100%', height: 44 }}
                        transition={0}
                      />
                    ) : (
                      <View style={{ height: 44 }} />
                    )}
                    <View style={{ padding: 7, gap: 2 }}>
                      <Text numberOfLines={1} style={[S.small, { fontSize: 10, color: C.ink }]}>
                        {map.map}
                      </Text>
                      <Text style={[digits, S.small, { fontSize: 9 }]}>
                        {map.games}g · {map.games ? Math.round((map.wins * 100) / map.games) : 0}% ·{' '}
                        {(map.kills / Math.max(1, map.deaths)).toFixed(2)} K/D
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            </View>
          ) : null}
          {performance.agents.length ? (
            <View style={{ gap: 8 }}>
              <Text style={[S.small, { fontSize: 10, letterSpacing: 0.7 }]}>TOP AGENTS</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {performance.agents.slice(0, 4).map((agent) => (
                  <View
                    key={agent.agent}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      alignItems: 'center',
                      gap: 4,
                      paddingVertical: 8,
                      borderRadius: 12,
                      backgroundColor: `${C.raised}66`,
                    }}
                  >
                    {agent.image ? (
                      <Image
                        source={{ uri: agent.image }}
                        contentFit="contain"
                        style={{ width: 31, height: 31 }}
                        transition={0}
                      />
                    ) : (
                      <View style={{ width: 31, height: 31 }} />
                    )}
                    <Text numberOfLines={1} style={[S.small, { fontSize: 10, color: C.ink }]}>
                      {agent.agent}
                    </Text>
                    <Text style={[digits, S.small, { fontSize: 9 }]}>
                      {agent.games}g ·{' '}
                      {agent.games ? Math.round((agent.wins * 100) / agent.games) : 0}%
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}
          {performance.weapons.length ? (
            <View style={{ gap: 7 }}>
              <Text style={[S.small, { fontSize: 10, letterSpacing: 0.7 }]}>KILLING BLOWS</Text>
              {performance.weapons.slice(0, 3).map((weapon, index) => (
                <View key={weapon.id} style={[S.row, { gap: 9 }]}>
                  {weapon.image ? (
                    <Image
                      source={{ uri: weapon.image }}
                      contentFit="contain"
                      style={{ width: 42, height: 19 }}
                      transition={0}
                    />
                  ) : (
                    <View style={{ width: 42, height: 19 }} />
                  )}
                  <Text numberOfLines={1} style={[S.body, { flex: 1, color: C.ink }]}>
                    {weapon.name}
                  </Text>
                  <Text style={[digits, S.small, { color: index === 0 ? C.accent : C.muted }]}>
                    {weapon.kills} kills
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
        </>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          expanded ? 'Hide full performance breakdown' : 'Show full performance breakdown'
        }
        onPress={() => setExpanded((value) => !value)}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          minHeight: 38,
          borderTopWidth: 1,
          borderTopColor: C.border,
          paddingTop: 9,
          opacity: pressed ? 0.72 : 1,
        })}
      >
        <Text style={[S.small, { color: C.ink, fontWeight: '700' }]}>
          Full agent, map, and weapon breakdown
        </Text>
        <Feather name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color={C.subtle} />
      </Pressable>
      {expanded ? (
        <View style={{ gap: 13 }}>
          {performance.agents.length ? (
            <View style={{ gap: 3 }}>
              <Text style={[S.small, { fontSize: 10, letterSpacing: 0.7 }]}>AGENTS</Text>
              {performance.agents.map((agent) => (
                <BreakdownLine
                  key={`agent-detail:${agent.agent}`}
                  image={agent.image}
                  name={agent.agent}
                  value={`${((agent.kills + agent.assists) / Math.max(1, agent.deaths)).toFixed(2)} KDA`}
                  detail={`${agent.games} games · ${agent.games ? Math.round((agent.wins * 100) / agent.games) : 0}% won · ${agent.kills}/${agent.deaths}/${agent.assists}`}
                />
              ))}
            </View>
          ) : null}
          {performance.maps.length ? (
            <View style={{ gap: 3 }}>
              <Text style={[S.small, { fontSize: 10, letterSpacing: 0.7 }]}>MAPS</Text>
              {performance.maps.map((map) => (
                <BreakdownLine
                  key={`map-detail:${map.map}`}
                  image={map.image}
                  wide
                  name={map.map}
                  value={`${(map.kills / Math.max(1, map.deaths)).toFixed(2)} K/D`}
                  detail={`${map.games} games · ${map.games ? Math.round((map.wins * 100) / map.games) : 0}% won · ${map.kills}/${map.deaths}`}
                />
              ))}
            </View>
          ) : null}
          {performance.weapons.length ? (
            <View style={{ gap: 3 }}>
              <Text style={[S.small, { fontSize: 10, letterSpacing: 0.7 }]}>WEAPONS</Text>
              {performance.weapons.slice(0, 8).map((weapon) => {
                const total = performance.weapons.reduce((sum, row) => sum + row.kills, 0);
                return (
                  <BreakdownLine
                    key={`weapon-detail:${weapon.id}`}
                    image={weapon.image}
                    wide
                    name={weapon.name}
                    value={`${weapon.kills}`}
                    detail={`${total ? Math.round((weapon.kills * 100) / total) : 0}% of tracked killing blows`}
                  />
                );
              })}
            </View>
          ) : null}
        </View>
      ) : null}
      <Text style={[S.small, { fontSize: 10 }]}>
        Calculated locally from downloaded match reports; unavailable fields are excluded.
      </Text>
    </View>
  );
}
