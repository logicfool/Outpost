import React, { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AppModel } from '../state/useApp';
import type { MapRating } from '../core/mapRatings';
import { Image } from './CachedImage';
import { Badge, Empty, ModalHeader, ModalPage, ProgressBar } from './components';
import { RankComparisonColumns } from './RankCard';
import { Skeleton } from './Skeleton';
import { useNavInset } from './NavInsets';
import { useTheme } from './theme';
import { safeError } from '../core/validation';

function rate(value?: number): string {
  return value === undefined ? '-' : `${value.toFixed(1)}%`;
}
function MapRatingCard({ entry }: { entry: MapRating }) {
  const { C, S } = useTheme();
  return (
    <View style={S.card}>
      <View style={S.row}>
        {entry.mapImage ? (
          <Image
            source={{ uri: entry.mapImage }}
            contentFit="cover"
            style={{ width: 84, height: 54, borderRadius: 12, backgroundColor: C.raised }}
          />
        ) : (
          <View
            style={{
              width: 84,
              height: 54,
              borderRadius: 12,
              backgroundColor: C.raised,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Feather name="map" size={22} color={C.subtle} />
          </View>
        )}
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <View style={S.between}>
            <Text style={[S.h3, { flex: 1 }]} numberOfLines={1}>
              {entry.map}
            </Text>
            <Text style={[S.h2, { color: C.accent, fontVariant: ['tabular-nums'] }]}>
              {entry.rating.toFixed(0)}
            </Text>
          </View>
          <View style={S.between}>
            <Text style={[S.small, { fontVariant: ['tabular-nums'] }]} numberOfLines={1}>
              {entry.totalGames} {entry.totalGames === 1 ? 'game' : 'games'}
            </Text>
            {entry.topAgents.length > 0 ? (
              <View style={{ flexDirection: 'row', gap: 4 }}>
                {entry.topAgents.slice(0, 3).map((agent) =>
                  agent.image ? (
                    <View
                      key={agent.id}
                      style={{
                        width: 22,
                        height: 22,
                        borderRadius: 6,
                        backgroundColor: C.raised,
                        overflow: 'hidden',
                      }}
                    >
                      <Image
                        accessibilityLabel={agent.name}
                        source={{ uri: agent.image }}
                        contentFit="cover"
                        style={{ width: 22, height: 22 }}
                      />
                    </View>
                  ) : null,
                )}
              </View>
            ) : null}
          </View>
          <ProgressBar value={Math.max(15, entry.rating)} max={500} />
        </View>
      </View>
      <View
        style={{
          flexDirection: 'row',
          gap: 8,
          borderTopWidth: 1,
          borderTopColor: C.border,
          paddingTop: 10,
        }}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[S.small, { fontSize: 10, letterSpacing: 0.6 }]} numberOfLines={1}>
            WIN
          </Text>
          <Text style={[S.h3, { fontVariant: ['tabular-nums'] }]} numberOfLines={1}>
            {rate(entry.winRatePct)}
          </Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[S.small, { fontSize: 10, letterSpacing: 0.6 }]} numberOfLines={1}>
            ATTACK
          </Text>
          <Text style={[S.h3, { fontVariant: ['tabular-nums'] }]} numberOfLines={1}>
            {rate(entry.attackWinRatePct)}
          </Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[S.small, { fontSize: 10, letterSpacing: 0.6 }]} numberOfLines={1}>
            DEFENSE
          </Text>
          <Text style={[S.h3, { fontVariant: ['tabular-nums'] }]} numberOfLines={1}>
            {rate(entry.defenseWinRatePct)}
          </Text>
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
          <Skeleton kind="row" count={2} label="Loading map ratings" />
        ) : mapState.status === 'error' ? (
          <Empty title="Map ratings unavailable" detail={mapState.message} icon="alert-circle" />
        ) : mapState.data.length ? (
          mapState.data.map((entry) => <MapRatingCard key={entry.mapId} entry={entry} />)
        ) : (
          <Empty
            title="No map ratings yet"
            detail="Play Competitive or Premier this act to build per-map scores."
            icon="map"
          />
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
                style={[S.card, act.current && { borderColor: `${C.accent}99`, borderWidth: 1.5 }]}
              >
                <View style={S.between}>
                  <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                    <Text style={S.h2} numberOfLines={1}>
                      {act.name}
                    </Text>
                    <Text style={[S.small, { fontVariant: ['tabular-nums'] }]}>
                      {act.wins}W / {losses}L ·{' '}
                      {act.games ? `${((act.wins * 100) / act.games).toFixed(1)}%` : '-'} win rate
                    </Text>
                  </View>
                  {act.current ? <Badge text="CURRENT" color={C.violet} /> : null}
                </View>
                <View style={S.divider} />
                <RankComparisonColumns
                  left={{
                    label: 'END OF ACT',
                    name: act.tierName,
                    image: act.image,
                    detail: `${act.rr ?? '-'} RR`,
                    fallbackIcon: 'award',
                  }}
                  right={{
                    label: 'ACT PEAK',
                    name: act.peakName ?? act.tierName,
                    image: act.peakImage ?? act.image,
                    fallbackIcon: 'trending-up',
                  }}
                />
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
