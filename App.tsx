import { ArtworkRevisionProvider } from './src/ui/ArtworkRevision';
import { RetainedTabs } from './src/ui/RetainedTabs';
import { NativeTabs, nativeTabsAvailable } from './src/ui/NativeTabs';
import { uiCrash, type UiCrash } from './src/core/crashReport';
import { requestDiagnostics } from './src/core/diagnostics';
import { detailedDiagnosticReport, flushDetailedDiagnostics } from './src/core/detailedDiagnostics';
import { diagnosticContext } from './src/platform/diagnosticContext';
import { saveDiagnosticFile } from './src/platform/diagnosticExport';
import { safeError } from './src/core/validation';
import { ScrollHeader, TabSwitcherContext, toolbarButton } from './src/ui/ScrollHeader';
import { sameScreenModel } from './src/core/screenInputs';
import { NavSurface, useNavGlass } from './src/ui/NavSurface';
import { selectionTick } from './src/platform/haptics';
import { SkeletonProvider } from './src/ui/Skeleton';
import { AccountsModal, type AccountRoute } from './src/ui/AccountsModal';
import { NavInsetContext } from './src/ui/NavInsets';
import { listenNotificationTaps } from './src/platform/notifications';
import { ScreenTransition } from './src/ui/ScreenTransition';
import { FriendsScreen } from './src/ui/FriendsScreen';
import { PlayerAvatar } from './src/ui/PlayerAvatar';
import { ExplorerModal } from './src/ui/Explorer';
import type { ExplorerRoute } from './src/ui/explorerTypes';
import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Appearance,
  BackHandler,
  Image,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as QuickActions from 'expo-quick-actions';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useApp, type AppModel } from './src/state/useApp';
import { useLiveNotifier } from './src/state/useLiveNotifier';
import { useOwnLiveProgress } from './src/state/useLiveMatchData';
import type { CatalogItem } from './src/core/types';
import { PrivacyGuard } from './src/ui/PrivacyGuard';
import {
  AccountScreen,
  CollectionScreen,
  MatchesScreen,
  ProgressScreen,
  StoreScreen,
  type ScreenName,
} from './src/ui/screens';
import { Button, IconButton } from './src/ui/components';
import { ThemeProvider, useTheme, useThemedStyles, type Palette } from './src/ui/theme';
const LOGO = require('./assets/logo.png');
const NAV: { id: ScreenName; label: string; icon: React.ComponentProps<typeof Feather>['name'] }[] =
  [
    { id: 'matches', label: 'Profile', icon: 'user' },
    { id: 'store', label: 'Store', icon: 'shopping-bag' },
    { id: 'progress', label: 'Battle Pass', icon: 'award' },
    { id: 'collection', label: 'Collection', icon: 'grid' },
    { id: 'friends', label: 'Friends', icon: 'users' },
  ];
const SCREEN_TITLES: Record<ScreenName, string> = {
  store: 'Store',
  progress: 'Battle Pass',
  collection: 'Collection',
  friends: 'Friends',
  matches: 'Profile',
  account: 'Settings',
};
class Boundary extends React.Component<
  { children: React.ReactNode; model?: AppModel },
  { crash: UiCrash | null }
> {
  state: { crash: UiCrash | null } = { crash: null };
  static getDerivedStateFromError(error: unknown) {
    return { crash: uiCrash(error) };
  }
  componentDidCatch(error: unknown, info: React.ErrorInfo) {
    this.setState({ crash: uiCrash(error, info.componentStack) });
  }
  render() {
    return this.state.crash ? (
      <BoundaryFallback
        crash={this.state.crash}
        model={this.props.model}
        onRetry={() => this.setState({ crash: null })}
      />
    ) : (
      this.props.children
    );
  }
}
function BoundaryFallback({
  crash,
  model,
  onRetry,
}: {
  crash: UiCrash;
  model?: AppModel;
  onRetry(): void;
}) {
  const { C, S } = useTheme();
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState('');
  const errorSummary = `${crash.name}: ${crash.message}`;
  const exportDiagnostics = async () => {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      await flushDetailedDiagnostics();
      let application: unknown = { unavailable: 'The app model did not finish loading.' };
      if (model)
        try {
          application = await diagnosticContext(model, () => {});
        } catch (error) {
          const issue = safeError(error);
          application = { contextError: { code: issue.code, message: issue.message } };
        }
      let nativeTabs = false;
      try {
        nativeTabs = nativeTabsAvailable();
      } catch {}
      const report = detailedDiagnosticReport(
        {
          crash,
          runtime: { platform: Platform.OS, platformVersion: Platform.Version, nativeTabs },
          application,
        },
        requestDiagnostics(),
      );
      const filename =
        'Outpost-crash-' + new Date(crash.at).toISOString().replace(/[:.]/g, '-') + '.json';
      setMessage(await saveDiagnosticFile(JSON.stringify(report), filename));
    } catch (error) {
      setMessage(safeError(error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <SafeAreaView style={S.page}>
      <ScrollView
        alwaysBounceVertical={false}
        contentContainerStyle={{
          flexGrow: 1,
          alignItems: 'center',
          justifyContent: 'center',
          padding: 30,
          gap: 12,
        }}
      >
        <Feather name="alert-triangle" color={C.gold} size={28} />
        <Text accessibilityRole="header" style={S.h2}>
          Outpost hit a display error
        </Text>
        <Text style={[S.body, { maxWidth: 420, textAlign: 'center' }]}>
          Export a redacted JSON report with the error and recent request diagnostics, then share it
          privately with the developer.
        </Text>
        <Text
          selectable
          numberOfLines={6}
          style={[S.small, { maxWidth: 420, fontFamily: 'monospace', textAlign: 'center' }]}
        >
          {errorSummary}
        </Text>
        <View style={{ width: '100%', maxWidth: 360, gap: 10 }}>
          <Button
            title={busy ? 'Preparing diagnostics...' : 'Export diagnostics (JSON)'}
            icon="download"
            disabled={busy}
            onPress={() => void exportDiagnostics()}
          />
          <Button secondary title="Try again" icon="refresh-cw" disabled={busy} onPress={onRetry} />
        </View>
        {message ? (
          <Text
            accessibilityRole="alert"
            style={[S.small, { maxWidth: 420, color: C.gold, textAlign: 'center' }]}
          >
            {message}
          </Text>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
function Main() {
  const model = useApp(),
    live = useOwnLiveProgress(model);
  useLiveNotifier(
    live.game,
    undefined,
    model.settings.liveMatchAlerts !== false,
    live.current,
  );
  return (
    <ThemeProvider preference={model.settings.theme} accent={model.settings.accent}>
      <SkeletonProvider>
        <Boundary model={model}>
          <AppContent model={model} />
        </Boundary>
      </SkeletonProvider>
    </ThemeProvider>
  );
}
function AppContent({ model }: { model: AppModel }) {
  const { C, S, isDark } = useTheme();
  const styles = useThemedStyles(makeStyles),
    insets = useSafeAreaInsets();
  const [accountRoute, setAccountRoute] = useState<AccountRoute | null>(null),
    [notice, setNotice] = useState<{ kind: string; accountId: string; peer?: string } | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'web')
      Appearance.setColorScheme(
        model.settings.theme === 'system'
          ? 'unspecified'
          : model.settings.theme === 'light'
            ? 'light'
            : 'dark',
      );
  }, [model.settings.theme]);
  const narrow = useWindowDimensions().width < 360;
  const navGlass = useNavGlass();
  const nativeTabs = nativeTabsAvailable();
  const [tab, setTab] = useState<ScreenName>('store');
  const [explorer, setExplorer] = useState<{ accountId: string; routes: ExplorerRoute[] } | null>(
    null,
  );
  const onNavigate = useCallback(
    (route: ExplorerRoute) => {
      const id = model.active?.puuid;
      if (id)
        setExplorer((old) => ({
          accountId: id,
          routes: [...(old?.accountId === id ? old.routes : []).slice(-11), route],
        }));
    },
    [model.active?.puuid],
  );
  const onBack = useCallback(
    () =>
      setExplorer((old) =>
        old && old.routes.length > 1 ? { ...old, routes: old.routes.slice(0, -1) } : null,
      ),
    [],
  );
  const autoOpenedLive = useRef<string | null>(null);
  const previousLive = useRef<{ account?: string; matchId?: string; state?: string }>({});
  const endedLiveMatch = useRef<{ account?: string; id: string; at: number } | null>(null);
  const autoOpenedFinal = useRef<string | null>(null);
  useEffect(() => {
    const section = model.snapshot?.liveGame,
      account = model.active?.puuid;
    if (section?.status !== 'ready') return;
    const game = section.data,
      previous = previousLive.current;
    if (
      previous.account === account &&
      previous.state === 'in_game' &&
      previous.matchId &&
      (game.state !== 'in_game' || game.matchId !== previous.matchId)
    )
      endedLiveMatch.current = { account, id: previous.matchId, at: Date.now() };
    previousLive.current = { account, matchId: game.matchId, state: game.state };
  }, [model.active?.puuid, model.snapshot?.liveGame]);
  useEffect(() => {
    if (model.settings.autoOpenLive === false || model.active?.demo) return;
    const ended = endedLiveMatch.current;
    if (!ended || ended.account !== model.active?.puuid || Date.now() - ended.at > 10 * 60000)
      return;
    const matches =
      model.snapshot?.matches.status === 'ready' ? model.snapshot.matches.data : undefined;
    if (!matches?.some((match) => match.id === ended.id)) return;
    if (autoOpenedFinal.current === ended.id) return;
    autoOpenedFinal.current = ended.id;
    endedLiveMatch.current = null;
    onNavigate({ type: 'match', id: ended.id });
  }, [
    model.settings.autoOpenLive,
    model.active?.demo,
    model.active?.puuid,
    model.snapshot?.matches,
    onNavigate,
  ]);
  useEffect(() => {
    if (model.settings.autoOpenLive === false || model.active?.demo) return;
    const section = model.snapshot?.liveGame;
    if (section?.status !== 'ready') return;
    const game = section.data;
    if (!game.matchId || !['agent_select', 'in_game'].includes(game.state)) return;
    const key = `${model.active?.puuid}:${game.matchId}:${game.state}`;
    if (autoOpenedLive.current === key) return;
    autoOpenedLive.current = key;
    const top = explorer?.routes.at(-1);
    if (top?.type !== 'live') onNavigate({ type: 'live' });
  }, [
    model.settings.autoOpenLive,
    model.active?.demo,
    model.active?.puuid,
    model.snapshot?.liveGame,
    explorer,
    onNavigate,
  ]);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    setExplorer(null);
    setTab('store');
  }, [model.active?.puuid]);
  const onLink = useCallback(
    (expectedId?: string) => setAccountRoute({ type: 'login', expectedId }),
    [],
  );
  const openSettings = useCallback(() => setTab('account'), []);
  const backToProfile = useCallback(() => setTab('matches'), []);
  const openAccounts = useCallback(() => setAccountRoute({ type: 'picker' }), []);
  useEffect(() => {
    if (tab !== 'account' || explorer || accountRoute) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      backToProfile();
      return true;
    });
    return () => subscription.remove();
  }, [tab, explorer, accountRoute, backToProfile]);
  const onItem = useCallback(
    (value: CatalogItem) => {
      onNavigate({ type: 'item', item: value });
    },
    [onNavigate],
  );
  const openUrl = useCallback(
    (url?: string | null) => {
      if (!url || !url.toLowerCase().startsWith('outpost://')) return;
      const target = (url.replace(/^outpost:\/\//i, '').split(/[?#]/)[0] ?? '')
        .replace(/^\/+|\/+$/g, '')
        .toLowerCase();
      if (target === 'live') onNavigate({ type: 'live' });
      else if (target === 'party') onNavigate({ type: 'party' });
      else if (['store', 'progress', 'collection', 'friends', 'matches'].includes(target)) {
        setExplorer(null);
        setTab(target as ScreenName);
      } else if (target === 'ranked' || target === 'rank') {
        setExplorer(null);
        setTab('matches');
      }
    },
    [onNavigate],
  );
  useEffect(() => {
    void Linking.getInitialURL().then(openUrl).catch(() => {});
    const subscription = Linking.addEventListener('url', ({ url }) => openUrl(url));
    return () => subscription.remove();
  }, [openUrl]);
  useEffect(() => {
    if (!['ios', 'android'].includes(Platform.OS)) return;
    const actionIcon = (symbol: string) => (Platform.OS === 'ios' ? `symbol:${symbol}` : 'ic_launcher');
    const openAction = (action?: { params?: Record<string, unknown> | null } | null) => {
      const href = action?.params?.href;
      if (typeof href === 'string') openUrl(href);
    };
    void QuickActions.setItems([
      {
        id: 'live',
        title: 'Live match',
        subtitle: 'Open current game',
        icon: actionIcon('gamecontroller.fill'),
        params: { href: 'outpost://live' },
      },
      {
        id: 'store',
        title: 'Daily shop',
        subtitle: 'Check today’s offers',
        icon: actionIcon('bag.fill'),
        params: { href: 'outpost://store' },
      },
      {
        id: 'party',
        title: 'Party',
        subtitle: 'Queue and invites',
        icon: actionIcon('person.2.fill'),
        params: { href: 'outpost://party' },
      },
      {
        id: 'progress',
        title: 'Battle Pass',
        subtitle: 'Missions and rewards',
        icon: actionIcon('star.fill'),
        params: { href: 'outpost://progress' },
      },
    ]).catch(() => {});
    openAction(QuickActions.initial);
    const subscription = QuickActions.addListener(openAction);
    return () => subscription.remove();
  }, [openUrl]);
  useEffect(() => listenNotificationTaps(setNotice), []);
  useEffect(() => {
    if (!notice || model.booting || accountRoute) return;
    const a = model.accounts.find((a) => a.puuid === notice.accountId);
    if (!a) {
      setNotice(null);
      return;
    }
    if (model.active?.puuid !== a.puuid) {
      model.switchAccount(a);
      return;
    }
    if (notice.kind === 'chat' && notice.peer) onNavigate({ type: 'chat', subject: notice.peer });
    else if (notice.kind === 'mail' || notice.kind === 'news') onNavigate({ type: 'mailbox' });
    else setTab('store');
    setNotice(null);
  }, [notice, model.booting, model.accounts, model.active?.puuid, onNavigate, accountRoute]);
  const ownCard =
    model.snapshot?.loadout.status === 'ready'
      ? model.snapshot.loadout.data.card
      : model.observedIdentity?.player.card;
  const expired =
    model.active && !model.active.demo && model.active.expiresAt <= now && !model.active.canReauth;
  const accountSwitcher = model.active ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Switch account, ${model.active.gameName}`}
        accessibilityHint="You can also hold the Profile tab to switch accounts."
        onPress={openAccounts}
        style={({ pressed }) => [toolbarButton, pressed && { opacity: 0.65 }]}
      >
        <PlayerAvatar card={ownCard} catalog={model.catalog} size={32} circular />
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 6,
            left: 6,
            width: 32,
            height: 32,
            borderRadius: 16,
            borderWidth: 1,
            borderColor: C.border,
          }}
        />
      </Pressable>
  ) : null;
  const hideTabs = tab === 'account' || !!explorer || !!accountRoute;
  const app = (
    <ArtworkRevisionProvider catalog={model.catalog}>
      <SafeAreaView style={S.page} edges={['top', 'left', 'right']}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <View
          style={styles.shell}
          aria-hidden={!!explorer || !!accountRoute}
          accessibilityElementsHidden={!!explorer || !!accountRoute}
          importantForAccessibility={
            explorer || accountRoute ? 'no-hide-descendants' : 'auto'
          }
        >
          {model.booting ? (
            <View style={styles.center}>
              <Image source={LOGO} style={styles.bootLogo} />
              <ActivityIndicator color={C.accent} />
            </View>
          ) : !model.active ? (
            <ScrollView contentContainerStyle={styles.welcome}>
              <View style={[S.row, { gap: 12 }]}>
                <Image source={LOGO} style={styles.logo} />
                <Text style={styles.wordmark}>OUTPOST</Text>
              </View>
              <LinearGradient
                colors={['#FF465529', '#7CC4FF14', C.background]}
                style={styles.welcomeArt}
              >
                <Image source={LOGO} style={styles.welcomeLogo} />
              </LinearGradient>
              <View style={{ gap: 10 }}>
                <Text style={S.eyebrow}>VALORANT COMPANION</Text>
                <Text style={[S.title, { fontSize: 36, lineHeight: 42 }]}>
                  {'Your store, collection\nand matches.'}
                </Text>
                <Text style={S.body}>
                  Check daily offers, track your wishlist and review your games in one place.
                </Text>
              </View>
              <View style={{ gap: 12 }}>
                <Button title="Try the demo" onPress={model.enterDemo} icon="play" />
                {Platform.OS === 'web' ? (
                  <Text style={S.small}>Sign-in needs the mobile app</Text>
                ) : (
                  <Button title="Connect Riot account" secondary onPress={() => onLink()} icon="log-in" />
                )}
              </View>
            </ScrollView>
          ) : (
            <>
              {expired && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => onLink(model.active!.puuid)}
                  style={styles.notice}
                >
                  <Feather name="lock" color={C.accent} size={14} />
                  <Text style={[S.small, { color: C.ink, flex: 1 }]}>
                    Session expired. Tap to sign in again.
                  </Text>
                  <Feather name="chevron-right" color={C.subtle} size={16} />
                </Pressable>
              )}
              <NavInsetContext.Provider value={(tab === 'account' ? 0 : 76) + insets.bottom}>
                {nativeTabs ? (
                  <>
                  <NativeTabs
                    tabBarHidden={hideTabs}
                    active={tab === 'account' ? 'matches' : tab}
                    interactive={!explorer && !accountRoute}
                    onChange={setTab}
                    onProfileLongPress={openAccounts}
                    render={(scene, visible) => (
                      <ScreenSlot
                        key={scene}
                        visible={visible}
                        tab={scene}
                        model={model}
                        onItem={onItem}
                        onLink={onLink}
                        onNavigate={onNavigate}
                        onOpenSettings={openSettings}
                        onOpenAccounts={openAccounts}
                      />
                    )}
                  />
                  {tab === 'account' ? (
                    <View
                      style={[StyleSheet.absoluteFill, { backgroundColor: C.background }]}
                      testID="settings-overlay"
                    >
                      <ScreenSlot
                        visible
                        tab="account"
                        model={model}
                        onBackToProfile={backToProfile}
                        onOpenAccounts={openAccounts}
                        onItem={onItem}
                        onLink={onLink}
                        onNavigate={onNavigate}
                      />
                    </View>
                  ) : null}
                  </>
                ) : (
                  <ScreenTransition scene={`${model.active.puuid}:${tab}`}>
                    <RetainedTabs
                      key={model.active.puuid}
                      active={tab}
                      interactive={!explorer && !accountRoute}
                      render={(scene, visible) => (
                        <ScreenSlot
                          key={scene}
                          visible={visible}
                          tab={scene}
                          model={model}
                          onItem={onItem}
                          onLink={onLink}
                          onNavigate={onNavigate}
                          onOpenSettings={openSettings}
                          onBackToProfile={backToProfile}
                          onOpenAccounts={openAccounts}
                        />
                      )}
                    />
                  </ScreenTransition>
                )}
              </NavInsetContext.Provider>
              {!nativeTabs && !hideTabs && (
                <NavSurface
                  testID="floating-bottom-nav"
                  style={[
                    styles.nav,
                    { bottom: 0, paddingBottom: insets.bottom },
                    !navGlass && { backgroundColor: C.surface },
                  ]}
                >
                  {NAV.map((nav) => {
                    const selected = tab === nav.id;
                    return (
                      <Pressable
                        key={nav.id}
                        testID={`tab-${nav.id}`}
                        accessibilityRole="tab"
                        accessibilityLabel={nav.label}
                        accessibilityHint={nav.id === 'matches' ? 'Hold to switch accounts.' : undefined}
                        accessibilityActions={nav.id === 'matches' ? [{ name: 'switchAccount', label: 'Switch account' }] : undefined}
                        onAccessibilityAction={nav.id === 'matches' ? (event) => {
                          if (event.nativeEvent.actionName === 'switchAccount') openAccounts();
                        } : undefined}
                        onLongPress={nav.id === 'matches' ? openAccounts : undefined}
                        aria-selected={selected}
                        accessibilityState={{ selected }}
                        style={styles.navItem}
                        onPress={() => {
                          if (!selected) selectionTick();
                          setTab(nav.id);
                        }}
                      >
                        <Feather
                          name={nav.icon}
                          size={20}
                          color={selected ? C.accent : navGlass ? C.muted : C.subtle}
                        />
                        <Text
                          numberOfLines={1}
                          adjustsFontSizeToFit
                          minimumFontScale={0.85}
                          style={[
                            styles.navLabel,
                            narrow && { fontSize: 9 },
                            selected && { color: C.accent, fontWeight: '700' },
                          ]}
                        >
                          {nav.id === 'progress' ? 'Pass' : nav.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </NavSurface>
              )}
            </>
          )}
          {model.message && (
            <View style={styles.message}>
              <Feather name="info" size={18} color={C.gold} />
              <Text style={[S.body, { flex: 1, fontSize: 13 }]}>{model.message}</Text>
              <IconButton icon="x" label="Dismiss message" onPress={model.dismissMessage} />
            </View>
          )}
        </View>
        <AccountsModal
          route={accountRoute}
          model={model}
          onRoute={setAccountRoute}
          onClose={() => setAccountRoute(null)}
        />
        <ExplorerModal
          model={model}
          routes={explorer?.accountId === model.active?.puuid ? (explorer?.routes ?? []) : []}
          onNavigate={onNavigate}
          onBack={onBack}
        />
        <PrivacyGuard />
      </SafeAreaView>
    </ArtworkRevisionProvider>
  );
  return <TabSwitcherContext value={accountSwitcher}>{app}</TabSwitcherContext>;
}

const ScreenSlot = memo(
  function ScreenSlot({
    tab,
    visible,
    model,
    onItem,
    onLink,
    onNavigate,
    onOpenSettings,
    onOpenAccounts,
    onBackToProfile,
  }: {
    tab: ScreenName;
    visible: boolean;
    model: AppModel;
    onItem(item: CatalogItem): void;
    onLink(expectedId?: string): void;
    onNavigate: (route: ExplorerRoute) => void;
    onOpenSettings?(): void;
    onOpenAccounts(): void;
    onBackToProfile?(): void;
  }) {
    const screens = {
      store: StoreScreen,
      collection: CollectionScreen,
      progress: ProgressScreen,
      matches: MatchesScreen,
      account: AccountScreen,
      friends: FriendsScreen,
    };
    const Screen = screens[tab];
    const action = tab === 'matches' && onOpenSettings
      ? { icon: 'settings' as const, label: 'Settings', testID: 'open-settings', onPress: onOpenSettings }
      : tab === 'store'
        ? { icon: 'clock' as const, label: 'Rotation history', onPress: () => onNavigate({ type: 'market-history' }) }
        : tab === 'collection'
          ? { icon: 'search' as const, label: 'Search all collection items', onPress: () => onNavigate({ type: 'collection', kind: 'all', scope: 'catalog' }) }
          : tab === 'friends'
            ? { icon: 'message-square' as const, label: 'Open chats', onPress: () => onNavigate({ type: 'friends' }) }
            : undefined;
    const scene = (
        <Screen
          model={model}
          onItem={onItem}
          onLink={onLink}
          onNavigate={onNavigate}
          onOpenAccounts={onOpenAccounts}
          onBackToProfile={onBackToProfile}
        />
    );
    return tab === 'account' ? scene : (
      <ScrollHeader title={SCREEN_TITLES[tab]} action={action}>{scene}</ScrollHeader>
    );
  },
  (a, b) => {
    if (
      a.tab !== b.tab ||
      a.onItem !== b.onItem ||
      a.onLink !== b.onLink ||
      a.onNavigate !== b.onNavigate ||
      a.onOpenSettings !== b.onOpenSettings ||
      a.onOpenAccounts !== b.onOpenAccounts ||
      a.onBackToProfile !== b.onBackToProfile
    )
      return false;
    if (!a.visible && !b.visible) return true;
    if (a.visible !== b.visible) return false;
    return sameScreenModel(a.tab, a.model, b.model);
  },
);

export default function App() {
  return (
    <SafeAreaProvider>
      <Boundary>
        <Main />
      </Boundary>
    </SafeAreaProvider>
  );
}
const makeStyles = (C: Palette) =>
  StyleSheet.create({
    shell: {
      flex: 1,
      width: '100%',
      maxWidth: 620,
      alignSelf: 'center',
      backgroundColor: C.background,
    },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 24 },
    bootLogo: { width: 96, height: 96, borderRadius: 24 },
    wordmark: { color: C.ink, fontSize: 14, letterSpacing: 3, fontWeight: '800' },
    logo: { width: 40, height: 40, borderRadius: 11 },
    headerLogo: { width: 30, height: 30, borderRadius: 8 },
    statusDot: { width: 7, height: 7, borderRadius: 4 },
    notice: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginHorizontal: 18,
      marginBottom: 8,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 12,
      backgroundColor: '#FF46551F',
      borderWidth: 1,
      borderColor: '#FF465540',
    },
    nav: {
      position: 'absolute',
      left: 0,
      right: 0,
      flexDirection: 'row',
      backgroundColor: C.surface,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: C.border,
      borderRadius: 0,
      paddingHorizontal: 0,
      paddingTop: 6,
      elevation: 6,
      zIndex: 20,
    },
    navItem: { flex: 1, alignItems: 'center', gap: 4, minHeight: 48, justifyContent: 'center' },
    navLabel: { color: C.subtle, fontSize: 10, fontWeight: '500', flexShrink: 1 },
    navIndicator: {
      position: 'absolute',
      top: 0,
      left: 2,
      right: 2,
      bottom: 0,
      borderRadius: 20,
      backgroundColor: C.raised,
    },
    navLens: { top: 1, bottom: 1, borderRadius: 22, backgroundColor: `${C.ink}14` },
    welcome: { flexGrow: 1, padding: 22, paddingBottom: 36, gap: 26 },
    welcomeArt: { height: 250, alignItems: 'center', justifyContent: 'center', borderRadius: 28 },
    welcomeLogo: { width: 160, height: 160, borderRadius: 40 },
    message: {
      position: 'absolute',
      bottom: 76,
      left: 14,
      right: 14,
      backgroundColor: C.raised,
      borderWidth: 1,
      borderColor: C.border,
      borderRadius: 16,
      padding: 12,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      elevation: 8,
    },
  });
