import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Image } from './CachedImage';
import { Button, SectionHeader } from './components';
import { useTheme } from './theme';
import type { AppModel } from '../state/useApp';
import type { CatalogItem, LiveGame } from '../core/types';
import { safeError } from '../core/validation';
import { agentLocked, lockedAgentIds } from '../core/agentSelect';

type Choice = { item: CatalogItem; locked: boolean };

function sameAgent(item: CatalogItem, id?: string, name?: string): boolean {
  if (id && [item.id.toLowerCase(), item.canonicalId.toLowerCase()].includes(id.toLowerCase()))
    return true;
  return !!name && item.name.toLowerCase() === name.toLowerCase();
}

export function AgentSelectPanel({ model, game }: { model: AppModel; game: LiveGame }) {
  const { C, S } = useTheme();
  const [busy, setBusy] = useState<string | null>(null),
    [error, setError] = useState<string | null>(null),
    [armLock, setArmLock] = useState(false),
    [confirmQuit, setConfirmQuit] = useState(false),
    [gridWidth, setGridWidth] = useState(0);
  const self = game.players?.find((player) => player.self);
  const lockedIn = self?.selection === 'locked';
  const safeMode = !model.active?.demo && model.settings?.safeMode === true;
  const collection =
    !model.active?.demo && model.snapshot?.collection.status === 'ready'
      ? model.snapshot.collection.data
      : undefined;
  const [directOwnership, setDirectOwnership] = useState<{
    account?: string;
    ids: Set<string>;
  } | null>(null);
  useEffect(() => {
    const account = model.active?.puuid;
    if (!account || model.active?.demo) {
      setDirectOwnership(null);
      return;
    }
    let alive = true;
    setDirectOwnership(null);
    model
      .ownedAgentIds(true)
      .then((ids) => {
        if (alive && model.active?.puuid === account) setDirectOwnership({ account, ids });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [model.active?.puuid, model.active?.demo, model.ownedAgentIds, game.matchId]);
  const ownershipReady = directOwnership?.account === model.active?.puuid;
  const owned = useMemo(() => {
    const set = new Set(
      (collection ?? [])
        .filter((item) => item.kind === 'agent')
        .flatMap((item) => [item.id.toLowerCase(), item.canonicalId.toLowerCase()]),
    );
    if (ownershipReady) for (const id of directOwnership!.ids) set.add(id.toLowerCase());
    if (self?.agentId) set.add(self.agentId.toLowerCase());
    return set;
  }, [collection, directOwnership, ownershipReady, self?.agentId]);
  const lockedByOthers = useMemo(
    () => lockedAgentIds(game.players ?? [], self),
    [game.players, self],
  );
  const choices = useMemo<Choice[]>(
    () =>
      Object.values(model.catalog.items)
        .filter((item) => item.kind === 'agent' && !item.name.startsWith('Unresolved'))
        .map((item) => ({
          item,
          locked: agentLocked(item, owned, lockedByOthers),
        }))
        .sort(
          (a, b) => Number(a.locked) - Number(b.locked) || a.item.name.localeCompare(b.item.name),
        ),
    [model.catalog.items, lockedByOthers, owned],
  );
  const selected = choices.find((choice) => sameAgent(choice.item, self?.agentId, self?.agent));
  const choose = async (choice: Choice, lock: boolean) => {
    if (!game.matchId || busy || lockedIn || choice.locked || safeMode) return;
    const key = `${choice.item.id}:${lock ? 'lock' : 'select'}`;
    setBusy(key);
    setError(null);
    try {
      await model.selectAgent(game.matchId, choice.item.id, lock);
      setArmLock(false);
    } catch (reason) {
      setError(safeError(reason).message);
    } finally {
      setBusy(null);
    }
  };
  const quit = async () => {
    if (!game.matchId || busy || safeMode) return;
    if (!confirmQuit) {
      setConfirmQuit(true);
      return;
    }
    setBusy('quit');
    setError(null);
    try {
      await model.quitMatch(game.matchId);
    } catch (reason) {
      setError(safeError(reason).message);
      setConfirmQuit(false);
    } finally {
      setBusy(null);
    }
  };
  if (!choices.length) return null;
  return (
    <View style={{ gap: 12 }}>
      <SectionHeader
        title="Choose your agent"
        detail={
          lockedIn ? 'Locked in' : selected ? `Hovering ${selected.item.name}` : 'Not selected'
        }
      />
      <View style={[S.card, { gap: 12 }]}>
        <Text style={[S.small, { fontSize: 11 }]}>
          {safeMode
            ? 'Safe Mode is on. Agent changes and quitting are read-only until you turn it off in Settings.'
            : 'Tap an agent to hover. Use the confirmation button, or press and hold an agent, to lock in. Outpost never selects or locks automatically.'}
        </Text>
        <View
          onLayout={(event) => setGridWidth(event.nativeEvent.layout.width)}
          style={{ flexDirection: 'row', flexWrap: 'wrap', gap: gridWidth < 300 ? 6 : 8 }}
        >
          {choices.map((choice) => {
            const current = sameAgent(choice.item, self?.agentId, self?.agent),
              selectedState = current && self?.selection === 'selected',
              lockedState = current && lockedIn,
              disabled = lockedIn || choice.locked || !!busy || safeMode,
              key = `${choice.item.id}:select`;
            return (
              <Pressable
                key={choice.item.id}
                testID={`agent-choice-${choice.item.name.replace(/\s+/g, '-').toLowerCase()}`}
                accessibilityRole="button"
                accessibilityLabel={`${choice.locked ? 'Locked' : current ? 'Selected' : 'Select'} ${choice.item.name}`}
                accessibilityHint="Tap to hover this agent. Press and hold to lock in."
                accessibilityState={{ disabled, selected: current }}
                disabled={disabled}
                delayLongPress={550}
                onPress={() => void choose(choice, false)}
                onLongPress={() => void choose(choice, true)}
                style={({ pressed }) => ({
                  width: gridWidth ? (gridWidth - (gridWidth < 300 ? 24 : 32)) / 5 : 56,
                  minHeight: 72,
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 4,
                  borderRadius: 13,
                  borderWidth: 1,
                  borderColor: lockedState ? C.mint : selectedState ? C.accent : C.border,
                  backgroundColor: lockedState
                    ? `${C.mint}18`
                    : selectedState
                      ? `${C.accent}18`
                      : C.raised,
                  opacity: choice.locked ? 0.34 : pressed ? 0.72 : 1,
                })}
              >
                {busy === key ? (
                  <ActivityIndicator color={C.accent} size="small" />
                ) : choice.item.image ? (
                  <Image
                    source={{ uri: choice.item.image }}
                    contentFit="contain"
                    style={{ width: 42, height: 42 }}
                    transition={0}
                  />
                ) : (
                  <Feather name="user" size={26} color={C.subtle} />
                )}
                <Text
                  numberOfLines={1}
                  style={[
                    S.small,
                    {
                      fontSize: 9.5,
                      fontWeight: current ? '800' : '600',
                      color: lockedState ? C.mint : current ? C.accent : C.ink,
                    },
                  ]}
                >
                  {choice.item.name}
                </Text>
                {choice.locked ? <Feather name="lock" size={9} color={C.subtle} /> : null}
              </Pressable>
            );
          })}
        </View>
        {error ? <Text style={[S.small, { color: C.accent }]}>{error}</Text> : null}
      </View>
      {selected && !lockedIn ? (
        <View style={{ gap: 6 }}>
          <Button
            title={armLock ? `Confirm lock ${selected.item.name}` : `Lock ${selected.item.name}`}
            label={
              armLock
                ? `Confirm locking ${selected.item.name} for this match`
                : `Prepare to lock ${selected.item.name}`
            }
            icon="check-circle"
            disabled={!!busy || selected.locked || safeMode}
            onPress={() => {
              if (!armLock) {
                setArmLock(true);
                return;
              }
              void choose(selected, true);
            }}
          />
          <Text style={[S.small, { fontSize: 11, textAlign: 'center' }]}>
            {armLock
              ? 'Locking cannot be undone in VALORANT.'
              : 'Locking asks for one confirmation.'}
          </Text>
        </View>
      ) : null}
      <View style={{ gap: 6 }}>
        <Button
          title={confirmQuit ? 'Confirm quit match' : 'Quit match'}
          label={confirmQuit ? 'Confirm leaving this agent select' : 'Leave this agent select'}
          secondary={!confirmQuit}
          icon="log-out"
          disabled={!!busy || safeMode}
          onPress={() => void quit()}
        />
        {confirmQuit ? (
          <Text style={[S.small, { color: C.gold, fontSize: 11, textAlign: 'center' }]}>
            Leaving may cause a queue penalty. Tap again only if you mean it.
          </Text>
        ) : null}
      </View>
    </View>
  );
}
