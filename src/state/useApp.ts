import { hydrateSnapshotMetadata } from '../core/catalogRecovery';
import { restoreProgressively } from '../core/progressiveCache';
import { yieldToUI } from '../core/cooperative';
import { livePollInterval } from '../core/refreshPolicy';
import { preferredRankQueue } from '../core/queues';
import { validateBackupData, type BackupData } from '../core/backup';
import { mergeMatchSummaries, observedMarkets, type MarketRecord } from '../core/matchArchive';
import { intersectMatches } from '../core/sharedMatches';
import { matchPreview } from '../core/matchArchive';
import { useAim } from './useAim';
import type { Friend } from '../core/chatTypes';
import { useActions } from './useActions';
import { useNotificationSetup } from './useNotificationSetup';
import {
  storeResetAt,
  hasUnloadedSections,
  failedSnapshot,
  waitingSnapshot,
  type RefreshReason,
} from '../core/refreshPolicy';
import { mergeSnapshot } from '../core/snapshot';
import { clearDiagnostics, recordRequest } from '../core/diagnostics';
import { useSocial } from './useSocial';
import { priorityArtwork } from '../core/artwork';
import { warmArtwork, clearArtworkCache } from '../platform/artwork';
import type { IdentityEdit, PlayerProfile, PlayerRef } from '../core/playerTypes';
import type { LiveGame, Loadout, Section } from '../core/types';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import type {
  Account,
  Catalog,
  HistoryEntry,
  LoginTokens,
  MatchDetail,
  MatchSummary,
  Region,
  Settings,
  Snapshot,
} from '../core/types';
import { DEFAULT_SETTINGS, EMPTY_CATALOG } from '../core/types';
import {
  DEMO_ACCOUNT,
  demoLeaderboard,
  demoMapRatings,
  demoMatch,
  demoPremier,
  demoMailbox,
  demoEsportsResults,
  demoEsportsSchedule,
  makeDemo,
} from '../core/demo';
import { AppError, safeError } from '../core/validation';
import { ITEM_TYPES } from '../core/normalize';
import { STARTER_AGENT_IDS } from '../core/agentSelect';
import { decodeMailboxCache, encodeMailboxCache, unreadMailCount, type RiotMail } from '../core/mailbox';
import type { EsportsMatch } from '../core/esports';
import { getRuntime } from '../platform/runtime';
import { configureBackground } from '../platform/background';
import { cloudIdentityFromKey } from '../core/cloudCrypto';
import { cloudAvailable, savedCloudKey } from '../platform/cloud';
import { syncEncryptedCloudBackup } from '../platform/cloudSync';
import { syncHomeWidgets } from '../platform/homeWidgets';
import { chatStorageUsage } from '../platform/chatStorage';
import type { DeletableStorageKind } from '../platform/storage.types';
import {
  cancelResetNotifications,
  cancelAllNotifications,
  enableNotifications,
  updateStoreNotifications,
} from '../platform/notifications';
const mailSeenKey = (accountId: string) => `mailseen.${accountId}.v1`;
async function readSeenMail(repository: { notificationStamp(key: string): Promise<string | null> }, accountId: string) {
  try {
    const parsed = JSON.parse((await repository.notificationStamp(mailSeenKey(accountId))) ?? '[]');
    return new Set(
      Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [],
    );
  } catch {
    return new Set<string>();
  }
}
const applySeenMail = (mails: RiotMail[], seen: ReadonlySet<string>) =>
  mails.map((mail) => (mail.state === 'NEW' && seen.has(mail.id) ? { ...mail, state: 'READ' } : mail));

export function useApp() {
  const [linkRevision, setLinkRevision] = useState(0);
  const [observedIdentity, setObservedIdentity] = useState<{
    accountId: string;
    player: PlayerRef;
    at: number;
    source: 'match' | 'loadout';
  } | null>(null);
  const [booting, setBooting] = useState(true),
    [accounts, setAccounts] = useState<Account[]>([]),
    [active, setActive] = useState<Account | null>(null);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null),
    [catalog, setCatalog] = useState<Catalog>({ ...EMPTY_CATALOG });
  const [wishlist, setWishlist] = useState<string[]>([]),
    [history, setHistory] = useState<HistoryEntry[]>([]),
    [markets, setMarkets] = useState<MarketRecord[]>([]);
  const [mailUnread, setMailUnread] = useState(0);
  const [settings, setSettings] = useState<Settings>({ ...DEFAULT_SETTINGS }),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState<string | null>(null);
  const activeRef = useRef(active),
    settingsRef = useRef(settings),
    epoch = useRef(0),
    demoWishes = useRef<string[]>([]),
    demoLoadout = useRef<Loadout | null>(null),
    demoSeenMails = useRef(new Set<string>());
  activeRef.current = active;
  settingsRef.current = settings;
  const appFocused = useRef(true);
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;
  const social = useSocial(active, catalog, settings.backgroundChatHistory !== false);
  useEffect(() => {
    if (active) social.resumeChat();
  }, [active?.puuid, linkRevision, social.resumeChat]);
  const actions = useActions(
    active,
    catalog,
    snapshot,
    (data) =>
      setSnapshot((previous) =>
        previous && previous.accountId === activeRef.current?.puuid
          ? { ...previous, loadout: { status: 'ready', data, fetchedAt: Date.now() } }
          : previous,
      ),
    setCatalog,
    setSnapshot,
    () => ({ accountId: activeRef.current?.puuid, revision: epoch.current }),
  );
  const aim = useAim(
    active,
    !booting &&
      !busy &&
      snapshot?.accountId === active?.puuid &&
      snapshot?.store.status === 'ready' &&
      snapshot?.wallet.status === 'ready',
    linkRevision,
    () => ({ accountId: activeRef.current?.puuid, revision: epoch.current }),
  );
  useEffect(() => {
    if (snapshot?.loadout.status === 'ready' && snapshot.loadout.data.card) {
      const current = snapshot.loadout;
      setObservedIdentity({
        accountId: snapshot.accountId,
        player: {
          subject: snapshot.accountId,
          name: active?.gameName ?? 'You',
          tag: active?.tagLine ?? '',
          card: current.data.card,
          title: current.data.title,
        },
        at: current.fetchedAt,
        source: 'loadout',
      });
    }
  }, [snapshot?.accountId, snapshot?.loadout, active?.gameName, active?.tagLine]);
  useEffect(
    () => warmArtwork(priorityArtwork(snapshot, catalog)),
    [snapshot?.accountId, snapshot?.store, snapshot?.loadout, catalog],
  );
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const runtime = await getRuntime();
        const [list, prefs, selected] = await Promise.all([
          runtime.repository.accounts(),
          runtime.repository.settings(),
          runtime.repository.selectedAccount(),
        ]);
        if (mounted) {
          setAccounts(list);
          setSettings(prefs);
          setActive(list.find((a) => a.puuid === selected) ?? list[0] ?? null);
        }
      } catch (error) {
        if (mounted) setMessage(safeError(error).message);
      } finally {
        if (mounted) setBooting(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);
  const syncAccount = useCallback(async (reason: RefreshReason) => {
    const account = activeRef.current;
    if (!account) return;
    const stamp = epoch.current;
    if (
      reason === 'manual' ||
      snapshotRef.current?.accountId !== account.puuid ||
      snapshotRef.current?.store.status !== 'ready'
    ) {
      setBusy(true);
      setMessage(null);
    }
    try {
      if (account.demo) {
        const d = makeDemo().snapshot;
        if (demoLoadout.current)
          d.loadout = { status: 'ready', data: demoLoadout.current, fetchedAt: Date.now() };
        setSnapshot(d);
        return;
      }
      const runtime = await getRuntime(),
        next = await runtime.sync(account.puuid, reason);
      if (epoch.current !== stamp || activeRef.current?.puuid !== account.puuid) return;

      setSnapshot((previous) => mergeSnapshot(previous, next));
      setCatalog(runtime.catalog);
      setBusy(false);

      const displayedMetadata = runtime.catalog;
      void yieldToUI()
        .then(() => runtime.loadCatalog())
        .then((meta) => {
          if (epoch.current === stamp && activeRef.current?.puuid === account.puuid) {
            setCatalog(meta);
            if (
              meta.items !== displayedMetadata.items ||
              meta.maps !== displayedMetadata.maps ||
              meta.bundles !== displayedMetadata.bundles
            )
              setSnapshot((saved) =>
                saved?.accountId === account.puuid ? hydrateSnapshotMetadata(meta, saved) : saved,
              );
          }
        })
        .catch(() => {});
      const [historyResult, marketsResult, accountsResult, mailboxResult] = await Promise.allSettled([
        runtime.repository.history(account.puuid),
        runtime.repository.marketHistory(account.puuid),
        runtime.repository.accounts(),
        runtime.repository.notificationStamp(`mailbox.${account.puuid}.v1`),
      ]);
      if (epoch.current === stamp && activeRef.current?.puuid === account.puuid) {
        if (historyResult.status === 'fulfilled') setHistory(historyResult.value);
        else
          recordRequest({
            at: Date.now(),
            service: 'Account cache',
            method: 'READ',
            code: 'HISTORY_READ_FAILED',
            durationMs: 0,
          });
        if (marketsResult.status === 'fulfilled') setMarkets(marketsResult.value);
        if (mailboxResult.status === 'fulfilled')
          setMailUnread(unreadMailCount(decodeMailboxCache(mailboxResult.value)?.mails ?? []));
        if (accountsResult.status === 'fulfilled') {
          setAccounts(accountsResult.value);
          const updated = accountsResult.value.find((a) => a.puuid === account.puuid);
          if (updated) {
            activeRef.current = updated;
            setActive(updated);
          }
        } else
          recordRequest({
            at: Date.now(),
            service: 'Account cache',
            method: 'READ',
            code: 'ACCOUNT_LIST_READ_FAILED',
            durationMs: 0,
          });
      }
    } catch (reason) {
      if (epoch.current === stamp && activeRef.current?.puuid === account.puuid) {
        const error = safeError(reason);
        recordRequest({
          at: Date.now(),
          service: 'Account refresh',
          method: 'SYNC',
          code: error.code,
          durationMs: 0,
        });
        setMessage(error.message);

        setSnapshot((previous) => {
          if (previous?.store.status === 'ready') return previous;
          if (error.code === 'LOCAL_COOLDOWN')
            return waitingSnapshot(
              account.puuid,
              previous,
              Math.max(Date.now() + 1000, previous?.nextAutoRefreshAt ?? 0, error.retryAt ?? 0),
            );
          const retryAt = Math.max(Date.now() + 300000, error.retryAt ?? 0);
          return {
            ...failedSnapshot(account.puuid, previous, {
              code: error.code,
              message: error.message,
              retryAt,
            }),
            nextAutoRefreshAt: retryAt,
          };
        });
      }
    } finally {
      if (epoch.current === stamp) setBusy(false);
    }
  }, []);
  const refresh = useCallback(async () => {
    await Promise.allSettled([syncAccount('manual'), aim.syncAim('manual')]);
  }, [syncAccount, aim.syncAim]);
  const refreshAutomatic = useCallback(async () => {
    const id = activeRef.current?.puuid,
      stamp = epoch.current;
    await syncAccount('auto');
    if (id && id === activeRef.current?.puuid && stamp === epoch.current)
      void aim.syncAim('auto').catch(() => {});
  }, [syncAccount, aim.syncAim]);
  const notificationSettled = useCallback(
    async (accountId: string, granted: boolean) => {
      const current = activeRef.current;
      if (!current || current.puuid !== accountId) return;
      const cached = snapshotRef.current;

      if (granted && cached?.accountId === accountId && cached.store.status === 'ready') {
        const runtime = await getRuntime();
        if (activeRef.current?.puuid === accountId)
          await updateStoreNotifications(
            current,
            cached.store.data,
            await runtime.repository.wishlist(accountId),
            runtime.repository,
          );
      }
      const latest = snapshotRef.current;
      if (
        activeRef.current?.puuid === accountId &&
        AppState.currentState === 'active' &&
        (!latest ||
          hasUnloadedSections(latest) ||
          (latest.nextAutoRefreshAt ?? storeResetAt(latest)) <= Date.now())
      )
        await refreshAutomatic();
    },
    [refreshAutomatic],
  );
  useNotificationSetup({
    account: active,
    snapshot,
    booting,
    loading: busy,
    settings,
    settled: notificationSettled,
    failed: setMessage,
  });
  useEffect(() => {
    if (
      booting ||
      busy ||
      !active ||
      active.demo ||
      Platform.OS === 'web' ||
      snapshot?.accountId !== active.puuid ||
      snapshot.store.status !== 'ready' ||
      snapshot.wallet.status !== 'ready'
    )
      return;
    void configureBackground(settings.backgroundSync).catch(() =>
      recordRequest({
        at: Date.now(),
        service: 'Background setup',
        method: 'LOCAL',
        code: 'BACKGROUND_SETUP_FAILED',
        durationMs: 0,
      }),
    );
  }, [
    booting,
    busy,
    active?.puuid,
    snapshot?.accountId,
    snapshot?.store.status,
    snapshot?.wallet.status,
    settings.backgroundSync,
  ]);
  useEffect(() => {
    const stamp = ++epoch.current;
    setSnapshot(null);
    setHistory([]);
    setMarkets([]);
    setWishlist([]);
    setMailUnread(0);
    setCatalog({ ...EMPTY_CATALOG });
    setBusy(false);
    setMessage(null);
    if (!active) return;
    if (active.demo) {
      const demo = makeDemo();
      if (demoLoadout.current)
        demo.snapshot.loadout = {
          status: 'ready',
          data: demoLoadout.current,
          fetchedAt: Date.now(),
        };
      setSnapshot(demo.snapshot);
      setCatalog(demo.catalog);
      setWishlist(demoWishes.current);
      setMailUnread(unreadMailCount(demoMailbox(active.puuid)));
      setMarkets(
        demo.snapshot.store.status === 'ready'
          ? observedMarkets(active.puuid, demo.snapshot.store.data)
          : [],
      );
      return;
    }
    (async () => {
      try {
        const runtime = await getRuntime();
        const selected = () => epoch.current === stamp && activeRef.current?.puuid === active.puuid;
        await restoreProgressively({
          snapshot: () => runtime.repository.snapshot(active.puuid),
          current: selected,
          publish: (restored) => {
            if (restored)
              setSnapshot((previous) =>
                previous?.accountId === active.puuid ? mergeSnapshot(restored, previous) : restored,
              );
          },
          resume: async () => {
            // Show cached screens first, but keep credential metadata reconciliation
            // before the refresh so an older vault read cannot overwrite a renewal.
            const savedAccount = await runtime.savedAccount(active.puuid).catch(() => null);
            if (!selected()) return;
            if (savedAccount) {
              activeRef.current = savedAccount;
              setActive(savedAccount);
              setAccounts((list) =>
                list.map((a) => (a.puuid === savedAccount.puuid ? savedAccount : a)),
              );
            }
            await refreshAutomatic();
          },
          failed: () =>
            recordRequest({
              at: Date.now(),
              service: 'Account cache',
              method: 'READ',
              code: 'PARTIAL_CACHE_RECOVERY',
              durationMs: 0,
            }),
          optional: [
            async () => {
              const wishes = await runtime.repository.wishlist(active.puuid);
              if (selected()) setWishlist(wishes);
            },
            async () => {
              const entries = await runtime.repository.history(active.puuid);
              if (selected()) setHistory(entries);
            },
            async () => {
              const saved = await runtime.repository.marketHistory(active.puuid);
              if (selected()) setMarkets(saved);
            },
            async () => {
              const cached = decodeMailboxCache(
                await runtime.repository.notificationStamp(`mailbox.${active.puuid}.v1`),
              );
              if (selected()) setMailUnread(unreadMailCount(cached?.mails ?? []));
            },
            async () => {
              const savedCatalog = await runtime.loadCatalog(false, false);
              if (selected()) setCatalog(savedCatalog);
            },
          ],
        });
      } catch (error) {
        if (epoch.current === stamp) setMessage(safeError(error).message);
      }
    })();
  }, [active?.puuid, linkRevision, refreshAutomatic]);
  const widgetStoreFetchedAt = snapshot?.store.status === 'ready' ? snapshot.store.fetchedAt : 0,
    widgetRankFetchedAt = snapshot?.rank.status === 'ready' ? snapshot.rank.fetchedAt : 0;
  useEffect(() => {
    if (!['ios', 'android'].includes(Platform.OS) || !accounts.length) return;
    let cancelled = false;
    void (async () => {
      const runtime = await getRuntime();
      const entries = await Promise.all(
        accounts.map(async (account) => {
          const current =
            account.puuid === active?.puuid && snapshot?.accountId === account.puuid
              ? snapshot
              : await runtime.repository.snapshot(account.puuid).catch(() => null);
          return [account.puuid, current] as const;
        }),
      );
      if (!cancelled)
        await syncHomeWidgets(accounts, Object.fromEntries(entries), active?.puuid).catch(() => {});
    })().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [
    accounts,
    active?.puuid,
    snapshot?.accountId,
    widgetStoreFetchedAt,
    widgetRankFetchedAt,
  ]);
  useEffect(() => {
    if (!active || active.demo) return;
    let timer: ReturnType<typeof setTimeout> | undefined,
      stopped = false,
      queued = false;
    const visible = () => !stopped && appFocused.current && AppState.currentState === 'active';
    const schedule = () => {
      clearTimeout(timer);
      const current = snapshotRef.current;
      if (!visible() || !current || current.accountId !== active.puuid) return;
      const at = current.nextAutoRefreshAt ?? storeResetAt(current);
      timer = setTimeout(check, Math.min(2147480000, Math.max(1000, at - Date.now())));
    };
    const check = () => {
      if (!visible()) return;
      const current = snapshotRef.current;
      if (
        !current ||
        current.accountId !== active.puuid ||
        (current.nextAutoRefreshAt ?? storeResetAt(current)) <= Date.now()
      )
        void refreshAutomatic();
      else schedule();
    };
    const resume = () => {
      if (queued) return;
      queued = true;

      void Promise.resolve().then(() => {
        queued = false;
        check();
      });
    };
    schedule();
    const state = AppState.addEventListener('change', (value) => {
      clearTimeout(timer);
      if (value === 'active') resume();
    });
    const blur =
      Platform.OS === 'android'
        ? AppState.addEventListener('blur', () => {
            appFocused.current = false;
            clearTimeout(timer);
          })
        : undefined;
    const focus =
      Platform.OS === 'android'
        ? AppState.addEventListener('focus', () => {
            appFocused.current = true;
            resume();
          })
        : undefined;
    return () => {
      stopped = true;
      clearTimeout(timer);
      state.remove();
      blur?.remove();
      focus?.remove();
    };
  }, [active?.puuid, snapshot?.nextAutoRefreshAt, snapshot?.store, refreshAutomatic]);
  const switchAccount = useCallback(
    (account: Account | null) => {
      if (!account?.demo)
        void getRuntime()
          .then((r) => r.repository.selectAccount(account?.puuid ?? null))
          .catch(() => {});
      social.disconnectChat();
      clearDiagnostics();
      epoch.current++;
      activeRef.current = account;
      setActive(account);
      setLinkRevision((v) => v + 1);
      setSnapshot(null);
      setMessage(null);
    },
    [social.disconnectChat],
  );
  const link = useCallback(
    async (tokens: LoginTokens, region?: Region, expectedId?: string) => {
      const runtime = await getRuntime(),
        account = await runtime.link(tokens, region, expectedId);
      await runtime.markAimLogin(account.puuid).catch(() =>
        recordRequest({
          at: Date.now(),
          service: 'Aim settings',
          method: 'LOCAL',
          code: 'LOGIN_SYNC_DEFERRED',
          durationMs: 0,
        }),
      );
      setAccounts((list) =>
        list.some((a) => a.puuid === account.puuid)
          ? list.map((a) => (a.puuid === account.puuid ? account : a))
          : [...list, account],
      );
      return account;
    },
    [switchAccount],
  );
  const remove = useCallback(
    async (id: string) => {
      try {
        if (activeRef.current?.puuid === id) await social.prepareChatRemoval();
        const runtime = await getRuntime();
        await runtime.remove(id);
        const list = await runtime.repository.accounts();
        setAccounts(list);
        if (activeRef.current?.puuid === id) switchAccount(list[0] ?? null);
      } catch (error) {
        setMessage(safeError(error).message);
      }
    },
    [switchAccount],
  );
  const signOut = useCallback(
    async (id: string) => {
      if (activeRef.current?.puuid === id) await social.prepareChatRemoval();
      const runtime = await getRuntime();
      await runtime.signOut(id);
      const list = await runtime.repository.accounts();
      setAccounts(list);
      if (activeRef.current?.puuid === id) switchAccount(list[0] ?? null);
    },
    [switchAccount, social.prepareChatRemoval],
  );
  const toggleWish = useCallback(async (id: string) => {
    const account = activeRef.current;
    if (!account) return;
    try {
      if (account.demo) {
        demoWishes.current = demoWishes.current.includes(id)
          ? demoWishes.current.filter((v) => v !== id)
          : [...demoWishes.current, id];
        setWishlist(demoWishes.current);
        return;
      }
      const runtime = await getRuntime(),
        wishes = await runtime.repository.toggleWish(account.puuid, id);
      if (activeRef.current?.puuid === account.puuid) setWishlist(wishes);
      const cached = await runtime.repository.snapshot(account.puuid);
      if (cached?.store.status === 'ready' && !cached.store.warning)
        await updateStoreNotifications(account, cached.store.data, wishes, runtime.repository);
    } catch (error) {
      setMessage(safeError(error).message);
    }
  }, []);
  const saveSettings = useCallback(
    async (next: Settings) => {
      try {
        const enablesDeviceServices =
          (next.reminders && !settings.reminders) ||
          (next.wishlistAlerts && !settings.wishlistAlerts) ||
          (next.chatAlerts && !settings.chatAlerts) ||
          (next.backgroundSync && !settings.backgroundSync);
        if (enablesDeviceServices && (Platform.OS === 'web' || activeRef.current?.demo))
          throw new AppError(
            'NATIVE_REQUIRED',
            'Link a real account in a native build before enabling device services.',
          );
        if (
          (next.reminders && !settings.reminders) ||
          (next.wishlistAlerts && !settings.wishlistAlerts) ||
          (next.chatAlerts && !settings.chatAlerts)
        )
          await enableNotifications();
        if (next.backgroundSync !== settings.backgroundSync)
          await configureBackground(next.backgroundSync);
        const runtime = await getRuntime();
        const platformChanged = next.gamePlatform !== settings.gamePlatform;
        await runtime.repository.saveSettings(next);
        setSettings(next);
        if (platformChanged) void refresh().catch(() => {});
        if (!next.reminders && settings.reminders) await cancelResetNotifications();
        if (!next.reminders && !next.wishlistAlerts && !next.chatAlerts)
          await cancelAllNotifications();
        else if (
          activeRef.current &&
          snapshot?.store.status === 'ready' &&
          snapshot.accountId === activeRef.current.puuid
        )
          await updateStoreNotifications(
            activeRef.current,
            snapshot.store.data,
            wishlist,
            runtime.repository,
          );
      } catch (error) {
        setMessage(safeError(error).message);
      }
    },
    [settings, snapshot, wishlist, refresh],
  );
  const setTheme = useCallback(
    async (theme: import('../core/theme').ThemePreference) => {
      const next = { ...settings, theme };
      setSettings(next);
      try {
        await (await getRuntime()).repository.saveSettings(next);
      } catch {
        setMessage('The theme could not be saved. Please retry.');
      }
    },
    [settings],
  );
  const setAccent = useCallback(
    async (accent: import('../core/theme').AccentPreference) => {
      const next = { ...settings, accent };
      setSettings(next);
      try {
        await (await getRuntime()).repository.saveSettings(next);
      } catch {
        setMessage('The accent color could not be saved. Please retry.');
      }
    },
    [settings],
  );
  const ensureCatalog = useCallback(async () => {
    const account = activeRef.current;
    if (account?.demo) return;
    const runtime = await getRuntime(),
      loaded = await runtime.loadCatalog();
    const saved = snapshotRef.current;
    const next =
      saved && saved.accountId === account?.puuid
        ? await runtime.repairCatalog(saved).catch(() => loaded)
        : loaded;
    if (activeRef.current?.puuid === account?.puuid) {
      setCatalog(next);
      setSnapshot((saved) =>
        saved && saved.accountId === account?.puuid ? hydrateSnapshotMetadata(next, saved) : saved,
      );
    }
  }, []);
  const refreshCatalog = useCallback(async () => {
    const account = activeRef.current,
      stamp = epoch.current;
    if (account?.demo) return makeDemo().catalog;
    const next = await (await getRuntime()).loadCatalog(true);
    if (epoch.current === stamp && activeRef.current?.puuid === account?.puuid) {
      setCatalog(next);
      setSnapshot((saved) =>
        saved && saved.accountId === account?.puuid ? hydrateSnapshotMetadata(next, saved) : saved,
      );
    }
    return next;
  }, []);
  const refreshMedia = useCallback(async () => {
    const fresh = await (await getRuntime()).refreshMedia();
    setCatalog(fresh);
  }, []);
  const setAutoplayVideos = useCallback(
    async (enabled: boolean) => {
      const next = { ...settings, autoplayVideos: enabled };
      setSettings(next);
      try {
        await (await getRuntime()).repository.saveSettings(next);
      } catch {
        setMessage('Video preference could not be saved.');
      }
    },
    [settings],
  );
  const setVideoSound = useCallback(
    async (enabled: boolean) => {
      if ((settings.videoSound !== false) === enabled) return;
      const next = { ...settings, videoSound: enabled };
      setSettings(next);
      try {
        await (await getRuntime()).repository.saveSettings(next);
      } catch {
        setMessage('Video sound preference could not be saved.');
      }
    },
    [settings],
  );
  const setBackgroundChatHistory = useCallback(
    async (enabled: boolean) => {
      const next = { ...settings, backgroundChatHistory: enabled };
      setSettings(next);
      try {
        await (await getRuntime()).repository.saveSettings(next);
      } catch {
        setMessage('Background chat sync preference could not be saved.');
      }
    },
    [settings],
  );
  const setAutoChatHistory = useCallback(
    async (enabled: boolean) => {
      const next = { ...settings, autoChatHistory: enabled };
      setSettings(next);
      try {
        await (await getRuntime()).repository.saveSettings(next);
      } catch {
        setMessage('The chat-sync preference could not be saved.');
      }
    },
    [settings],
  );
  const clearCache = useCallback(async () => {
    try {
      social.disconnectChat();
      const runtime = await getRuntime();
      await runtime.clearCache();
      await clearArtworkCache();
      setSnapshot(null);
      setHistory([]);
      setMarkets([]);
      setCatalog({ ...EMPTY_CATALOG });
      setLinkRevision((value) => value + 1);
      setMessage('Game cache cleared. Saved accounts and chats are kept.');
    } catch (error) {
      setMessage(safeError(error).message);
    } finally {
      if (activeRef.current) social.resumeChat();
    }
  }, [social.disconnectChat, social.resumeChat]);
  const matchDetail = useCallback(
    async (id: string, subject?: string): Promise<MatchDetail> => {
      const account = activeRef.current;
      if (!account) throw new AppError('NO_ACCOUNT', 'Select an account.');
      if (account.demo) return demoMatch(id, subject);
      const stamp = epoch.current,
        runtime = await getRuntime();

      const savedReport = await runtime.repository.archivedReport(
        account.puuid,
        subject ?? account.puuid,
        id,
      );
      if (!savedReport) await runtime.loadCatalog().catch(() => {});
      if (epoch.current !== stamp || activeRef.current?.puuid !== account.puuid)
        throw new AppError('ACCOUNT_CHANGED', 'The selected account changed.');
      setCatalog(runtime.catalog);
      const detail = await runtime.matchReport(account.puuid, id, subject ?? account.puuid);
      if (epoch.current === stamp && (!subject || subject === account.puuid))
        setSnapshot((previous) =>
          previous?.accountId === account.puuid && previous.matches.status === 'ready'
            ? {
                ...previous,
                matches: {
                  ...previous.matches,
                  data: previous.matches.data.map((m) =>
                    m.id === id
                      ? {
                          ...m,
                          preview: matchPreview(detail),
                          previewComplete: detail.completed !== false,
                        }
                      : m,
                  ),
                },
              }
            : previous,
        );
      const own = detail.players.find((p) => p.subject === account.puuid);
      if (own?.card && epoch.current === stamp && activeRef.current?.puuid === account.puuid)
        setObservedIdentity((previous) =>
          previous?.accountId === account.puuid && previous.at >= detail.startedAt
            ? previous
            : { accountId: account.puuid, player: own, at: detail.startedAt, source: 'match' },
        );
      if (epoch.current === stamp && activeRef.current?.puuid === account.puuid)
        void social.cacheMatchFriends(detail.players, detail.startedAt).catch(() => {});
      return detail;
    },
    [social.cacheMatchFriends],
  );
  const leaderboard = useCallback(
    async (
      options: {
        seasonId?: string;
        startIndex?: number;
        size?: number;
        query?: string;
        fresh?: boolean;
      } = {},
    ): Promise<import('../core/leaderboard').Leaderboard> => {
      const account = activeRef.current;
      if (!account) throw new AppError('NO_ACCOUNT', 'Select an account.');
      if (account.demo) return demoLeaderboard(options);
      const stamp = epoch.current,
        runtime = await getRuntime();
      await runtime.loadCatalog().catch(() => {});
      const data = await runtime.leaderboard(account.puuid, options);
      if (epoch.current !== stamp || activeRef.current?.puuid !== account.puuid)
        throw new AppError('ACCOUNT_CHANGED', 'The selected account changed.');
      return data;
    },
    [],
  );
  const moreMatches = useCallback(async (): Promise<void> => {
    const account = activeRef.current;
    if (!account || account.demo || snapshot?.matches.status !== 'ready') return;
    const stamp = epoch.current;
    try {
      const runtime = await getRuntime(),
        next = await runtime.historyPage(
          account.puuid,
          account.puuid,
          snapshot.matches.data.length,
        );
      if (epoch.current !== stamp) return;
      if (!next.length) {
        setMessage('No more matches were returned in this range.');
        return;
      }
      setSnapshot((previous) =>
        previous?.accountId === account.puuid
          ? {
              ...previous,
              matches: {
                status: 'ready',
                fetchedAt: Date.now(),
                data: mergeMatchSummaries(
                  previous.matches.status === 'ready' ? previous.matches.data : [],
                  next,
                ),
              },
            }
          : previous,
      );
    } catch (error) {
      if (epoch.current === stamp) setMessage(safeError(error).message);
    }
  }, [snapshot]);
  const refreshProfile = useCallback(
    async (reason: 'auto' | 'manual' = 'auto'): Promise<Snapshot | null> => {
      const account = activeRef.current;
      if (!account) return null;
      const stamp = epoch.current;
      const aimWork = aim.syncAim(reason).catch(() => undefined);
      if (account.demo) {
        await aimWork;
        return snapshotRef.current;
      }
      const runtime = await getRuntime();
      const profile = await runtime.profile(account.puuid, reason);
      if (stamp !== epoch.current || activeRef.current?.puuid !== account.puuid) return null;
      if (profile)
        setSnapshot((previous) =>
          previous?.accountId === account.puuid ? mergeSnapshot(previous, profile) : profile,
        );
      if (reason === 'manual') await aimWork;
      return profile;
    },
    [aim.syncAim],
  );
  const liveFlight = useRef<{ id: string; work: Promise<Section<LiveGame>> } | null>(null);
  const refreshLive = useCallback(
    async (reason: 'auto' | 'manual' = 'auto'): Promise<Section<LiveGame>> => {
      const account = activeRef.current;
      if (!account) return { status: 'error', code: 'NO_ACCOUNT', message: 'Select an account.' };
      if (reason === 'manual' && !account.demo) social.refreshPresence(true);
      if (liveFlight.current?.id === account.puuid) {
        const waitingEpoch = epoch.current,
          result = await liveFlight.current.work;
        if (activeRef.current?.puuid !== account.puuid || epoch.current !== waitingEpoch)
          return {
            status: 'error',
            code: 'ACCOUNT_CHANGED',
            message: 'The selected account changed.',
          };
        if (
          reason === 'auto' ||
          result.status !== 'ready' ||
          Date.now() - (result.data.observedAt ?? 0) < 5000
        )
          return result;
      }
      const stamp = epoch.current;
      const run = async (): Promise<Section<LiveGame>> => {
        let next: Section<LiveGame>;
        try {
          const game = account.demo
            ? makeDemo().snapshot.liveGame
            : await (await getRuntime()).live(account.puuid, reason);
          next =
            account.demo && game.status === 'ready'
              ? {
                  ...game,
                  data: { ...game.data, nextCheckAt: Date.now() + livePollInterval(game.data) },
                }
              : game;
        } catch (reason) {
          const e = safeError(reason);
          next = { status: 'error', code: e.code, message: e.message, retryAt: e.retryAt };
        }
        if (epoch.current === stamp && activeRef.current?.puuid === account.puuid)
          setSnapshot((previous) =>
            previous?.accountId === account.puuid ? { ...previous, liveGame: next } : previous,
          );
        return next;
      };
      const work = run();
      liveFlight.current = { id: account.puuid, work };
      try {
        return await work;
      } finally {
        if (liveFlight.current?.work === work) liveFlight.current = null;
      }
    },
    [social.refreshPresence],
  );
  const cachedPlayerProfile = useCallback(
    async (player: PlayerRef): Promise<PlayerProfile | null> => {
      const account = activeRef.current;
      if (!account || account.demo) return null;
      const stamp = epoch.current;
      const runtime = await getRuntime(),
        rows = await runtime.repository.archivedMatches(account.puuid, player.subject, 0, 40);
      if (epoch.current !== stamp || !rows.length) return null;
      return {
        player,
        identitySource: 'match',
        fetchedAt: 0,
        rank: { status: 'error', code: 'RANK_NOT_CACHED', message: 'Refreshing rank...' },
        matches: { status: 'ready', data: rows, fetchedAt: 0 },
      };
    },
    [],
  );
  const playerProfile = useCallback(
    async (player: PlayerRef): Promise<PlayerProfile> => {
      const account = activeRef.current;
      if (!account) throw new AppError('NO_ACCOUNT', 'Select an account.');
      if (account.demo) {
        const demo = makeDemo();
        return {
          player,
          rank: demo.snapshot.rank,
          matches: demo.snapshot.matches,
          fetchedAt: Date.now(),
          identitySource: 'match',
        };
      }
      const stamp = epoch.current,
        runtime = await getRuntime(),
        client = await runtime.client(account.puuid);
      client.scope.player(player.subject);
      const data = await client.playerProfile(player.subject, async (matchId) => {
        const detail = await runtime.matchReport(account.puuid, matchId, player.subject);
        const identity = detail.players.find((p) => p.subject === player.subject && !p.hidden);
        return identity ? { player: identity, observedAt: detail.startedAt } : undefined;
      });
      if (epoch.current !== stamp || activeRef.current?.puuid !== account.puuid)
        throw new AppError('ACCOUNT_CHANGED', 'The account changed.');
      if (data.matches.status === 'ready')
        await runtime.repository.saveArchivedMatches(
          account.puuid,
          player.subject,
          data.matches.data,
        );
      const cachedMatches = await runtime.repository.archivedMatches(
        account.puuid,
        player.subject,
        0,
        40,
      );
      if (cachedMatches.length)
        data.matches =
          data.matches.status === 'ready'
            ? { ...data.matches, data: cachedMatches }
            : {
                status: 'ready',
                data: cachedMatches,
                fetchedAt: 0,
                warning: {
                  code: data.matches.code,
                  message: data.matches.message,
                  retryAt: data.matches.retryAt,
                },
              };
      if (epoch.current !== stamp || activeRef.current?.puuid !== account.puuid)
        throw new AppError('ACCOUNT_CHANGED', 'The account changed.');
      await social
        .cacheFriendProfile(
          player.subject,
          data.identityObservedAt ? data.player : undefined,
          data.identityObservedAt ?? 0,
        )
        .catch(() => {});
      return data;
    },
    [social.cacheFriendProfile],
  );
  const sharedMatchesWith = useCallback(async (subject: string): Promise<MatchSummary[]> => {
    const account = activeRef.current;
    if (!account || account.demo) {
      if (account?.demo) {
        const demo = makeDemo();
        return demo.snapshot.matches.status === 'ready' ? demo.snapshot.matches.data.slice(0, 3) : [];
      }
      return [];
    }
    const runtime = await getRuntime();
    const [mine, theirs] = await Promise.all([
      runtime.repository.archivedMatches(account.puuid, account.puuid, 0, 200),
      runtime.repository.archivedMatches(account.puuid, subject, 0, 200),
    ]);
    return intersectMatches(mine, theirs);
  }, []);
  const refreshFriendPortrait = useCallback(
    async (friend: Friend) => {
      const account = activeRef.current;
      if (!account || account.demo || friend.hidden) return;
      const stamp = epoch.current,
        runtime = await getRuntime(),
        client = await runtime.client(account.puuid);
      client.scope.player(friend.subject);
      const value = await runtime.friendIdentity(account.puuid, friend.subject);
      if (!value || stamp !== epoch.current || activeRef.current?.puuid !== account.puuid) return;
      await social.cacheFriendProfile(friend.subject, value.player, value.observedAt);
    },
    [social.cacheFriendProfile],
  );
  const playerMatches = useCallback(async (subject: string, start: number) => {
    const account = activeRef.current;
    if (!account || account.demo) return [];
    return (await getRuntime()).historyPage(account.puuid, subject, start, 20);
  }, []);
  const liveEquipment = useCallback(
    async (matchId: string): Promise<Section<import('../core/matchTypes').LiveEquipment>> => {
      const account = activeRef.current;
      if (!account) return { status: 'error', code: 'NO_ACCOUNT', message: 'Select an account.' };
      const stamp = epoch.current;
      if (account.demo) {
        const demo = makeDemo(),
          game = demo.snapshot.liveGame;
        if (game.status !== 'ready' || game.data.matchId !== matchId)
          return { status: 'error', code: 'MATCH_SCOPE', message: 'Open the current demo match.' };
        const skins = [
          ...new Map(
            Object.values(demo.catalog.items)
              .filter((i) => i.kind === 'skin')
              .map((i) => [i.canonicalId, i]),
          ).values(),
        ];
        const buddies = Object.values(demo.catalog.items).filter((i) => i.kind === 'buddy');
        const weaponsFor = (index: number) => [
          ...new Map(
            skins.slice(index % 2).map((s) => [
              s.weaponId ?? s.weapon ?? s.id,
              {
                weaponId: s.weaponId ?? s.id,
                weapon: s.weapon ?? 'Weapon',
                skin: s,
                ...(s.weapon !== 'Melee' && buddies.length
                  ? { buddy: buddies[index % buddies.length] }
                  : {}),
              },
            ]),
          ).values(),
        ];
        return {
          status: 'ready',
          fetchedAt: Date.now(),
          data: {
            matchId,
            observedAt: Date.now(),
            players: (game.data.players ?? []).map((p, index) => ({
              subject: p.subject,
              weapons: weaponsFor(index),
            })),
          },
        };
      }
      const result = await (await getRuntime()).liveEquipment(account.puuid, matchId);
      if (epoch.current !== stamp || activeRef.current?.puuid !== account.puuid)
        return { status: 'error', code: 'ACCOUNT_CHANGED', message: 'The account changed.' };
      return result;
    },
    [],
  );
  const selectAgent = useCallback(
    async (matchId: string, agentId: string, lock = false): Promise<LiveGame> => {
      const account = activeRef.current;
      if (!account) throw new AppError('NO_ACCOUNT', 'Select an account.');
      if (!account.demo && settingsRef.current.safeMode !== false)
        throw new AppError(
          'SAFE_MODE',
          'Safe Mode is on. Turn it off in Settings before changing agent select.',
        );
      const stamp = epoch.current;
      let data: LiveGame;
      if (account.demo) {
        const section = snapshotRef.current?.liveGame;
        if (section?.status !== 'ready' || section.data.matchId !== matchId)
          throw new AppError('MATCH_SCOPE', 'Open the current agent select.');
        const game = section.data;
        if (game.state !== 'agent_select')
          throw new AppError('MATCH_SCOPE', 'Agent select is not active in this demo match.');
        const wanted = agentId.toLowerCase(),
          agent = Object.values(catalog.items).find(
            (item) => item.kind === 'agent' && [item.id, item.canonicalId].includes(wanted),
          );
        if (!agent) throw new AppError('AGENT_UNAVAILABLE', 'Choose a valid agent.');
        const me = game.players?.find((player) => player.self);
        if (me?.selection === 'locked')
          throw new AppError('AGENT_LOCKED', 'Your agent is already locked in for this match.');
        data = {
          ...game,
          players: (game.players ?? []).map((player) =>
            player.self
              ? {
                  ...player,
                  agent: agent.name,
                  agentId: agent.id.toLowerCase(),
                  agentImage: agent.image,
                  selection: lock ? 'locked' : 'selected',
                }
              : player,
          ),
          observedAt: Date.now(),
        };
      } else {
        data = await (await getRuntime()).selectAgent(account.puuid, matchId, agentId, lock);
      }
      if (epoch.current !== stamp || activeRef.current?.puuid !== account.puuid)
        throw new AppError('ACCOUNT_CHANGED', 'The selected account changed.');
      setSnapshot((previous) =>
        previous?.accountId === account.puuid
          ? { ...previous, liveGame: { status: 'ready', data, fetchedAt: Date.now() } }
          : previous,
      );
      return data;
    },
    [catalog.items],
  );
  const quitMatch = useCallback(async (matchId: string): Promise<LiveGame> => {
    const account = activeRef.current;
    if (!account) throw new AppError('NO_ACCOUNT', 'Select an account.');
    if (!account.demo && settingsRef.current.safeMode !== false)
      throw new AppError(
        'SAFE_MODE',
        'Safe Mode is on. Turn it off in Settings before leaving a match.',
      );
    const stamp = epoch.current;
    let data: LiveGame;
    if (account.demo) {
      const section = snapshotRef.current?.liveGame;
      if (
        section?.status !== 'ready' ||
        section.data.matchId !== matchId ||
        !['agent_select', 'in_game'].includes(section.data.state)
      )
        throw new AppError('MATCH_SCOPE', 'Only the current match can be left.');
      data = { state: 'idle', observedAt: Date.now() };
    } else {
      data = await (await getRuntime()).quitMatch(account.puuid, matchId);
    }
    if (epoch.current !== stamp || activeRef.current?.puuid !== account.puuid)
      throw new AppError('ACCOUNT_CHANGED', 'The selected account changed.');
    setSnapshot((previous) =>
      previous?.accountId === account.puuid
        ? { ...previous, liveGame: { status: 'ready', data, fetchedAt: Date.now() } }
        : previous,
    );
    return data;
  }, []);
  const quitPregame = useCallback(
    async (matchId: string): Promise<LiveGame> => quitMatch(matchId),
    [quitMatch],
  );
  const penalties = useCallback(async () => {
    const account = activeRef.current;
    if (!account) throw new AppError('NO_ACCOUNT', 'Select an account.');
    if (account.demo) return { penalties: [] };
    const stamp = epoch.current;
    const data = await (await (await getRuntime()).client(account.puuid)).penalties();
    if (epoch.current !== stamp || activeRef.current?.puuid !== account.puuid)
      throw new AppError('ACCOUNT_CHANGED', 'The selected account changed.');
    return data;
  }, []);
  const freshLoadout = useCallback(async (): Promise<Loadout> => {
    const account = activeRef.current;
    if (!account) throw new AppError('NO_ACCOUNT', 'Select an account.');
    if (account.demo) {
      if (demoLoadout.current) return demoLoadout.current;
      const state = makeDemo().snapshot.loadout;
      if (state.status === 'ready') return state.data;
    }
    return (await (await getRuntime()).client(account.puuid)).loadout();
  }, []);
  const saveIdentity = useCallback(
    async (edit: IdentityEdit): Promise<Loadout> => {
      const account = activeRef.current;
      if (!account) throw new AppError('NO_ACCOUNT', 'Select an account.');
      const stamp = epoch.current;
      let data: Loadout;
      if (account.demo) {
        const original = demoLoadout.current
          ? { status: 'ready' as const, data: demoLoadout.current }
          : makeDemo().snapshot.loadout;
        data = {
          ...(original.status === 'ready' ? original.data : { guns: [] }),
          card: edit.cardId
            ? catalog.items[edit.cardId]
            : original.status === 'ready'
              ? original.data.card
              : undefined,
          title: edit.titleId
            ? catalog.items[edit.titleId]
            : original.status === 'ready'
              ? original.data.title
              : undefined,
        };
        demoLoadout.current = data;
      } else data = await (await getRuntime()).saveIdentity(account.puuid, edit);
      if (epoch.current !== stamp || activeRef.current?.puuid !== account.puuid)
        throw new AppError('ACCOUNT_CHANGED', 'The selected account changed.');
      setSnapshot((previous) =>
        previous?.accountId === account.puuid
          ? { ...previous, loadout: { status: 'ready', data, fetchedAt: Date.now() } }
          : previous,
      );
      return data;
    },
    [catalog],
  );
  const savedMarkets = useCallback(async () => {
    const a = activeRef.current;
    if (!a) return [];
    if (a.demo) {
      const d = makeDemo().snapshot.store;
      return d.status === 'ready' ? observedMarkets(a.puuid, d.data) : [];
    }
    return (await getRuntime()).repository.marketHistory(a.puuid);
  }, []);
  const exportBackupData = useCallback(
    async (includeReports: boolean): Promise<BackupData> => {
      const a = activeRef.current;
      if (!a) throw new AppError('NO_ACCOUNT', 'Select an account.');
      if (!a.demo)
        return (await getRuntime()).repository.exportAccountData(a.puuid, includeReports);
      const d = snapshotRef.current ?? makeDemo().snapshot;
      return validateBackupData(
        JSON.parse(
          JSON.stringify({
            account: {
              puuid: a.puuid,
              gameName: a.gameName,
              tagLine: a.tagLine,
              region: a.region,
              shard: a.shard,
            },
            presets: await actions.listPresets(),
            aimPresets: aim.aimPresets,
            wishlist: demoWishes.current,
            matches:
              d.matches.status === 'ready'
                ? d.matches.data.map((summary) => ({ subject: a.puuid, summary }))
                : [],
            reports:
              includeReports && d.matches.status === 'ready'
                ? d.matches.data.slice(0, 3).map((m) => ({
                    subject: a.puuid,
                    savedAt: Date.now(),
                    completed: true,
                    detail: demoMatch(m.id),
                  }))
                : [],
            markets: d.store.status === 'ready' ? observedMarkets(a.puuid, d.store.data) : [],
            storeHistory: history,
            profile: { rank: d.rank, xp: d.xp, loadout: d.loadout, progression: d.progression },
            settings,
          }),
        ),
      );
    },
    [actions.listPresets, aim.aimPresets, history, settings],
  );
  const estimateBackupSize = useCallback(async (includeReports: boolean): Promise<number> => {
    const a = activeRef.current;
    if (!a || a.demo) return 0;
    const estimate = (await getRuntime()).repository.estimateBackupSize;
    return estimate ? estimate(a.puuid, includeReports) : 0;
  }, []);
  const restoreBackupData = useCallback(
    async (input: BackupData, restoreSettings: boolean, overwrite = false) => {
      const a = activeRef.current,
        stamp = epoch.current;
      if (!a) throw new AppError('NO_ACCOUNT', 'Select an account.');
      const guard = () => {
        if (epoch.current !== stamp || activeRef.current?.puuid !== a.puuid)
          throw new AppError('ACCOUNT_CHANGED', 'The selected account changed.');
      };
      const data = validateBackupData(input);
      if (data.account.puuid !== a.puuid)
        throw new AppError('BACKUP_ACCOUNT', 'Sign in to the account named in this backup first.');
      if (a.demo) {
        const existing = await actions.listPresets();
        for (const p of data.presets)
          if (!existing.some((x) => x.id === p.id))
            await actions.savePreset(p.name, p.weapons, p.id);
        for (const p of data.aimPresets)
          if (!aim.aimPresets.some((x) => x.id === p.id))
            await aim.saveAimPreset(p.name, p.profile, p.sensitivity, p.id);
        guard();
        demoWishes.current = [...new Set([...demoWishes.current, ...data.wishlist])];
        setWishlist(demoWishes.current);
        setHistory((previous) => [
          ...new Map([...data.storeHistory, ...previous].map((x) => [x.id, x])).values(),
        ]);
        setSnapshot((previous) => {
          if (!previous) return previous;
          const own = data.matches.filter((m) => m.subject === a.puuid).map((m) => m.summary);
          return {
            ...previous,
            ...data.profile,
            matches: {
              status: 'ready',
              fetchedAt: Date.now(),
              data: mergeMatchSummaries(
                previous.matches.status === 'ready' ? previous.matches.data : [],
                own,
              ),
            },
          };
        });
        if (restoreSettings) {
          const next = { ...data.settings, allowPurchases: settings.allowPurchases };
          setSettings(next);
          await (await getRuntime()).repository.saveSettings(next);
        }
        return;
      }
      const runtime = await getRuntime();
      guard();
      await runtime.repository.restoreAccountData(a.puuid, data, restoreSettings, guard, overwrite);
      guard();
      const [saved, wishes, entries, savedMarketRows, prefs] = await Promise.all([
        runtime.repository.snapshot(a.puuid),
        runtime.repository.wishlist(a.puuid),
        runtime.repository.history(a.puuid),
        runtime.repository.marketHistory(a.puuid),
        runtime.repository.settings(),
      ]);
      guard();
      setSnapshot(saved);
      setWishlist(wishes);
      setHistory(entries);
      setMarkets(savedMarketRows);
      setSettings(prefs);
      setLinkRevision((v) => v + 1);
    },
    [actions.listPresets, actions.savePreset, aim.aimPresets, aim.saveAimPreset, settings],
  );
  const cloudSyncAttempts = useRef(new Map<string, number>());
  const cloudSyncRuns = useRef(new Map<string, Promise<boolean>>());
  const syncCloudBackup = useCallback(async () => {
    const account = activeRef.current;
    if (!account || account.demo || !cloudAvailable()) return false;
    const running = cloudSyncRuns.current.get(account.puuid);
    if (running) return running;
    const work = (async () => {
      const key = await savedCloudKey(account.puuid);
      if (!key || activeRef.current?.puuid !== account.puuid) return false;
      const identity = cloudIdentityFromKey(key, account.puuid);
      await syncEncryptedCloudBackup(
        identity,
        () => exportBackupData(false),
        (merged) => restoreBackupData(merged, false, true),
      );
      return activeRef.current?.puuid === account.puuid;
    })().finally(() => {
      if (cloudSyncRuns.current.get(account.puuid) === work) cloudSyncRuns.current.delete(account.puuid);
    });
    cloudSyncRuns.current.set(account.puuid, work);
    return work;
  }, [exportBackupData, restoreBackupData]);
  const tryCloudSync = useCallback(
    (minInterval: number) => {
      const account = activeRef.current;
      if (!account || account.demo || !cloudAvailable()) return false;
      const last = cloudSyncAttempts.current.get(account.puuid) ?? 0;
      if (Date.now() - last < minInterval) return false;
      cloudSyncAttempts.current.set(account.puuid, Date.now());
      void syncCloudBackup().catch((error) => {
        cloudSyncAttempts.current.set(
          account.puuid,
          (error as AppError).code === 'DELETED' ? Number.MAX_SAFE_INTEGER : Date.now() - 5.5 * 3600000,
        );
      });
      return true;
    },
    [syncCloudBackup],
  );
  useEffect(() => {
    if (!active || active.demo) return;
    tryCloudSync(6 * 3600000);
  }, [active, tryCloudSync]);
  useEffect(() => {
    if (!['ios', 'android'].includes(Platform.OS)) return;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background' || state === 'inactive') tryCloudSync(15 * 60000);
    });
    return () => subscription.remove();
  }, [tryCloudSync]);
  const playerRank = useCallback(async (player: PlayerRef) => {
    const account = activeRef.current;
    if (!account) throw new AppError('NO_ACCOUNT', 'Select an account.');
    if (account.demo) {
      const r = makeDemo().snapshot.rank;
      if (r.status === 'ready') return r.data;
      throw new AppError('DEMO', 'No demo rank.');
    }
    return (await (await getRuntime()).client(account.puuid)).rank(
      player.subject,
      false,
      preferredRankQueue(settingsRef.current.gamePlatform),
    );
  }, []);
  const ownedAgentIds = useCallback(async (fresh = true) => {
    const account = activeRef.current;
    if (!account) throw new AppError('NO_ACCOUNT', 'Select an account.');
    if (account.demo) return new Set(STARTER_AGENT_IDS);
    const client = await (await getRuntime()).client(account.puuid),
      ids = await client.ownedIds(ITEM_TYPES.agent, fresh);
    for (const id of STARTER_AGENT_IDS) ids.add(id);
    return ids;
  }, []);
  const mapRatings = useCallback(async () => {
    const account = activeRef.current;
    if (!account) throw new AppError('NO_ACCOUNT', 'Select an account.');
    if (account.demo) return demoMapRatings();
    const state = snapshotRef.current;
    const rank =
      state?.accountId === account.puuid && state.rank.status === 'ready'
        ? state.rank.data
        : undefined;
    return (await (await getRuntime()).client(account.puuid)).mapRatings(
      account.puuid,
      rank?.currentSeason ? rank.seasonId : undefined,
    );
  }, []);
  const mailbox = useCallback(async (fresh = false): Promise<RiotMail[]> => {
    const account = activeRef.current;
    if (!account) throw new AppError('NO_ACCOUNT', 'Select an account.');
    if (account.demo) return applySeenMail(demoMailbox(account.puuid), demoSeenMails.current);
    const stamp = epoch.current,
      runtime = await getRuntime(),
      remoteMails = await (await runtime.client(account.puuid)).mailbox(fresh);
    if (epoch.current !== stamp || activeRef.current?.puuid !== account.puuid)
      throw new AppError('ACCOUNT_CHANGED', 'The selected account changed.');
    const mails = applySeenMail(remoteMails, await readSeenMail(runtime.repository, account.puuid));
    await runtime.repository.setNotificationStamp(
      `mailbox.${account.puuid}.v1`,
      encodeMailboxCache(mails),
    );
    setMailUnread(unreadMailCount(mails));
    return mails;
  }, []);
  const markMailSeen = useCallback(async (mailId: string) => {
    const account = activeRef.current;
    if (!account) return;
    if (account.demo) {
      demoSeenMails.current.add(mailId.toLowerCase());
      setMailUnread(unreadMailCount(applySeenMail(demoMailbox(account.puuid), demoSeenMails.current)));
      return;
    }
    const runtime = await getRuntime(),
      key = mailSeenKey(account.puuid),
      seen = await readSeenMail(runtime.repository, account.puuid);
    seen.add(mailId.toLowerCase());
    await runtime.repository.setNotificationStamp(key, JSON.stringify([...seen].slice(-500)));
    const cached = decodeMailboxCache(
      await runtime.repository.notificationStamp(`mailbox.${account.puuid}.v1`),
    );
    if (cached) {
      const mails = applySeenMail(cached.mails, seen);
      await runtime.repository.setNotificationStamp(
        `mailbox.${account.puuid}.v1`,
        encodeMailboxCache(mails, cached.fetchedAt),
      );
      if (activeRef.current?.puuid === account.puuid) setMailUnread(unreadMailCount(mails));
    }
  }, []);
  const esports = useCallback(async (fresh = false): Promise<{
    schedule: EsportsMatch[];
    results: EsportsMatch[];
  }> => {
    if (activeRef.current?.demo)
      return { schedule: demoEsportsSchedule(), results: demoEsportsResults() };
    const runtime = await getRuntime(),
      [schedule, results] = await Promise.all([
        runtime.esportsClient.schedule(fresh),
        runtime.esportsClient.results(fresh),
      ]);
    return { schedule, results };
  }, []);
  const premier = useCallback(async (fresh = false) => {
    const account = activeRef.current;
    if (!account) throw new AppError('NO_ACCOUNT', 'Select an account.');
    if (account.demo) return demoPremier(account.puuid);
    const stamp = epoch.current,
      data = await (await (await getRuntime()).client(account.puuid)).premierOverview(fresh);
    if (epoch.current !== stamp || activeRef.current?.puuid !== account.puuid)
      throw new AppError('ACCOUNT_CHANGED', 'The selected account changed.');
    return data;
  }, []);
  const storageUsage = useCallback(async () => {
    const runtime = await getRuntime(),
      [groups, linked] = await Promise.all([
        runtime.repository.storageUsage(),
        runtime.repository.accounts(),
      ]),
      chats = await chatStorageUsage(linked.map((account) => account.puuid));
    return [...groups, { kind: 'chats' as const, ...chats }];
  }, []);
  const deleteStorageData = useCallback(async (kind: DeletableStorageKind) => {
    const runtime = await getRuntime();
    await runtime.repository.deleteStorageData(kind);
    if (kind === 'market-history') {
      setHistory([]);
      setMarkets([]);
    }
  }, []);
  return {
    ...social,
    ...actions,
    ...aim,
    observedIdentity: observedIdentity?.accountId === active?.puuid ? observedIdentity : null,
    booting,
    accounts,
    active,
    snapshot: snapshot?.accountId === active?.puuid ? snapshot : null,
    catalog,
    wishlist,
    history,
    markets,
    settings,
    busy,
    message,
    dismissMessage: () => setMessage(null),
    ensureCatalog,
    refreshCatalog,
    setTheme,
    setAccent,
    setAutoChatHistory,
    setBackgroundChatHistory,
    setAutoplayVideos,
    setVideoSound,
    savedMarkets,
    exportBackupData,
    estimateBackupSize,
    restoreBackupData,
    syncCloudBackup,
    refreshMedia,
    refresh,
    switchAccount,
    enterDemo: () => switchAccount(DEMO_ACCOUNT),
    leaveDemo: () => switchAccount(accounts[0] ?? null),
    link,
    remove,
    signOut,
    toggleWish,
    saveSettings,
    clearCache,
    matchDetail,
    leaderboard,
    moreMatches,
    refreshLive,
    refreshProfile,
    cachedPlayerProfile,
    playerProfile,
    sharedMatchesWith,
    playerMatches,
    playerRank,
    ownedAgentIds,
    mapRatings,
    esports,
    mailbox,
    markMailSeen,
    mailUnread,
    premier,
    storageUsage,
    deleteStorageData,
    refreshFriendPortrait,
    liveEquipment,
    selectAgent,
    quitMatch,
    quitPregame,
    penalties,
    freshLoadout,
    saveIdentity,
  };
}
export type AppModel = ReturnType<typeof useApp>;
