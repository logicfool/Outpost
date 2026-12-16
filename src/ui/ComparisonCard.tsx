import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { comparisonMetrics, comparisonValue } from '../core/comparison';
import { hydrateMatchSummary } from '../core/maps';
import { performanceSummary, type PerformanceSummary } from '../core/performance';
import type { AppModel } from '../state/useApp';
import { useMatchPreviews } from '../state/useMatchPreviews';
import { useTheme } from './theme';

export function ComparisonCard({
  model,
  opponent,
}: {
  model: AppModel;
  opponent: PerformanceSummary;
}) {
  const { C, S } = useTheme(),
    [open, setOpen] = useState(false),
    previews = useMatchPreviews(model);
  const ownMatches = useMemo(
    () =>
      (model.snapshot?.matches.status === 'ready' ? model.snapshot.matches.data : []).map((row) =>
        hydrateMatchSummary(model.catalog, row),
      ),
    [model.snapshot?.matches, model.catalog.maps],
  );
  const comparisonMatches = useMemo(() => ownMatches.slice(0, 8), [ownMatches]);
  useEffect(() => {
    if (open && comparisonMatches.length)
      previews.preload(comparisonMatches.map((match) => match.id));
  }, [open, comparisonMatches, previews.preload]);
  const you = useMemo(
    () =>
      performanceSummary(
        comparisonMatches.map((summary) => ({ summary, detail: previews.details[summary.id] })),
        model.active?.puuid ?? '',
      ),
    [comparisonMatches, previews.details, model.active?.puuid],
  );
  const rows = useMemo(() => comparisonMetrics(you, opponent), [you, opponent]);
  if (!opponent.games) return null;
  const loading = open && comparisonMatches.some((match) => !previews.details[match.id]);
  return (
    <View style={[S.card, { gap: 0 }]} testID="comparison-card">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={open ? 'Hide player comparison' : 'Compare player with you'}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((value) => !value)}
        style={[S.between, { paddingVertical: 2 }]}
      >
        <View style={{ gap: 2 }}>
          <Text style={[S.small, { fontSize: 10, letterSpacing: 0.8 }]}>COMPARISON</Text>
          <Text style={S.h2}>Compare with you</Text>
        </View>
        <Feather name={open ? 'chevron-up' : 'chevron-down'} size={19} color={C.subtle} />
      </Pressable>
      {open && (
        <View style={{ gap: 14, paddingTop: 14 }}>
          {rows.map((row) => {
            const youShare = Math.max(row.you ?? 0, 0.001),
              opponentShare = Math.max(row.opponent ?? 0, 0.001);
            return (
              <View key={row.key} style={{ gap: 7 }}>
                <View style={S.between}>
                  <Text style={S.small}>{row.label}</Text>
                  <Text style={S.small}>
                    <Text style={{ color: row.better === 'you' ? C.mint : C.ink }}>
                      {comparisonValue(row, 'you')}
                    </Text>
                    {'  ·  '}
                    <Text style={{ color: row.better === 'opponent' ? C.accent : C.ink }}>
                      {comparisonValue(row, 'opponent')}
                    </Text>
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 5, height: 7 }}>
                  <View
                    style={{
                      flexGrow: youShare,
                      flexBasis: 0,
                      borderRadius: 5,
                      backgroundColor: row.better === 'you' ? C.mint : C.blue,
                    }}
                  />
                  <View
                    style={{
                      flexGrow: opponentShare,
                      flexBasis: 0,
                      borderRadius: 5,
                      backgroundColor: row.better === 'opponent' ? C.accent : C.violet,
                    }}
                  />
                </View>
              </View>
            );
          })}
          <Text style={S.small}>
            {loading
              ? 'Downloading your recent reports for comparison…'
              : 'You are the blue bar; this player is the violet bar. Latest unfiltered reports are compared; missing values are excluded.'}
          </Text>
        </View>
      )}
    </View>
  );
}
