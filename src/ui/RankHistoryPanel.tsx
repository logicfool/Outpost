import React, { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AppModel } from '../state/useApp';
import type { MapRating } from '../core/mapRatings';
import { Image } from './CachedImage';
import { Badge, Empty, ModalHeader, ModalPage } from './components';
import { useNavInset } from './NavInsets';
import { useTheme } from './theme';
import { safeError } from '../core/validation';

function rate(value?: number): string {
  return value === undefined ? '-' : `${value.toFixed(1)}%`;
}
function MapRatingCard({ entry }: { entry: MapRating }) {
  const { C, S } = useTheme();
  const progress = Math.max(0.03, Math.min(1, entry.rating / 500));
  return (
    <View style={S.card}>
      <View style={S.row}>
        {entry.mapImage ? (
          <Image
            source={{ uri: entry.mapImage }}
            contentFit="cover"
            style={{ width: 86, height: 54, borderRadius: 12, backgroundColor: C.border }}
          />
        ) : (
          <View
            style={{
              width: 86,
              height: 54,
              borderRadius: 12,
              backgroundColor: C.border,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Feather name="map" size={22} color={C.subtle} />
          </View>
        )}
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <View style={S.between}>
            <Text style={S.h3} numberOfLines={1}>
              {entry.map}
            </Text>
            <Text style={[S.h2, { color: C.accent }]}>{entry.rating.toFixed(0)}</Text>
          </View>
          <Text style={S.small}>Map rating · {entry.totalGames} games</Text>
          <View
            style={{
              height: 5,
              borderRadius: 999,
              backgroundColor: C.border,
              overflow: 'hidden',
              marginTop: 4,
            }}
          >
            <View
              style={{
                width: `${progress * 100}%`,
                height: '100%',
                borderRadius: 999,
                backgroundColor: C.accent,
              }}
            />
          </View>
        </View>
      </View>
      <View style={S.row}>
        <View style={{ flex: 1 }}>
          <Text style={S.small}>WIN</Text>
          <Text style={S.h3}>{rate(entry.winRatePct)}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={S.small}>ATTACK</Text>
          <Text style={S.h3}>{rate(entry.attackWinRatePct)}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={S.small}>DEFENSE</Text>
          <Text style={S.h3}>{rate(entry.defenseWinRatePct)}</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 4 }}>
          {entry.topAgents
            .slice(0, 3)
            .map((agent) =>
              agent.image ? (
                <Image
                  key={agent.id}
                  accessibilityLabel={agent.name}
                  source={{ uri: agent.image }}
                  contentFit="contain"
                  style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: C.border }}
                />
              ) : null,
            )}
        </View>
      </View>
    </View>
  );
}

export function RankHistoryPanel({ model, onBack }: { model: AppModel; onBack(): void }) {
  const { C, S } = useTheme();
  const bottom = useNavInset();
  const rank = model.snapshot?.rank.status === 'ready' ? model.snapshot.rank.data : undefined;
  const acts = rank?.career?.find((entry) => entry.queue === 'competitive')?.acts ?? [];
  const [mapState, setMapState] = useState<
    | { status: 'loading' }
    | { status: 'ready'; data: MapRating[] }
    | { status: 'error'; message: string }
  >({ status: 'loading' });
  useEffect(() => {
    let cancelled = false;
    setMapState({ status: 'loading' });
    model
      .mapRatings()
      .then((data) => {
        if (!cancelled) setMapState({ status: 'ready', data });
      })
      .catch((error) => {
        if (!cancelled) setMapState({ status: 'error', message: safeError(error).message });
      });
    return () => {
      cancelled = true;
    };
  }, [model.mapRatings, model.active?.puuid, rank?.seasonId]);
  return (
    <ModalPage>
      <ModalHeader title="Rank History" closeLabel="Back from rank history" onClose={onBack} />
      <ScrollView contentContainerStyle={[S.content, { paddingBottom: bottom + 24 }]}>
        <View style={{ gap: 4 }}>
          <Text style={S.eyebrow}>MAP RATINGS</Text>
          <Text style={S.small}>Private per-map scores from Competitive and Premier.</Text>
        </View>
        {mapState.status === 'loading' ? (
          <View style={S.card}>
            <Text style={S.body}>Loading map ratings…</Text>
          </View>
        ) : mapState.status === 'error' ? (
          <View style={S.card}>
            <Text style={S.h3}>Map ratings unavailable</Text>
            <Text style={S.small}>{mapState.message}</Text>
          </View>
        ) : mapState.data.length ? (
          mapState.data.map((entry) => <MapRatingCard key={entry.mapId} entry={entry} />)
        ) : (
          <View style={S.card}>
            <Text style={S.h3}>No map ratings yet</Text>
            <Text style={S.small}>
              Play Competitive or Premier this act to build per-map scores.
            </Text>
          </View>
        )}
        <View style={{ gap: 4, marginTop: 4 }}>
          <Text style={S.eyebrow}>ACT HISTORY</Text>
        </View>
        {acts.length ? (
          acts.map((act) => {
            const losses = Math.max(0, act.games - act.wins);
            return (
              <View
                key={act.seasonId}
                style={[S.card, act.current && { borderColor: C.accent, borderWidth: 1.5 }]}
              >
                <View style={S.between}>
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={S.h2}>{act.name}</Text>
                    <Text style={S.small}>
                      {act.wins}W / {losses}L ·{' '}
                      {act.games ? `${((act.wins * 100) / act.games).toFixed(1)}%` : '-'} win rate
                    </Text>
                  </View>
                  {act.current ? <Badge text="CURRENT" color={C.accent} /> : null}
                </View>
                <View style={[S.row, { alignItems: 'stretch' }]}>
                  <View style={{ flex: 1, alignItems: 'center', gap: 5 }}>
                    <Text style={S.small}>END OF ACT</Text>
                    {act.image ? (
                      <Image
                        source={{ uri: act.image }}
                        contentFit="contain"
                        style={{ width: 62, height: 62 }}
                      />
                    ) : (
                      <Feather name="award" size={42} color={C.subtle} />
                    )}
                    <Text style={S.h3}>{act.tierName}</Text>
                    <Text style={S.small}>{act.rr ?? '-'} RR</Text>
                  </View>
                  <View style={{ width: 1, backgroundColor: C.border }} />
                  <View style={{ flex: 1, alignItems: 'center', gap: 5 }}>
                    <Text style={S.small}>ACT PEAK</Text>
                    {(act.peakImage ?? act.image) ? (
                      <Image
                        source={{ uri: act.peakImage ?? act.image }}
                        contentFit="contain"
                        style={{ width: 62, height: 62 }}
                      />
                    ) : (
                      <Feather name="trending-up" size={42} color={C.subtle} />
                    )}
                    <Text style={S.h3}>{act.peakName ?? act.tierName}</Text>
                    <Text style={S.small}>Peak rank</Text>
                  </View>
                </View>
                {(act.smallArt ?? act.peakSmallArt) ? (
                  <Image
                    accessibilityLabel={`${act.name} act rank badge`}
                    source={{ uri: act.peakSmallArt ?? act.smallArt }}
                    contentFit="contain"
                    style={{ width: '100%', height: 70 }}
                  />
                ) : null}
              </View>
            );
          })
        ) : (
          <Empty
            title="No rank history yet"
            detail="Complete ranked matches to build an act history."
            icon="award"
          />
        )}
      </ScrollView>
    </ModalPage>
  );
}
