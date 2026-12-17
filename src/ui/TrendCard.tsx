import React from 'react';
import { Text, View } from 'react-native';
import type { PerformanceTrend } from '../core/performance';
import { useTheme } from './theme';

function color(result: string, C: ReturnType<typeof useTheme>['C']) {
  if (result === 'WIN') return C.mint;
  if (result === 'LOSS') return C.accent;
  if (result === 'DRAW') return C.gold;
  return C.subtle;
}
export function TrendCard({ trend }: { trend: PerformanceTrend }) {
  const { C, S } = useTheme();
  if (!trend.points.length) return null;
  const max = Math.max(...trend.points.map((point) => point.acs), 1),
    record = `${trend.wins}W - ${trend.losses}L${trend.draws ? ` - ${trend.draws}D` : ''}`,
    delta = trend.acsDelta;
  return (
    <View style={[S.card, { gap: 13 }]} testID="performance-trend-card">
      <View style={S.between}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={S.h2}>Recent form</Text>
          <Text style={S.small} numberOfLines={1}>
            Performance score trend across the latest {trend.points.length} matches
          </Text>
        </View>
        <Text style={[S.h2, { color: delta !== null && delta < 0 ? C.accent : C.mint }]}>
          {delta === null ? `${trend.averageAcs ?? '-'} score` : `${delta >= 0 ? '+' : ''}${delta}`}
        </Text>
      </View>
      <View
        style={{
          flexDirection: 'row',
          gap: 5,
          borderBottomWidth: 1,
          borderBottomColor: C.border,
          paddingBottom: 8,
        }}
      >
        {trend.points.map((point) => {
          const height = 8 + (point.acs / max) * 56;
          return (
            <View key={point.id} style={{ flex: 1, alignItems: 'center', gap: 4, minWidth: 0 }}>
              <Text
                style={[S.small, { fontSize: 8.5, fontVariant: ['tabular-nums'] }]}
                numberOfLines={1}
              >
                {Math.round(point.acs)}
              </Text>
              <View style={{ height: 64, width: '100%', justifyContent: 'flex-end' }}>
                <View
                  style={{
                    width: '100%',
                    maxWidth: 24,
                    alignSelf: 'center',
                    height,
                    borderRadius: 6,
                    backgroundColor: color(point.result, C),
                    opacity: point.result === 'UNKNOWN' ? 0.42 : 0.92,
                  }}
                />
              </View>
              <Text style={[S.small, { fontSize: 9, color: color(point.result, C) }]}>
                {point.result === 'WIN'
                  ? 'W'
                  : point.result === 'LOSS'
                    ? 'L'
                    : point.result === 'DRAW'
                      ? 'D'
                      : '-'}
              </Text>
            </View>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Text style={[S.small, { fontSize: 10, letterSpacing: 0.6 }]}>RECORD</Text>
          <Text style={S.h3}>{record}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[S.small, { fontSize: 10, letterSpacing: 0.6 }]}>AVG SCORE</Text>
          <Text style={S.h3}>{trend.averageAcs ?? '-'}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[S.small, { fontSize: 10, letterSpacing: 0.6 }]}>ORDER</Text>
          <Text style={S.h3}>Old → New</Text>
        </View>
      </View>
    </View>
  );
}
