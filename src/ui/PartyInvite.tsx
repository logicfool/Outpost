import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { partyInviteBlock } from '../core/party';
import type { Party } from '../core/partyTypes';
import type { PlayerRef } from '../core/playerTypes';
import type { Section } from '../core/types';
import { safeError } from '../core/validation';
import { getRuntime } from '../platform/runtime';
import type { AppModel } from '../state/useApp';
import { Badge, Button } from './components';
import { useTheme } from './theme';

export type PartyInviteState = {
  status: 'idle' | 'sending' | 'sent' | 'error';
  message?: string;
};

const inviteMemory = new Map<string, PartyInviteState>();
const inviteListeners = new Set<() => void>();
const inviteKey = (accountId: string, subject: string) => `${accountId}:${subject}`;
const inviteSnapshot = (accountId?: string) =>
  Object.fromEntries(
    [...inviteMemory]
      .filter(([key]) => key.startsWith(`${accountId}:`))
      .map(([key, value]) => [key.slice(`${accountId}:`.length), value]),
  );
const writeInviteMemory = (accountId: string, subject: string, state: PartyInviteState) => {
  inviteMemory.set(inviteKey(accountId, subject), state);
  if (inviteMemory.size > 200) inviteMemory.delete(inviteMemory.keys().next().value!);
  for (const listener of inviteListeners) listener();
};

export interface PartyInviteController {
  party?: Party;
  error?: string;
  stateFor(player: PlayerRef): PartyInviteState;
  invite(player: PlayerRef): Promise<boolean>;
  refresh(): void;
}

export function usePartyInviteActions(model: AppModel, active = true): PartyInviteController {
  const accountId = model.active?.puuid,
    demo = !!model.active?.demo;
  const [section, setSection] = useState<Section<Party>>();
  const [states, setStates] = useState<Record<string, PartyInviteState>>({});
  const [error, setError] = useState<string>();

  useEffect(() => {
    setSection(undefined);
    setError(undefined);
    const sync = () => setStates(inviteSnapshot(accountId));
    sync();
    inviteListeners.add(sync);
    return () => {
      inviteListeners.delete(sync);
    };
  }, [accountId]);

  const load = useCallback(async () => {
    if (!accountId || demo) return;
    try {
      setSection(await (await getRuntime()).party(accountId, false));
    } catch {
      // The invite command reloads the party and reports a precise error on submission.
    }
  }, [accountId, demo]);

  useEffect(() => {
    if (active) void load();
  }, [active, load]);

  const invite = useCallback(
    async (player: PlayerRef) => {
      if (!accountId || player.hidden || player.subject === accountId) return false;
      if (!player.name?.trim() || !player.tag?.trim()) return false;
      writeInviteMemory(accountId, player.subject, { status: 'sending' });
      setError(undefined);
      if (demo) {
        writeInviteMemory(accountId, player.subject, { status: 'sent' });
        return true;
      }
      try {
        const data = await (
          await getRuntime()
        ).partyCommand(accountId, (client) =>
          client.invitePlayer(player.name.trim(), player.tag.trim().replace(/^#/, '')),
        );
        setSection({ status: 'ready', data, fetchedAt: Date.now() });
        writeInviteMemory(accountId, player.subject, { status: 'sent' });
        return true;
      } catch (reason) {
        const error = safeError(reason);
        setError(error.message);
        writeInviteMemory(accountId, player.subject, {
          status: 'error',
          message: error.message,
        });
        return false;
      }
    },
    [accountId, demo],
  );

  const stateFor = useCallback(
    (player: PlayerRef) => states[player.subject] ?? { status: 'idle' as const },
    [states],
  );
  const refresh = useCallback(() => void load(), [load]);
  return useMemo(
    () => ({
      party: section?.status === 'ready' ? section.data : undefined,
      error,
      stateFor,
      invite,
      refresh,
    }),
    [section, error, stateFor, invite, refresh],
  );
}

function inviteCopy(block: ReturnType<typeof partyInviteBlock>, state: PartyInviteState) {
  if (state.status === 'sending') return { title: 'Inviting…', icon: 'loader' as const };
  if (state.status === 'sent') return { title: 'Invite sent', icon: 'check' as const };
  if (block === 'member') return { title: 'In your party', icon: 'check-circle' as const };
  if (block === 'full') return { title: 'Party full', icon: 'users' as const };
  if (block === 'not-manager') return { title: 'Leader or mod only', icon: 'lock' as const };
  return { title: 'Invite to party', icon: 'user-plus' as const };
}

export function PartyInviteButton({
  model,
  player,
  invites,
  compact = false,
  showError = true,
}: {
  model: AppModel;
  player: PlayerRef;
  invites: PartyInviteController;
  compact?: boolean;
  showError?: boolean;
}) {
  const { C, S } = useTheme();
  const block = partyInviteBlock(invites.party, player, model.active?.puuid);
  const state = invites.stateFor(player);
  if (block === 'self' || block === 'hidden' || block === 'missing-riot-id') return null;
  if (block === 'member') return compact ? null : <Badge text="IN PARTY" color={C.mint} />;
  const copy = inviteCopy(block, state);
  const disabled =
    state.status === 'sending' ||
    state.status === 'sent' ||
    block === 'full' ||
    block === 'not-manager';
  const target = `${player.name}${player.tag ? ` #${player.tag}` : ''}`;
  const label =
    state.status === 'sent'
      ? `Invite sent to ${target}`
      : state.status === 'error'
        ? `Retry party invite for ${target}`
        : block === 'full'
          ? `Cannot invite ${target}; party is full`
          : block === 'not-manager'
            ? `Cannot invite ${target}; leader or moderator only`
            : `Invite ${target} to party`;
  const send = () => void invites.invite(player);

  if (compact)
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled, busy: state.status === 'sending' }}
        disabled={disabled}
        onPress={send}
        hitSlop={3}
        style={{ width: 36, height: 44, alignItems: 'center', justifyContent: 'center' }}
      >
        {state.status === 'sending' ? (
          <ActivityIndicator size="small" color={C.accent} />
        ) : (
          <Feather
            name={state.status === 'sent' ? 'check' : 'user-plus'}
            size={19}
            color={disabled ? (state.status === 'sent' ? C.mint : C.subtle) : C.accent}
          />
        )}
      </Pressable>
    );

  return (
    <View style={{ gap: 7 }}>
      <Button
        title={copy.title}
        label={label}
        icon={copy.icon === 'loader' ? 'user-plus' : copy.icon}
        secondary={state.status !== 'sent'}
        disabled={disabled}
        onPress={send}
      />
      {showError && state.status === 'error' && state.message ? (
        <Text accessibilityRole="alert" style={[S.small, { color: C.gold }]}>
          {state.message}
        </Text>
      ) : null}
    </View>
  );
}
