import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import type { MatchDetail } from '../core/types';
import type { MapMetadata, MatchEvent, RoundDetail } from '../core/matchTypes';
import { eventClock, mapPoint, replayPositions } from '../core/matchAnalysis';
import { playerLabel } from '../core/playerNames';
import { Image } from './CachedImage';
import { ModalHeader, ModalPage } from './components';
import { AgentPortrait, EventRow, ROUND_ICONS } from './MatchVisuals';
import type { Navigate } from './explorerTypes';
import { useTheme } from './theme';

const SPEEDS = [0.5, 1, 2, 4];
const TICK_MS = 80;
const KILL_VECTOR_MS = 1800;
const ROUND_END_HOLD_MS = 1500;

function screenAngle(radians: number, map?: MapMetadata): number {
  if (!map?.xMultiplier || !map.yMultiplier) return 0;
  const x = Math.sin(radians) * map.xMultiplier,
    y = Math.cos(radians) * map.yMultiplier;
  return (Math.atan2(y, x) * 180) / Math.PI;
}

export function RoundPanel({
  detail,
  initialRound,
  eventId,
  onBack,
  onNavigate,
  ownId,
}: {
  detail: MatchDetail;
  initialRound: number;
  eventId?: string;
  onBack(): void;
  onNavigate: Navigate;
  ownId?: string;
}) {
  const { C, S } = useTheme();
  const { height: viewportHeight } = useWindowDimensions();
  const replayMapMaxWidth = Math.min(480, Math.max(320, viewportHeight * 0.52));
  const numbers = useMemo(
    () =>
      [
        ...new Set([
          ...detail.rounds.map((r) => r.number),
          ...(detail.analysis?.rounds.map((r) => r.number) ?? []),
        ]),
      ].sort((a, b) => a - b),
    [detail],
  );
  const [roundNumber, setRound] = useState(
    numbers.includes(initialRound) ? initialRound : (numbers[0] ?? 1),
  );
  const [economyOpen, setEconomyOpen] = useState(false),
    [timelineWidth, setTimelineWidth] = useState(300),
    [mapRatio, setMapRatio] = useState(1),
    [mapSize, setMapSize] = useState({ width: 0, height: 0 }),
    [playing, setPlaying] = useState(false),
    [speed, setSpeed] = useState(1),
    [clockMs, setClockMs] = useState<number>();
  const data: RoundDetail = detail.analysis?.rounds.find((r) => r.number === roundNumber) ?? {
    number: roundNumber,
    events: [],
    economy: [],
    telemetry: false,
  };
  const timedEvents = useMemo(
    () =>
      data.events
        .filter((e): e is MatchEvent & { atMs: number } => e.atMs !== undefined)
        .sort((a, b) => a.atMs - b.atMs),
    [data.events],
  );
  const startMs = timedEvents[0]?.atMs ?? 0,
    endMs = (timedEvents.at(-1)?.atMs ?? 0) + (timedEvents.length ? ROUND_END_HOLD_MS : 0);
  const selected = useMemo(() => {
    if (!data.events.length) return undefined;
    if (!timedEvents.length) return data.events[0];
    if (clockMs === undefined) return timedEvents[0];
    return [...timedEvents].reverse().find((event) => event.atMs <= clockMs) ?? timedEvents[0];
  }, [data.events, timedEvents, clockMs]);
  const frameMs = clockMs ?? selected?.atMs ?? 0;
  const summary = detail.rounds.find((r) => r.number === roundNumber);
  const map = detail.analysis?.minimap,
    byId = useMemo(() => new Map(detail.players.map((p) => [p.subject, p])), [detail.players]);
  const pins = useMemo(
    () =>
      replayPositions(data, frameMs)
        .map((pin) => ({ ...pin, point: mapPoint(pin.location, map) }))
        .filter((p) => p.point),
    [data, frameMs, map],
  );
  const current = numbers.indexOf(roundNumber),
    eventIndex = selected ? data.events.indexOf(selected) : -1;
  const maximum = Math.max(1, endMs);
  const color = summary?.winningTeam === detail.teamId ? C.mint : C.accent;
  const clockRef = useRef(clockMs);
  clockRef.current = clockMs;

  useEffect(() => {
    if (clockMs !== undefined || !timedEvents.length) return;
    const requested = eventId ? timedEvents.find((event) => event.id === eventId) : undefined;
    setClockMs((requested ?? timedEvents[0]!).atMs);
  }, [clockMs, timedEvents, eventId]);

  useEffect(() => {
    if (!playing || !timedEvents.length) return;
    const origin = Date.now(),
      originClock = clockRef.current ?? startMs;
    const timer = setInterval(() => {
      const next = originClock + (Date.now() - origin) * speed;
      if (next >= endMs) {
        if (current < numbers.length - 1) {
          clockRef.current = undefined;
          setRound(numbers[current + 1]!);
          setClockMs(undefined);
        } else {
          clockRef.current = endMs;
          setClockMs(endMs);
          setPlaying(false);
        }
      } else {
        clockRef.current = next;
        setClockMs(next);
      }
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [playing, timedEvents.length, startMs, endMs, speed, current, numbers]);

  const navigateRound = (index: number) => {
    if (index < 0 || index >= numbers.length) return;
    setPlaying(false);
    setRound(numbers[index]!);
    setClockMs(undefined);
  };
  const chooseTime = (x: number) => {
    if (!timedEvents.length || timelineWidth <= 0) return;
    setPlaying(false);
    setClockMs(Math.max(0, Math.min(1, x / timelineWidth)) * maximum);
  };
  const step = (delta: number) => {
    setPlaying(false);
    const event = data.events[eventIndex + delta];
    if (event?.atMs !== undefined) setClockMs(event.atMs);
  };
  const togglePlayback = () => {
    if (!timedEvents.length) return;
    if (!playing && frameMs >= endMs) setClockMs(startMs);
    setPlaying((value) => !value);
  };
  const cycleSpeed = () =>
    setSpeed((value) => SPEEDS[(SPEEDS.indexOf(value) + 1) % SPEEDS.length] ?? 1);
  const impactRows = useMemo(
    () =>
      detail.players
        .map((player) => ({
          player,
          economy: data.economy.find((entry) => entry.subject === player.subject),
          stat: data.stats?.find((entry) => entry.subject === player.subject),
        }))
        .filter((row) => row.economy || row.stat),
    [detail.players, data],
  );
  const recentKillVectors = useMemo(
    () =>
      data.events
        .filter(
          (event) =>
            event.kind === 'kill' &&
            event.atMs !== undefined &&
            event.atMs <= frameMs &&
            frameMs - event.atMs <= KILL_VECTOR_MS &&
            event.location &&
            event.actor,
        )
        .flatMap((event) => {
          const actorLocation = event.positions.find((p) => p.subject === event.actor)?.location;
          if (!actorLocation || !event.location) return [];
          const from = mapPoint(actorLocation, map),
            to = mapPoint(event.location, map);
          if (!from || !to || !mapSize.width || !mapSize.height) return [];
          const x1 = from.x * mapSize.width,
            y1 = from.y * mapSize.height,
            x2 = to.x * mapSize.width,
            y2 = to.y * mapSize.height,
            width = Math.max(8, Math.hypot(x2 - x1, y2 - y1));
          return [
            {
              id: event.id,
              actor: event.actor!,
              left: (x1 + x2) / 2 - width / 2,
              top: (y1 + y2) / 2 - 1,
              width,
              angle: (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI,
              opacity: Math.max(0.15, 1 - (frameMs - event.atMs!) / KILL_VECTOR_MS),
            },
          ];
        }),
    [data.events, frameMs, map, mapSize],
  );
  const visibleSpikeEvents = data.events.filter(
    (event) =>
      event.kind !== 'kill' && event.atMs !== undefined && event.atMs <= frameMs && event.location,
  );
  return (
    <ModalPage>
      <ModalHeader title={detail.map} closeLabel="Back from round replay" onClose={onBack} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[S.content, { gap: 14 }]}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: C.surface,
            borderRadius: 18,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous round"
            disabled={current <= 0}
            onPress={() => navigateRound(current - 1)}
            style={{ padding: 14, opacity: current <= 0 ? 0.3 : 1 }}
          >
            <Feather name="chevron-left" size={20} color={C.ink} />
          </Pressable>
          <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
            <Text style={S.h3}>
              Round {roundNumber} / {numbers.length}
            </Text>
            {summary && (
              <Text style={[S.small, { color }]}>
                {summary.winningTeam === detail.teamId ? 'Won' : 'Lost'}
                {data.ceremony && data.ceremony !== 'Default' ? ' · ' + data.ceremony : ''}
              </Text>
            )}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next round"
            disabled={current >= numbers.length - 1}
            onPress={() => navigateRound(current + 1)}
            style={{ padding: 14, opacity: current >= numbers.length - 1 ? 0.3 : 1 }}
          >
            <Feather name="chevron-right" size={20} color={C.ink} />
          </Pressable>
        </View>
        <View
          style={{
            backgroundColor: C.surface,
            borderRadius: 18,
            overflow: 'hidden',
            padding: 8,
            width: '100%',
            maxWidth: replayMapMaxWidth,
            alignSelf: 'center',
          }}
        >
          {map?.minimap ? (
            <View
              testID="round-minimap"
              onLayout={(e) =>
                setMapSize({
                  width: e.nativeEvent.layout.width,
                  height: e.nativeEvent.layout.height,
                })
              }
              style={{ width: '100%', aspectRatio: mapRatio }}
            >
              <Image
                accessibilityLabel={`${detail.map} round minimap`}
                source={{ uri: map.minimap }}
                contentFit="contain"
                transition={0}
                style={{ position: 'absolute', inset: 0 }}
                onLoad={(e) => {
                  if (e.source.width > 0 && e.source.height > 0)
                    setMapRatio(e.source.width / e.source.height);
                }}
              />
              {pins.map((pin) => {
                const p = byId.get(pin.subject);
                return (
                  <Pressable
                    key={pin.subject}
                    testID={`map-player-${pin.subject}`}
                    accessibilityRole="button"
                    accessibilityLabel={`${p ? playerLabel(p, ownId) : 'Player'} - ${pin.lastDeath ? 'earlier death location' : 'last known position'}`}
                    disabled={!p || p.hidden}
                    onPress={() => p && onNavigate({ type: 'player', player: p })}
                    style={{
                      position: 'absolute',
                      left: `${pin.point!.x * 100}%`,
                      top: `${pin.point!.y * 100}%`,
                      width: 38,
                      height: 38,
                      marginLeft: -19,
                      marginTop: -19,
                      alignItems: 'center',
                      justifyContent: 'center',
                      zIndex: pin.subject === selected?.actor ? 3 : pin.lastDeath ? 1 : 2,
                    }}
                  >
                    {pin.viewRadians !== undefined && !pin.lastDeath ? (
                      <View
                        pointerEvents="none"
                        style={{
                          position: 'absolute',
                          width: 38,
                          height: 38,
                          transform: [{ rotate: `${screenAngle(pin.viewRadians, map)}deg` }],
                        }}
                      >
                        <View
                          style={{
                            position: 'absolute',
                            right: -3,
                            top: 17,
                            width: 12,
                            height: 3,
                            borderRadius: 2,
                            backgroundColor: p?.teamId === detail.teamId ? C.mint : C.accent,
                          }}
                        />
                      </View>
                    ) : null}
                    <AgentPortrait
                      player={p}
                      size={26}
                      color={p?.teamId === detail.teamId ? C.mint : C.accent}
                      dead={pin.lastDeath}
                    />
                  </Pressable>
                );
              })}
              {recentKillVectors.map((vector) => (
                <View
                  key={vector.id}
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    left: vector.left,
                    top: vector.top,
                    width: vector.width,
                    height: 2,
                    borderRadius: 1,
                    opacity: vector.opacity,
                    transform: [{ rotate: `${vector.angle}deg` }],
                    backgroundColor:
                      byId.get(vector.actor)?.teamId === detail.teamId ? C.mint : C.accent,
                  }}
                />
              ))}
              {visibleSpikeEvents.map((event) => {
                const p = mapPoint(event.location!, map);
                return p ? (
                  <View
                    key={event.id}
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      left: `${p.x * 100}%`,
                      top: `${p.y * 100}%`,
                      marginLeft: -10,
                      marginTop: -10,
                      width: 20,
                      height: 20,
                      borderRadius: 5,
                      backgroundColor: event.kind === 'defuse' ? C.mint : C.gold,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <MaterialCommunityIcons
                      name={event.kind === 'plant' ? 'bomb' : 'bomb-off'}
                      color={C.background}
                      size={15}
                    />
                  </View>
                ) : null;
              })}
            </View>
          ) : (
            <View style={{ padding: 28, alignItems: 'center', gap: 8 }}>
              <Feather name="map" size={28} color={C.subtle} />
              <Text style={S.small}>Minimap not available for this map.</Text>
            </View>
          )}
        </View>
        <Text style={S.small}>
          {pins.length
            ? 'Approximate positions at this replay time. Lines mark recent eliminations.'
            : selected
              ? 'Player locations are unavailable for this replay frame.'
              : 'No position events are available for this round.'}
        </Text>
        {selected && (
          <>
            <View
              accessibilityRole="adjustable"
              accessibilityLabel="Round event timeline"
              accessibilityValue={{
                min: 1,
                max: data.events.length,
                now: eventIndex + 1,
                text: eventClock(frameMs),
              }}
              accessibilityActions={[
                { name: 'increment', label: 'Next event' },
                { name: 'decrement', label: 'Previous event' },
              ]}
              onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
              onLayout={(e) => setTimelineWidth(e.nativeEvent.layout.width)}
              onStartShouldSetResponder={() => timedEvents.length > 0}
              onMoveShouldSetResponder={() => timedEvents.length > 0}
              onResponderGrant={(e) => chooseTime(e.nativeEvent.locationX)}
              onResponderMove={(e) => chooseTime(e.nativeEvent.locationX)}
              style={{ height: 40, justifyContent: 'center', marginHorizontal: 8 }}
            >
              <View style={{ height: 2, backgroundColor: C.border }} />
              <View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  left: 0,
                  width: `${Math.min(100, (frameMs / maximum) * 100)}%`,
                  height: 2,
                  backgroundColor: C.mint,
                }}
              />
              {timedEvents.map((e) => (
                <View
                  key={e.id}
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    left: `${(e.atMs! / maximum) * 100}%`,
                    marginLeft: -4,
                    width: 8,
                    height: 8,
                    borderRadius: 4,
                    backgroundColor:
                      byId.get(e.actor ?? '')?.teamId === detail.teamId ? C.mint : C.accent,
                  }}
                />
              ))}
              {timedEvents.length > 0 && (
                <View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    left: `${Math.min(100, (frameMs / maximum) * 100)}%`,
                    marginLeft: -7,
                    width: 14,
                    height: 14,
                    borderRadius: 7,
                    backgroundColor: C.ink,
                    borderWidth: 2,
                    borderColor: C.background,
                  }}
                />
              )}
            </View>
            <View style={S.between}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Previous event"
                disabled={eventIndex <= 0}
                onPress={() => step(-1)}
                style={{ padding: 12, opacity: eventIndex <= 0 ? 0.3 : 1 }}
              >
                <Feather name="skip-back" size={19} color={C.ink} />
              </Pressable>
              <View style={{ alignItems: 'center', gap: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Pressable
                    testID="round-playback-toggle"
                    accessibilityRole="button"
                    accessibilityLabel={
                      playing
                        ? 'Pause round replay'
                        : frameMs >= endMs && current >= numbers.length - 1
                          ? 'Restart round replay'
                          : 'Play round replay'
                    }
                    onPress={togglePlayback}
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 19,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: playing ? C.accent : C.mint,
                    }}
                  >
                    <Feather name={playing ? 'pause' : 'play'} size={17} color={C.background} />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Replay speed ${speed} times`}
                    onPress={cycleSpeed}
                    style={{
                      minWidth: 42,
                      height: 30,
                      borderRadius: 15,
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderWidth: 1,
                      borderColor: C.border,
                    }}
                  >
                    <Text style={[S.small, { fontWeight: '700' }]}>{speed}×</Text>
                  </Pressable>
                </View>
                <Text style={[S.h2, { fontVariant: ['tabular-nums'] }]}>{eventClock(frameMs)}</Text>
                <Text style={S.small}>
                  {eventIndex + 1} / {data.events.length} events · 2D replay
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Next event"
                disabled={eventIndex >= data.events.length - 1}
                onPress={() => step(1)}
                style={{ padding: 12, opacity: eventIndex >= data.events.length - 1 ? 0.3 : 1 }}
              >
                <Feather name="skip-forward" size={19} color={C.ink} />
              </Pressable>
            </View>
          </>
        )}
        <Text style={S.h3}>Events</Text>
        {data.events.map((e) => (
          <EventRow
            key={e.id}
            event={e}
            detail={detail}
            selected={selected?.id === e.id}
            ownId={ownId}
            onPress={() => {
              setPlaying(false);
              if (e.atMs !== undefined) setClockMs(e.atMs);
            }}
          />
        ))}
        {!data.events.length && (
          <Text style={S.body}>
            {data.telemetry
              ? 'No recorded eliminations or spike events.'
              : 'Riot provided the result without round events.'}
          </Text>
        )}
        {!!impactRows.length && (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Toggle round impact"
              accessibilityState={{ expanded: economyOpen }}
              onPress={() => setEconomyOpen((v) => !v)}
              style={[S.between, { paddingVertical: 14 }]}
            >
              <Text style={S.h3}>Round impact</Text>
              <Feather
                name={economyOpen ? 'chevron-up' : 'chevron-down'}
                size={18}
                color={C.subtle}
              />
            </Pressable>
            {economyOpen && (
              <View style={{ backgroundColor: C.surface, borderRadius: 16, padding: 12, gap: 12 }}>
                {impactRows.map(({ player: p, economy: e, stat }) => (
                  <View key={p.subject} style={S.row}>
                    <AgentPortrait player={p} size={26} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={S.h3} numberOfLines={1}>
                        {playerLabel(p, ownId)}
                      </Text>
                      <Text style={S.small} numberOfLines={1}>
                        {e?.weaponName ?? 'Weapon unavailable'}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end', flexShrink: 0, maxWidth: 132 }}>
                      {stat?.damage !== undefined ? (
                        <Text style={[S.h3, { color: C.accent }]}>
                          {stat.damage.toLocaleString()} DMG
                        </Text>
                      ) : (
                        <Text style={S.h3}>
                          {e?.loadoutValue !== undefined ? e.loadoutValue.toLocaleString() : '-'}
                        </Text>
                      )}
                      <Text style={S.small} numberOfLines={1}>
                        {[
                          stat?.kills !== undefined ? `${stat.kills}K` : undefined,
                          stat?.headshots || stat?.bodyshots || stat?.legshots
                            ? `${stat?.headshots ?? 0}H/${stat?.bodyshots ?? 0}B/${stat?.legshots ?? 0}L`
                            : undefined,
                          stat?.score !== undefined
                            ? `${stat.score.toLocaleString()} score`
                            : undefined,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                      {(e?.loadoutValue !== undefined || e?.remaining !== undefined) && (
                        <Text style={S.small} numberOfLines={1}>
                          {[
                            e?.loadoutValue !== undefined
                              ? `${e.loadoutValue.toLocaleString()} loadout`
                              : undefined,
                            e?.remaining !== undefined
                              ? `${e.remaining.toLocaleString()} left`
                              : undefined,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </Text>
                      )}
                    </View>
                  </View>
                ))}
              </View>
            )}
          </>
        )}
        {detail.analysis?.truncated && (
          <Text style={S.small}>This unusually large report has been shortened.</Text>
        )}
      </ScrollView>
    </ModalPage>
  );
}
