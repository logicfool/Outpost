import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { demoParty } from '../core/demo';
import { valorantClientRunning } from '../core/party';
import type { Party } from '../core/partyTypes';
import type { RiotClient } from '../core/riot';
import type { Section } from '../core/types';
import { AppError, safeError } from '../core/validation';
import { getRuntime } from '../platform/runtime';
import type { AppModel } from './useApp';

export const PARTY_POLL_MS = 10000;

export interface PartyModel {
  section: Section<Party> | undefined;
  busy: boolean;
  working: string | null;
  error: string | null;
  gameOffline: boolean;
  nextRefreshAt?: number;
  refresh(): void;
  run(action: string, command: (client: RiotClient) => Promise<Party>): Promise<boolean>;
  dismissError(): void;
}

export function useParty(model: AppModel, active: boolean): PartyModel {
  const accountId = model.active?.puuid,
    demo = !!model.active?.demo;
  const [section, setSection] = useState<Section<Party> | undefined>(undefined);
  const [nextRefreshAt, setNextRefreshAt] = useState<number | undefined>(undefined);
  const [busy, setBusy] = useState(false),
    [working, setWorking] = useState<string | null>(null),
    [error, setError] = useState<string | null>(null);
  const generation = useRef(0),
    inFlight = useRef(false),
    eligibleCache = useRef<string[]>([]);
  const valorantRunning = demo ? true : valorantClientRunning(model.chat.selfPresence);
  const gameOffline = valorantRunning === false;
  const autoDetect = model.settings?.autoDetect !== false;
  const sectionRef = useRef(section);
  sectionRef.current = section;

  useEffect(() => {
    generation.current++;
    eligibleCache.current = [];
    setSection(undefined);
    setError(null);
    setWorking(null);
  }, [accountId]);

  const load = useCallback(
    async (fresh: boolean) => {
      if (!accountId || inFlight.current) return;
      const stamp = generation.current;
      inFlight.current = true;
      setBusy(true);
      try {
        let next = demo
          ? { status: 'ready' as const, data: demoParty(Date.now()), fetchedAt: Date.now() }
          : await (await getRuntime()).party(accountId, fresh);
        if (next.status === 'ready') {
          if (next.data.eligibleQueues.length) eligibleCache.current = next.data.eligibleQueues;
          else if (eligibleCache.current.length)
            next = { ...next, data: { ...next.data, eligibleQueues: eligibleCache.current } };
        }
        if (stamp === generation.current) setSection(next);
      } catch (reason) {
        const e = safeError(reason);
        if (stamp === generation.current)
          setSection({ status: 'error', code: e.code, message: e.message });
      } finally {
        inFlight.current = false;
        if (stamp === generation.current) setBusy(false);
      }
    },
    [accountId, demo],
  );

  useEffect(() => {
    if (!active || !accountId || gameOffline || !autoDetect) return;
    void load(false);
    setNextRefreshAt(Date.now() + PARTY_POLL_MS);

    const timer = setInterval(() => {
      if (AppState.currentState !== 'active') return;
      const current = sectionRef.current;
      if (
        current?.status === 'error' &&
        current.code === 'PARTY_ABSENT' &&
        valorantRunning !== true
      ) {
        setNextRefreshAt(undefined);
        return;
      }
      setNextRefreshAt(Date.now() + PARTY_POLL_MS);
      void load(false);
    }, PARTY_POLL_MS);
    return () => {
      clearInterval(timer);
      setNextRefreshAt(undefined);
    };
  }, [active, accountId, load, gameOffline, valorantRunning, autoDetect]);

  const refresh = useCallback(() => {
    void load(true);
  }, [load]);

  const run = useCallback(
    async (action: string, command: (client: RiotClient) => Promise<Party>) => {
      if (!accountId || working) return false;
      const stamp = generation.current;
      setWorking(action);
      setError(null);
      try {
        const queueMutation =
          action === 'ready' ||
          action === 'start' ||
          action === 'stop' ||
          action === 'range' ||
          action.startsWith('queue:');
        if (queueMutation && !demo && model.settings?.safeMode === true)
          throw new AppError(
            'SAFE_MODE',
            'Safe Mode is on. Turn it off in Settings before changing the queue.',
          );
        if (demo) throw new AppError('DEMO_ONLY', 'Demo parties never contact Riot.');
        let data = await (await getRuntime()).partyCommand(accountId, command);
        if (data.eligibleQueues.length) eligibleCache.current = data.eligibleQueues;
        else if (eligibleCache.current.length)
          data = { ...data, eligibleQueues: eligibleCache.current };
        if (stamp === generation.current)
          setSection({ status: 'ready', data, fetchedAt: Date.now() });
        return true;
      } catch (reason) {
        if (stamp === generation.current) setError(safeError(reason).message);
        if (stamp === generation.current) void load(true);
        return false;
      } finally {
        if (stamp === generation.current) setWorking(null);
      }
    },
    [accountId, demo, working, load, model.settings?.safeMode],
  );

  return {
    section,
    gameOffline,
    nextRefreshAt,
    busy,
    working,
    error,
    refresh,
    run,
    dismissError: useCallback(() => setError(null), []),
  };
}
