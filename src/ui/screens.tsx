import { isGauntlet, gauntletOwnResult } from '../core/gauntlet';
import { GauntletReportTeams } from './GauntletView';
import { GameDataPanel } from './GameDataPanel';
import { bundleContents, bundleArtwork } from '../core/bundles';
import { ArtworkImage } from './ArtworkImage';
import { hydrateMatchSummary, hydrateMatchDetail } from '../core/maps';
import { usePullRefresh } from '../state/usePullRefresh';
import { useLivePolling } from '../state/useLivePolling';
import { BackupPanel } from './BackupPanel';
import { Skeleton, MATCH_ROW_MIN_HEIGHT } from './Skeleton';
import { StoragePanel } from './StoragePanel';
import { AppIconPicker } from './AppIconPicker';
import { SettingsGuidePanel } from './SettingsGuidePanel';
import { UpdatePanel } from './UpdatePanel';
import { ArtworkBoundary } from './ArtworkBoundary';
import type { PreviewIssue } from '../state/useMatchPreviews';
import { CollectionHub } from './CollectionHub';
import { MissionsView } from './MissionsPanel';
import {
  MatchFilterBar,
  applyMatchFilter,
  activeFilterCount,
  matchFilterOptions,
  reconcileFilter,
  EMPTY_FILTER,
  type MatchFilter,
} from './MatchFilters';
import { RoundOverview, DuelMatrix } from './MatchVisuals';
import { PurchaseControls, PurchaseHistory } from './PurchaseControls';
import { useNavInset } from './NavInsets';
import { TabHeader, useScrollHeader } from './ScrollHeader';
import { SessionStatus } from './SessionStatus';
import { useMatchPreviews, useReplayDownloads } from '../state/useMatchPreviews';
import { ChatSettings } from './ChatSettings';
import { Image } from './CachedImage';
import { DiagnosticsPanel } from './DiagnosticsPanel';
import type { Navigate } from './explorerTypes';
import { playerLabel } from '../core/playerNames';
import { PlayerCover } from './profileViews';
import { ShareProfileButton } from './ShareProfileCard';
import { ShareMatchButton } from './ShareMatchCard';
import { PlayerAvatar } from './PlayerAvatar';
import { RankComparisonCard } from './RankCard';
import { groupRankedRewind, rewindEntryLabel } from '../core/rankedRewind';
import { performanceSummary, performanceTrend, matchAccolades, type MatchAccolades } from '../core/performance';
import { PerformanceCard } from './PerformanceCard';
import { TrendCard } from './TrendCard';
import { battlePassPlan } from '../core/battlePassPlan';
import { premadePartyColors } from '../core/premades';
import {
  battlePassMatchProgress,
  checkpointChargesForMatch,
  missionXpFromSources,
} from '../core/matchProgression';
import { rankTargetPlan, rankUpPlan } from '../core/rankUp';
import { truePeakRr } from '../core/rank';
import { observedSkinPrices, shopStats, skinPrice } from '../core/skinPricing';
import { LeaderboardCard } from './LeaderboardCard';
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  FlatList,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Constants from 'expo-constants';
import { SkinVideo } from './SkinVideo';
import type { AppModel } from '../state/useApp';
import type {
  CatalogItem,
  CatalogMedia,
  MatchDetail,
  MatchPlayer,
  MatchSummary,
  Progression,
  Ranked,
  RoundOutcome,
  Store,
  StoreOffer,
} from '../core/types';
import { MAX_ACCOUNTS, XP_PER_LEVEL } from '../core/types';
import { safeError } from '../core/validation';
import { catalogItem, hydrateItem } from '../core/catalog';
import { queueName, walletOverview } from '../core/normalize';
import { matchVisibleOnPlatform, preferredRankQueue, queueKey, queuePlatform } from '../core/queues';
import { ACCENT_ORDER, ACCENT_COLORS } from '../core/theme';
import {
  Badge,
  Button,
  CurrencyIcon,
  Empty,
  InfoRow,
  ItemArt,
  ListGroup,
  ListRow,
  ModalHeader,
  ModalPage,
  MoneyText,
  OfferGrid,
  ProgressBar,
  RarityIcon,
  Resource,
  SectionHeader,
  Tabs,
  Timer,
  WishButton,
  Toggle,
} from './components';
import { rarityColor, useTheme, useThemedStyles, type Palette } from './theme';

export type ScreenName = 'store' | 'collection' | 'progress' | 'matches' | 'account' | 'friends';
type Props = {
  model: AppModel;
  onItem(item: CatalogItem): void;
  onLink(expectedId?: string): void;
  onNavigate: Navigate;
  onOpenAccounts?(): void;
  onBackToProfile?(): void;
};
export const SHOW_SETTINGS_ACCOUNTS = false;
const date = (value?: number) =>
  value
    ? new Date(value).toLocaleString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '-';
const ago = (value?: number) => {
  if (!value) return '';
  const minutes = Math.round((Date.now() - value) / 60000);
  if (minutes < 60) return `${Math.max(1, minutes)}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return days < 30 ? `${days}d ago` : new Date(value).toLocaleDateString();
};
const duration = (ms?: number) =>
  ms ? `${Math.floor(ms / 60000)}m ${Math.round((ms % 60000) / 1000)}s` : undefined;
const winRate = (wins: number, games: number) =>
  games ? `${((wins * 100) / games).toFixed(1)}%` : '-';
const resultTone = (result: MatchDetail['result'] | undefined, C: Palette) =>
  result === 'WIN' ? C.mint : result === 'LOSS' ? C.danger : C.subtle;
const resultLabel = (result?: MatchDetail['result']) =>
  result === 'WIN'
    ? 'Victory'
    : result === 'LOSS'
      ? 'Defeat'
      : result === 'DRAW'
        ? 'Draw'
        : 'Unknown';
const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;
function Page({ model, children }: { model: AppModel; children: React.ReactNode }) {
  const pull = usePullRefresh(model.refresh, model.active?.puuid);
  const { C, S, isDark } = useTheme();
  const navInset = useNavInset();
  const scrollHeader = useScrollHeader();

  return (
    <Animated.ScrollView
      {...scrollHeader}
      contentContainerStyle={[S.content, { paddingBottom: 24 + navInset }]}
      refreshControl={
        <RefreshControl
          refreshing={pull.refreshing}
          onRefresh={pull.refresh}
          tintColor={C.accent}
        />
      }
      showsVerticalScrollIndicator={false}
    >
      {children}
    </Animated.ScrollView>
  );
}
function Countdown({
  label,
  expiresAt,
  offset,
  color,
  icon,
}: {
  label: string;
  expiresAt: number;
  offset: number;
  color: string;
  icon: React.ComponentProps<typeof Feather>['name'];
}) {
  const { C, S, isDark } = useTheme();
  const navInset = useNavInset();
  const styles = useThemedStyles(makeStyles);

  return (
    <LinearGradient
      colors={[`${color}2E`, `${color}08`]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.countdown, { borderColor: `${color}33` }]}
    >
      <View style={{ gap: 2 }}>
        <Text style={S.small}>{label}</Text>
        <Timer expiresAt={expiresAt} offset={offset} />
      </View>
      <View style={[styles.countdownIcon, { backgroundColor: `${color}26` }]}>
        <Feather name={icon} size={18} color={color} />
      </View>
    </LinearGradient>
  );
}
function Wallet({ model }: { model: AppModel }) {
  const { C, S, isDark } = useTheme();
  const navInset = useNavInset();
  const styles = useThemedStyles(makeStyles);

  return (
    <Resource section={model.snapshot?.wallet} title="Balances" loading={model.busy}>
      {(balances) => (
        <View style={styles.wallet} testID="compact-wallet">
          {walletOverview(balances).map((m, index) => (
            <React.Fragment key={m.currencyId}>
              {index > 0 && <View style={styles.currencyDivider} />}
            <View style={styles.currency}>
              <CurrencyIcon symbol={m.symbol} size={16} />
              <View style={{ flexShrink: 1, minWidth: 0, gap: 1 }}>
                <Text style={[S.small, { fontSize: 10, lineHeight: 14 }]}>{m.symbol}</Text>
                <Text
                  style={styles.balance}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.8}
                >
                  {m.amount === null ? '-' : m.amount.toLocaleString()}
                </Text>
              </View>
            </View>
            </React.Fragment>
          ))}
        </View>
      )}
    </Resource>
  );
}
function AgentFrame({ image, size = 48 }: { image?: string; size?: number }) {
  const { C, S, isDark } = useTheme();
  const navInset = useNavInset();
  const styles = useThemedStyles(makeStyles);

  return (
    <View style={[styles.agentFrame, { width: size, height: size, borderRadius: size / 4 }]}>
      {image ? (
        <Image
          source={{ uri: image }}
          style={{ width: '100%', height: '100%' }}
          resizeMode="cover"
        />
      ) : (
        <Feather name="user" size={size / 2.4} color={C.subtle} />
      )}
    </View>
  );
}
function MiniStat({
  label,
  value,
  color,
  compact = false,
}: {
  label: string;
  value: string | number | null;
  color?: string;
  compact?: boolean;
}) {
  const { C, S, isDark } = useTheme();
  const navInset = useNavInset();
  const styles = useThemedStyles(makeStyles);
  color ??= C.ink;

  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
      <Text style={[styles.miniValue, { color }, compact && { fontSize: 12 }]}>{value ?? '-'}</Text>
      <Text style={[styles.miniLabel, compact && { fontSize: 9 }]}>{label}</Text>
    </View>
  );
}
type StoreRow =
  | { id: string; kind: 'offers'; offers: StoreOffer[]; wide?: boolean }
  | { id: string; kind: 'bundle'; bundle: Store['bundles'][number] }
  | { id: string; kind: 'archive'; entries: [string, { name: string; image?: string }][] }
  | { id: string; kind: 'heading'; title: string; detail?: string };
const StoreGap = () => <View style={{ height: 12 }} />;
const storeKey = (row: StoreRow) => row.id;
const DailyOffer = memo(function DailyOffer({
  offer,
  wished,
  onWish,
  onItem,
}: {
  offer: StoreOffer;
  wished: boolean;
  onWish(id: string): void;
  onItem(item: CatalogItem): void;
}) {
  const { C, S } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`View ${offer.item.name}`}
      onPress={() => onItem(offer.item)}
      style={({ pressed }) => ({
        opacity: pressed ? 0.78 : 1,
        width: '100%',
        borderRadius: 20,
        backgroundColor: C.surface,
        overflow: 'hidden',
        borderWidth: 0,
        borderColor: 'transparent',
      })}
    >
      <View style={{ paddingHorizontal: 16, paddingTop: 6, paddingBottom: 14 }}>
        <View style={{ position: 'absolute', top: 12, right: 14, zIndex: 1 }}>
          <WishButton
            wished={wished}
            name={offer.item.name}
            onPress={() => onWish(offer.item.canonicalId)}
          />
        </View>
        <ItemArt item={offer.item} size={82} style={{ paddingHorizontal: 26 }} />
        <View style={[S.between, { alignItems: 'center' }]}>
          <View style={[S.row, { flex: 1, minWidth: 0, gap: 7 }]}>
            <RarityIcon rarity={offer.item.rarity} size={18} />
            <Text style={[S.h3, { flexShrink: 1 }]} numberOfLines={2}>
              {offer.item.name}
            </Text>
          </View>
          <MoneyText prices={offer.prices} />
        </View>
      </View>
    </Pressable>
  );
});
export function StoreScreen({ model, onItem, onNavigate }: Props) {
  const pull = usePullRefresh(model.refresh, model.active?.puuid);
  const { C, S } = useTheme(),
    styles = useThemedStyles(makeStyles),
    navInset = useNavInset();
  const scrollHeader = useScrollHeader();
  const [bundleLimit, setBundleLimit] = useState(12),
    [bundleSearch, setBundleSearch] = useState(false),
    [bundleQuery, setBundleQuery] = useState('');
  const archive = useMemo(
    () =>
      Object.entries(model.catalog.bundles)
        .filter(([, b]) => b.name.toLowerCase().includes(bundleQuery.trim().toLowerCase()))
        .sort((a, b) => a[1].name.localeCompare(b[1].name)),
    [model.catalog.bundles, bundleQuery],
  );
  const lastBundleQuery = useRef(bundleQuery);
  useEffect(() => {
    if (lastBundleQuery.current !== bundleQuery) {
      lastBundleQuery.current = bundleQuery;
      setBundleLimit(12);
    }
  }, [bundleQuery]);
  const [tab, setTab] = useState<'daily' | 'night' | 'bundles' | 'accessories'>(
    'daily',
  );
  const store = model.snapshot?.store.status === 'ready' ? model.snapshot.store.data : undefined;
  const onWish = useCallback(
    (id: string) => {
      void model.toggleWish(id);
    },
    [model.toggleWish],
  );
  const rows = useMemo(() => {
    const result: StoreRow[] = [];
    const addOffers = (prefix: string, offers: StoreOffer[], wide = false) => {
      const batch = wide ? 1 : 2;
      for (let i = 0; i < offers.length; i += batch)
        result.push({
          id: prefix + i,
          kind: 'offers',
          wide,
          offers: offers
            .slice(i, i + batch)
            .map((o) => ({ ...o, item: hydrateItem(model.catalog, o.item) })),
        });
    };
    if (!store && tab !== 'bundles') return result;
    if (tab === 'daily') addOffers('daily', store?.daily ?? [], true);
    if (tab === 'accessories') addOffers('accessory', store?.accessories ?? []);
    if (tab === 'night') addOffers('night', store?.nightMarket?.offers ?? []);
    if (tab === 'bundles') {
      for (const bundle of (store?.bundles ?? []).filter((b) =>
        b.name.toLowerCase().includes(bundleQuery.trim().toLowerCase()),
      )) {
        result.push({ id: 'bundle' + bundle.id, kind: 'bundle', bundle });
        addOffers(bundle.id, bundle.offers);
      }
      result.push({
        id: 'archive-heading',
        kind: 'heading',
        title: 'All bundles',
        detail: String(archive.length),
      });
      for (let i = 0; i < Math.min(bundleLimit, archive.length); i += 2)
        result.push({ id: 'archive' + i, kind: 'archive', entries: archive.slice(i, i + 2) });
    }
    return result;
  }, [tab, store, model.catalog, bundleLimit, archive, bundleQuery]);
  const grid = useCallback(
    (offers: StoreOffer[]) => (
      <OfferGrid offers={offers} wishlist={model.wishlist} onWish={onWish} onOpen={onItem} />
    ),
    [model.wishlist, onWish, onItem],
  );
  const render = useCallback(
    ({ item: row }: { item: StoreRow }) => {
      if (row.kind === 'offers')
        return row.wide ? (
          <DailyOffer
            offer={row.offers[0]!}
            wished={model.wishlist.includes(row.offers[0]!.item.canonicalId)}
            onWish={onWish}
            onItem={onItem}
          />
        ) : (
          grid(row.offers)
        );
      if (row.kind === 'heading') return <SectionHeader title={row.title} detail={row.detail} />;
      if (row.kind === 'archive')
        return (
          <View style={{ flexDirection: 'row', gap: 12 }}>
            {row.entries.map(([id, bundle]) => (
              <Pressable
                key={id}
                accessibilityRole="button"
                accessibilityLabel={`Open ${bundle.name} bundle`}
                onPress={() => onNavigate({ type: 'bundle', id })}
                style={[styles.archiveCard, { flex: 1, width: undefined }]}
              >
                <ArtworkImage
                  candidates={bundleArtwork(id, bundle)}
                  label={bundle.name}
                  style={styles.archiveImage}
                  contentFit="cover"
                  transition={0}
                />
                <Text style={[S.h3, { fontSize: 13, paddingHorizontal: 10 }]} numberOfLines={2}>
                  {bundle.name}
                </Text>
              </Pressable>
            ))}
            {row.entries.length === 1 && <View style={{ flex: 1 }} />}
          </View>
        );
      const info = bundleContents(model.catalog, row.bundle.id, store);
      const bundle = {
        ...row.bundle,
        name: info.name,
        image: info.image,
        imageFallbacks: info.imageFallbacks,
      };
      return (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Open ${bundle.name} bundle`}
          onPress={() => onNavigate({ type: 'bundle', id: bundle.id })}
          style={styles.bundle}
        >
          <View pointerEvents="none" style={fill}>
            <ArtworkImage
              candidates={bundleArtwork(bundle.catalogId ?? bundle.id, bundle)}
              label={bundle.name}
              containerStyle={{ width: '100%', height: 200 }}
              style={{ width: '100%', height: 200 }}
              contentFit="cover"
            />
          </View>
          <LinearGradient colors={[`${C.background}00`, `${C.background}F0`]} style={fill} />
          <View style={styles.bundleInfo}>
            <Text style={[S.eyebrow, { color: C.ink }]}>FEATURED BUNDLE</Text>
            <Text style={S.h2} numberOfLines={2}>
              {bundle.name}
            </Text>
            <View style={S.between}>
              <MoneyText prices={bundle.prices} large />
              <Timer
                small
                expiresAt={bundle.expiresAt}
                offset={store?.clockOffsetMs}
                color={C.muted}
              />
            </View>
          </View>
        </Pressable>
      );
    },
    [
      model.wishlist,
      model.catalog,
      onWish,
      onItem,
      onNavigate,
      grid,
      styles,
      C,
      S,
      store?.clockOffsetMs,
    ],
  );
  const expiry =
    tab === 'daily'
      ? store?.dailyExpiresAt
      : tab === 'accessories'
        ? store?.accessoriesExpireAt
        : tab === 'night'
          ? store?.nightMarket?.expiresAt
          : undefined;
  return (
    <Animated.FlatList
      {...scrollHeader}
      data={rows}
      renderItem={render}
      keyExtractor={storeKey}
      ItemSeparatorComponent={StoreGap}
      initialNumToRender={6}
      maxToRenderPerBatch={4}
      windowSize={5}
      updateCellsBatchingPeriod={32}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[S.content, { gap: 0, paddingBottom: 24 + navInset }]}
      refreshControl={
        <RefreshControl
          refreshing={pull.refreshing}
          onRefresh={pull.refresh}
          tintColor={C.accent}
        />
      }
      ListHeaderComponent={
        <View style={{ gap: 16, paddingBottom: 16 }}>
          <TabHeader title="Store" />
          <Wallet model={model} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open store history"
            onPress={() => onNavigate({ type: 'market-history' })}
            style={[S.row, { gap: 6, alignSelf: 'flex-end', paddingVertical: 4 }]}
          >
            <Feather name="clock" size={14} color={C.subtle} />
            <Text style={[S.small, { color: C.subtle, fontWeight: '600' }]}>Store history</Text>
            <Feather name="chevron-right" size={14} color={C.subtle} />
          </Pressable>
          <Tabs
            value={tab}
            onChange={setTab}
            wrap
            items={[
              { id: 'daily', label: 'Today' },
              ...(store?.nightMarket ? [{ id: 'night' as const, label: 'Night' }] : []),
              { id: 'bundles', label: 'Bundles' },
              { id: 'accessories', label: 'Accessories' },
            ]}
          />
          {tab === 'bundles' && (
            <View style={S.between}>
              <Text style={S.small}>Browse collections</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={bundleSearch ? 'Close bundle search' : 'Search bundles'}
                onPress={() => {
                  setBundleSearch((v) => !v);
                  setBundleQuery('');
                }}
                style={{ padding: 8 }}
              >
                <Feather name={bundleSearch ? 'x' : 'search'} size={22} color={C.ink} />
              </Pressable>
            </View>
          )}
          {tab === 'bundles' && bundleSearch && (
            <TextInput
              autoFocus
              value={bundleQuery}
              onChangeText={setBundleQuery}
              accessibilityLabel="Bundle search"
              placeholder="Search bundles"
              placeholderTextColor={C.subtle}
              style={S.input}
            />
          )}
          {tab !== 'bundles' && (
            <SectionHeader
              small
              title={tab === 'daily' ? 'Daily offers' : tab === 'night' ? 'Night Market' : 'Accessories'}
              action={expiry === undefined ? undefined : (
                <View style={[S.row, { gap: 6 }]}>
                  <Feather name="clock" color={C.subtle} size={14} />
                  <Timer small expiresAt={expiry} offset={store?.clockOffsetMs} />
                </View>
              )}
            />
          )}
          {model.snapshot?.refreshIssue && (
            <Text accessibilityRole="alert" style={[S.small, { color: C.gold }]}>
              {model.snapshot.refreshIssue.message}
            </Text>
          )}
          {!store && (
            <Resource section={model.snapshot?.store} title="Store" loading={model.busy}>
              {() => null}
            </Resource>
          )}
        </View>
      }
      ListEmptyComponent={
        store ? (
          <Empty
            title={
              tab === 'night'
                ? 'Night Market is closed'
                : 'No offers available'
            }
            icon={tab === 'night' ? 'moon' : 'shopping-bag'}
          />
        ) : null
      }
      ListFooterComponent={
        <View style={{ paddingVertical: 18, gap: 16 }}>
          {tab === 'bundles' && archive.length > bundleLimit && (
            <Button
              title="Show more bundles"
              secondary
              onPress={() => setBundleLimit((n) => n + 12)}
            />
          )}
        </View>
      }
    />
  );
}
function ItemTile({
  item,
  wished,
  onOpen,
  onWish,
  label,
}: {
  item: CatalogItem;
  wished?: boolean;
  onOpen(): void;
  onWish?(): void;
  label?: string;
}) {
  const { C, S, isDark } = useTheme();
  const navInset = useNavInset();
  const styles = useThemedStyles(makeStyles);

  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={`View ${item.name}`}
      style={({ pressed }) => [styles.tile, { opacity: pressed ? 0.85 : 1 }]}
    >
      <View style={S.between}>
        {label ? (
          <Text style={[S.small, { fontWeight: '700' }]} numberOfLines={1}>
            {label}
          </Text>
        ) : (
          <RarityIcon rarity={item.rarity} size={16} />
        )}
        {onWish && <WishButton wished={!!wished} name={item.name} onPress={onWish} size={18} />}
      </View>
      <ItemArt item={item} size={80} />
      <Text style={styles.tileName} numberOfLines={2}>
        {item.name}
      </Text>
      <View style={[styles.tileBar, { backgroundColor: rarityColor(item.rarity) }]} />
    </Pressable>
  );
}
export function CollectionScreen({ model, onNavigate }: Props) {
  return <CollectionHub model={model} onNavigate={onNavigate} />;
}
function BattlePassRewards({
  model,
  onItem,
}: {
  model: AppModel;
  onItem(item: CatalogItem): void;
}) {
  const { C, S, isDark } = useTheme();
  const navInset = useNavInset();
  const styles = useThemedStyles(makeStyles);
  const carousel = useRef<ScrollView>(null);
  const scrolled = useRef(false);

  if (model.snapshot?.progression.status !== 'ready') return null;
  const active = model.snapshot.progression.data.contracts.find((c) => c.currentBattlepass);
  const def = active ? model.catalog.contracts[active.id] : undefined;
  if (!active || !def?.levels?.length) return null;
  const rewards = def.levels
    .map((level, index) => ({
      index,
      xp: level.xp,
      amount: level.rewardAmount,
      item: level.rewardId ? catalogItem(model.catalog, level.rewardId) : undefined,
    }))
    .filter((v) => v.item);
  if (!rewards.length) return null;
  return (
    <View style={{ gap: 12 }}>
      <SectionHeader title="Rewards" detail={`${rewards.length} tiers`} />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 10 }}
        ref={carousel}
        onContentSizeChange={() => {
          if (!scrolled.current && active && active.level > 3) {
            scrolled.current = true;
            carousel.current?.scrollTo({
              x: Math.max(0, (active.level - 1) * 140 - 24),
              animated: false,
            });
          }
        }}
      >
        {rewards.map((reward) => (
          <Pressable
            key={`${active?.id}:${reward.index}`}
            accessibilityRole="button"
            accessibilityLabel={`Tier ${reward.index + 1}, ${reward.item?.name}, ${reward.index < active.level ? 'unlocked' : reward.index === active.level ? 'current' : 'locked'}`}
            style={[
              styles.rewardCard,
              reward.index === active.level && { borderColor: C.accent, borderWidth: 1.5 },
              reward.index > active.level && { opacity: 0.55 },
            ]}
            onPress={() => reward.item && onItem(reward.item)}
          >
            <View style={S.between}>
              <Text style={[S.small, { fontWeight: '700' }]}>TIER {reward.index + 1}</Text>
              {reward.index < active.level && <Feather name="check" size={14} color={C.accent} />}
            </View>
            {reward.item && <ItemArt item={reward.item} size={56} style={{ width: 56, alignSelf: 'center' }} />}
            <Text style={[S.h3, { fontSize: 13 }]} numberOfLines={2}>
              {reward.item?.name}
              {reward.amount && reward.amount > 1 ? ` ×${reward.amount}` : ''}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}
function Stat({ label, value }: { label: string; value: string | number | null }) {
  const { C, S, isDark } = useTheme();
  const navInset = useNavInset();
  return (
    <View style={{ flex: 1, gap: 4 }}>
      <Text style={S.small}>{label}</Text>
      <Text style={[S.h2, { fontVariant: ['tabular-nums'] }]}>{value ?? '-'}</Text>
    </View>
  );
}
function BattlePassSummary({ model }: { model: AppModel }) {
  const { C, S, isDark } = useTheme();
  const navInset = useNavInset();

  return (
    <Resource title="Battle Pass" section={model.snapshot?.progression}>
      {(progress) => {
        const pass = progress.contracts.find((c) => c.currentBattlepass);
        if (!pass)
          return (
            <View style={S.card}>
              <Text style={S.h3}>No active battle pass</Text>
              <Text style={S.body}>Refresh to check the active act.</Text>
            </View>
          );
        const total = model.catalog.contracts[pass.id]?.levels.length,
          plan = battlePassPlan(progress, model.catalog);
        return (
          <View style={[S.card, { gap: 14 }]}>
            <View style={[S.between, { alignItems: 'flex-start' }]}>
              <View style={{ flex: 1, gap: 5 }}>
                <Text style={S.h2}>{pass.name}</Text>
              </View>
              {plan?.daysRemaining !== undefined && (
                <Badge text={`${Math.ceil(plan.daysRemaining)}d left`} color={C.subtle} />
              )}
            </View>
            <View style={[S.row, { alignItems: 'baseline' }]}>
              <Text style={[S.title, { fontSize: 34 }]}>Tier {pass.level}</Text>
              {total && <Text style={S.body}>of {total}</Text>}
            </View>
            {total && <ProgressBar value={pass.level} max={total} />}
            <Text style={S.small}>
              {total && pass.level >= total
                ? 'All known tiers completed'
                : pass.nextLevelXp
                  ? `${pass.xp.toLocaleString()} / ${pass.nextLevelXp.toLocaleString()} XP to next tier`
                  : 'Progress synced from Riot'}
            </Text>
            {plan && (plan.remainingXp > 0 || plan.complete) ? (
              <View
                testID="battle-pass-planner"
                style={{ borderTopWidth: 1, borderTopColor: C.border, paddingTop: 12, gap: 5 }}
              >
                {plan.complete ? (
                  <Text style={S.h3}>Battle pass complete</Text>
                ) : (
                  <View style={S.row}>
                    <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
                      <Text style={[S.h3, { fontVariant: ['tabular-nums'] }]}>
                        {(plan.xpPerDayAfterMissions ?? plan.xpPerDay ?? 0).toLocaleString()}
                      </Text>
                      <Text style={[S.small, { fontSize: 11 }]}>XP/day</Text>
                    </View>
                    <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
                      <Text style={[S.h3, { fontVariant: ['tabular-nums'] }]}>
                        {plan.remainingXp.toLocaleString()}
                      </Text>
                      <Text style={[S.small, { fontSize: 11 }]}>XP left</Text>
                    </View>
                    <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
                      <Text style={[S.h3, { fontVariant: ['tabular-nums'] }]}>
                        {(plan.missionXp ?? 0).toLocaleString()}
                      </Text>
                      <Text style={[S.small, { fontSize: 11 }]}>Missions</Text>
                    </View>
                  </View>
                )}
              </View>
            ) : null}
          </View>
        );
      }}
    </Resource>
  );
}
function AgentContractCard({
  model,
  contract,
  onItem,
}: {
  model: AppModel;
  contract: Progression['contracts'][number];
  onItem(item: CatalogItem): void;
}) {
  const { C, S } = useTheme();
  const definition = model.catalog.contracts[contract.id],
    agent = definition?.relationId ? catalogItem(model.catalog, definition.relationId) : undefined,
    owned =
      agent &&
      model.snapshot?.collection.status === 'ready' &&
      model.snapshot.collection.data.some(
        (item) => item.id === agent.id || item.canonicalId === agent.canonicalId,
      ),
    total = definition?.levels.length ?? 0,
    remainingXp = definition
      ? Math.max(
          0,
          definition.levels
            .slice(Math.max(0, contract.level))
            .reduce((sum, level) => sum + Math.max(0, level.xp), 0) - Math.max(0, contract.xp),
        )
      : undefined,
    rewards = (definition?.levels ?? [])
      .map((level, index) => ({
        index,
        item: level.rewardId ? catalogItem(model.catalog, level.rewardId) : undefined,
      }))
      .filter((reward) => reward.item)
      .slice(0, 12);
  return (
    <View style={[S.card, { gap: 12 }]} key={contract.id}>
      <View style={S.between}>
        <Text style={[S.small, { fontSize: 10, letterSpacing: 0.8 }]}>AGENT CONTRACT</Text>
        {owned ? (
          <Badge text="UNLOCKED" color={C.subtle} />
        ) : (
          <Badge text="IN PROGRESS" color={C.accent} />
        )}
      </View>
      <View style={[S.row, { alignItems: 'center', gap: 12 }]}>
        {agent ? (
          <View
            style={{
              width: 72,
              height: 72,
              borderRadius: 18,
              backgroundColor: `${C.raised}99`,
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
            }}
          >
            <ItemArt item={agent} size={64} />
          </View>
        ) : null}
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Text style={S.h2} numberOfLines={1}>
            {agent?.name ?? contract.name}
          </Text>
          <Text style={S.small} numberOfLines={2}>
            {contract.name}
            {total
              ? ` · tier ${Math.min(contract.level, total)} of ${total}`
              : ` · tier ${contract.level}`}
          </Text>
          {remainingXp !== undefined ? (
            <Text style={S.small}>{remainingXp.toLocaleString()} XP to contract completion</Text>
          ) : null}
        </View>
      </View>
      {contract.nextLevelXp !== undefined && (
        <>
          <ProgressBar value={contract.xp} max={contract.nextLevelXp} />
          <Text style={S.small}>
            {contract.xp.toLocaleString()} / {contract.nextLevelXp.toLocaleString()} XP to next tier
          </Text>
        </>
      )}
      {contract.nextReward && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`View next reward ${contract.nextReward.name}`}
          style={[S.row, { gap: 10, alignItems: 'center' }]}
          onPress={() => onItem(contract.nextReward!)}
        >
          <ItemArt item={contract.nextReward} size={52} style={{ width: 76 }} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={S.small}>NEXT REWARD</Text>
            <Text style={S.h3} numberOfLines={1}>
              {contract.nextReward.name}
            </Text>
          </View>
          <Feather name="chevron-right" size={18} color={C.subtle} />
        </Pressable>
      )}
      {rewards.length ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8 }}
        >
          {rewards.map((reward) => (
            <Pressable
              key={`${contract.id}:agent-reward:${reward.index}`}
              accessibilityRole="button"
              accessibilityLabel={`View contract tier ${reward.index + 1} reward ${reward.item?.name}`}
              onPress={() => reward.item && onItem(reward.item)}
              style={{
                width: 66,
                alignItems: 'center',
                gap: 4,
                padding: 7,
                borderRadius: 12,
                backgroundColor: reward.index < contract.level ? `${C.accent}14` : `${C.raised}55`,
              }}
            >
              <Text style={[S.small, { fontSize: 9 }]}>T{reward.index + 1}</Text>
              {reward.item ? <ItemArt item={reward.item} size={38} /> : null}
              <Text numberOfLines={1} style={[S.small, { fontSize: 9, maxWidth: 52 }]}>
                {reward.item?.name}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}
function LevelCard({ model }: { model: AppModel }) {
  const { C, S, isDark } = useTheme();
  const navInset = useNavInset();

  return (
    <Resource title="Account level" section={model.snapshot?.xp}>
      {(xp) => (
        <View style={[S.between, { paddingHorizontal: 4 }]}>
          <Text style={S.body}>Account level {xp.level}</Text>
          <Text style={S.small}>{xp.xp.toLocaleString()} / 5,000 XP</Text>
        </View>
      )}
    </Resource>
  );
}
export function ProgressScreen({ model, onItem }: Props) {
  const { C, S, isDark } = useTheme();
  const navInset = useNavInset();
  const styles = useThemedStyles(makeStyles);

  return (
    <Page model={model}>
      <TabHeader title="Battle Pass" />
      <BattlePassSummary model={model} />
      <BattlePassRewards model={model} onItem={onItem} />
      <Resource title="Contracts" section={model.snapshot?.progression}>
        {(progress) => (
          <>
            <SectionHeader title="Missions" />
            <MissionsView progression={progress} catalog={model.catalog} />
            {progress.contracts.some((c) => !c.currentBattlepass) && (
              <SectionHeader title="Other contracts" />
            )}
            {progress.contracts.length ? (
              progress.contracts
                .filter((contract) => !contract.currentBattlepass)
                .map((contract) => (
                  <AgentContractCard
                    key={contract.id}
                    model={model}
                    contract={contract}
                    onItem={onItem}
                  />
                ))
            ) : (
              <Empty title="No active contracts" detail="Pull down to refresh." icon="flag" />
            )}
          </>
        )}
      </Resource>
    </Page>
  );
}
function ProfileBanner({ model, onNavigate }: { model: AppModel; onNavigate: Navigate }) {
  const loadout =
    model.snapshot?.loadout.status === 'ready' ? model.snapshot.loadout.data : undefined;
  const xp = model.snapshot?.xp.status === 'ready' ? model.snapshot.xp.data : undefined;
  if (!loadout && !model.observedIdentity && (!model.snapshot || model.busy))
    return <Skeleton kind="profile" label="Loading your profile" />;
  return (
    <View style={{ position: 'relative' }}>
      <PlayerCover
        player={{
          subject: model.active!.puuid,
          name: model.active!.gameName,
          tag: model.active!.tagLine,
          card: loadout?.card ?? model.observedIdentity?.player.card,
          title: loadout?.title ?? model.observedIdentity?.player.title,
          level: xp?.level,
        }}
        catalog={model.catalog}
        note={
          !loadout?.card && model.observedIdentity
            ? `Last ${model.observedIdentity.source === 'match' ? 'match' : 'equipped'} identity · ${date(model.observedIdentity.at)}`
            : undefined
        }
        xp={xp?.xp}
        onEdit={() => onNavigate({ type: 'identity' })}
      />
      <ShareProfileButton model={model} />
    </View>
  );
}

function RankTargetPlanner({
  model,
  rank,
  matches,
}: {
  model: AppModel;
  rank: Ranked;
  matches: MatchSummary[];
}) {
  const { C, S } = useTheme();
  const firstTarget = rank.tier !== null && rank.tier >= 3 && rank.tier < 27 ? rank.tier + 1 : null;
  const [targetTier, setTargetTier] = useState<number | null>(firstTarget),
    [thresholds, setThresholds] = useState<
      Record<number, { rankedRatingThreshold: number }> | undefined
    >();
  useEffect(() => {
    setTargetTier(firstTarget);
    setThresholds(undefined);
  }, [firstTarget, model.active?.puuid, rank.seasonId]);
  useEffect(() => {
    if (!targetTier || targetTier < 25 || thresholds) return;
    let alive = true;
    model
      .leaderboard({ ...(rank.seasonId ? { seasonId: rank.seasonId } : {}), startIndex: 0, size: 1 })
      .then((data) => {
        if (alive && data.tierDetails) setThresholds(data.tierDetails);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [model.leaderboard, rank.seasonId, targetTier, thresholds]);
  if (rank.tier === null || rank.tier < 3 || rank.tier >= 27 || !targetTier) return null;
  const currentTier = rank.tier;
  const options = Array.from({ length: 27 - currentTier }, (_, index) => currentTier + index + 1).filter(
    (tier) => tier <= 27 && model.catalog.tiers[String(tier)],
  );
  const plan = rankTargetPlan(rank, matches, model.catalog.tiers, targetTier, thresholds);
  if (!options.length || !plan) return null;
  return (
    <View testID="rank-target-planner" style={[S.card, { gap: 11 }]}>
      <View style={{ gap: 2 }}>
        <Text style={S.eyebrow}>RANK-UP CALCULATOR</Text>
        <Text style={S.small}>Pick the rank you are aiming for, through Immortal and Radiant.</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }}>
        {options.map((tier) => {
          const meta = model.catalog.tiers[String(tier)],
            selected = tier === targetTier;
          return (
            <Pressable
              key={tier}
              accessibilityRole="button"
              accessibilityLabel={`Target ${meta?.name ?? `tier ${tier}`}`}
              onPress={() => setTargetTier(tier)}
              style={({ pressed }) => ({
                width: 61,
                alignItems: 'center',
                gap: 4,
                paddingVertical: 8,
                paddingHorizontal: 5,
                borderRadius: 13,
                borderWidth: 1,
                borderColor: selected ? C.accent : C.border,
                backgroundColor: selected ? `${C.accent}18` : C.surface,
                opacity: pressed ? 0.75 : 1,
              })}
            >
              {meta?.image ? (
                <Image source={{ uri: meta.image }} contentFit="contain" style={{ width: 28, height: 28 }} />
              ) : (
                <Feather name="award" size={22} color={C.subtle} />
              )}
              <Text style={[S.small, { fontSize: 10, color: selected ? C.ink : C.subtle }]} numberOfLines={1}>
                {(meta?.name ?? `Tier ${tier}`).replace('Immortal', 'Imm.')}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={[S.row, { alignItems: 'stretch' }]}>
        <View style={{ flex: 1, backgroundColor: C.surface, borderRadius: 12, padding: 10, gap: 2 }}>
          <Text style={[S.h2, { color: C.accent, fontVariant: ['tabular-nums'] }]}>{plan.rrRemaining}</Text>
          <Text style={S.small}>RR to {plan.targetName}</Text>
        </View>
        <View style={{ flex: 1, backgroundColor: C.surface, borderRadius: 12, padding: 10, gap: 2 }}>
          <Text style={[S.h2, { fontVariant: ['tabular-nums'] }]}>
            {plan.estimatedMatches ? `≈${plan.estimatedMatches}` : '—'}
          </Text>
          <Text style={S.small}>games at current form</Text>
        </View>
        <View style={{ flex: 1, backgroundColor: C.surface, borderRadius: 12, padding: 10, gap: 2 }}>
          <Text style={[S.h2, { fontVariant: ['tabular-nums'] }]}>
            {plan.bestCaseMatches ?? '—'}
          </Text>
          <Text style={S.small}>best-case straight wins</Text>
        </View>
      </View>
      {plan.averageWinChange !== undefined && plan.averageLossChange !== undefined ? (
        <Text style={S.small}>
          Current form: +{plan.averageWinChange.toFixed(1)} / −{plan.averageLossChange.toFixed(1)} RR across {plan.sampleSize} recent ranked games.
        </Text>
      ) : (
        <Text style={S.small}>Play more ranked games to build a reliable projection.</Text>
      )}
      <View style={{ borderTopWidth: 1, borderTopColor: C.border, paddingTop: 8, gap: 6 }}>
        {plan.winRates.map((row) => (
          <View key={row.rate} style={S.between}>
            <Text style={S.small}>{row.rate}% win rate</Text>
            <Text style={[S.body, { color: row.estimatedMatches ? C.ink : C.subtle, fontVariant: ['tabular-nums'] }]}>
              {row.estimatedMatches ? `≈ ${row.estimatedMatches} games` : 'not on this pace'}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function RankOverview({ model, onOpen }: { model: AppModel; onOpen(): void }) {
  const { C, S } = useTheme();
  return (
    <Resource title="Rank" section={model.snapshot?.rank}>
      {(rank) => {
        const matches =
            model.snapshot?.matches.status === 'ready'
              ? model.snapshot.matches.data.filter((match) =>
                  matchVisibleOnPlatform(match, model.settings.gamePlatform),
                )
              : [],
          plan = rankUpPlan(rank, matches, model.catalog.tiers),
          peakRr = truePeakRr(rank, matches);
        return (
          <>
            <RankComparisonCard
            title="Rank"
            actionLabel="Career & acts"
            accessibilityLabel="Open career and act summary"
            onPress={onOpen}
            note={rank.note}
            left={{
              label: rank.seasonName ?? 'Current',
              name: rank.name,
              image: rank.image,
              detail: rank.rr !== null ? `${rank.rr} RR` : undefined,
              progress: rank.rr !== null ? { value: rank.rr, max: 100 } : undefined,
              fallbackIcon: 'award',
            }}
            right={{
              label: 'Peak',
              name: rank.peak?.name ?? 'Unranked',
              image: rank.peak?.image,
              detail: rank.peak
                ? [
                    rank.peak.seasonName ? `Peak · ${rank.peak.seasonName}` : 'Peak',
                    peakRr !== undefined ? `${peakRr} RR high` : undefined,
                  ]
                    .filter(Boolean)
                    .join(' · ')
                : undefined,
              fallbackIcon: 'trending-up',
            }}
            footer={
              plan ? (
                <View
                  testID="rank-up-plan"
                  style={{ borderTopWidth: 1, borderTopColor: C.border, paddingTop: 10, gap: 3 }}
                >
                  <Text style={S.body}>
                    {plan.rrRemaining} RR to {plan.nextName}
                    {plan.estimatedMatches
                      ? ` · about ${plan.estimatedMatches} ${plan.estimatedMatches === 1 ? 'game' : 'games'} at current pace`
                      : ''}
                  </Text>
                </View>
              ) : null
            }
            />
            <RankTargetPlanner model={model} rank={rank} matches={matches} />
          </>
        );
      }}
    </Resource>
  );
}
function OwnCareerPerformance({ model }: { model: AppModel }) {
  const previews = useMatchPreviews(model);
  const savedMatches =
    model.snapshot?.matches.status === 'ready' ? model.snapshot.matches.data : undefined;
  const matches = useMemo(
    () =>
      savedMatches
        ?.filter((row) => matchVisibleOnPlatform(row, model.settings.gamePlatform))
        .map((row) => hydrateMatchSummary(model.catalog, row)) ?? [],
    [savedMatches, model.catalog.maps, model.settings.gamePlatform],
  );
  const subject = model.active?.puuid ?? '';
  const performance = useMemo(
    () =>
      performanceSummary(
        matches.map((summary) => ({ summary, detail: previews.details[summary.id] })),
        subject,
      ),
    [matches, previews.details, subject],
  );
  const trend = useMemo(
    () =>
      performanceTrend(
        matches.map((summary) => ({ summary, detail: previews.details[summary.id] })),
        subject,
      ),
    [matches, previews.details, subject],
  );
  useEffect(() => {
    if (matches.length) previews.preload(matches.slice(0, 8).map((match) => match.id));
  }, [matches, previews.preload]);
  if (!matches.length) return null;
  return (
    <>
      <PerformanceCard performance={performance} />
      <TrendCard trend={trend} />
    </>
  );
}
export function CareerModal({
  model,
  onNavigate,
  rank,
  onClose,
  own = false,
}: {
  model?: AppModel;
  onNavigate?: Navigate;
  rank?: Ranked;
  onClose(): void;
  own?: boolean;
}) {
  const { C, S, isDark } = useTheme();
  const navInset = useNavInset();
  const styles = useThemedStyles(makeStyles);

  const platform = model?.settings.gamePlatform;
  const career = useMemo(() => {
    const entries = rank?.career ?? [];
    if (platform === 'playstation' || platform === 'xbox') {
      const consoleEntries = entries.filter((entry) => queuePlatform(entry.queue) === 'console');
      if (consoleEntries.length) return consoleEntries;
    }
    return entries.filter((entry) => queuePlatform(entry.queue) === 'pc');
  }, [rank?.career, platform]);
  const [queue, setQueue] = useState(preferredRankQueue(platform)),
    [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    if (!career.some((entry) => entry.queue === queue))
      setQueue(career[0]?.queue ?? preferredRankQueue(platform));
  }, [career, platform, queue]);
  const current = career.find((entry) => entry.queue === queue) ?? career[0];
  const ranked = queueKey(current?.queue) === 'competitive',
    [latest, ...previous] = current?.acts ?? [];
  return (
    <ModalPage>
      <ModalHeader title="Career summary" closeLabel="Close career summary" onClose={onClose} />
      <ScrollView contentContainerStyle={[S.content, { paddingBottom: 24 + navInset }]}>
        {!current || !latest ? (
          <Empty
            title="No career stats yet"
            detail="Play a few matches and refresh."
            icon="bar-chart-2"
          />
        ) : (
          <>
            {career.length > 1 && (
              <Tabs
                wrap
                value={current.queue}
                onChange={setQueue}
                items={career.map((entry) => ({ id: entry.queue, label: queueName(entry.queue) }))}
              />
            )}
            <View style={S.card}>
              <View style={S.between}>
                <Text style={S.h3}>{latest.name}</Text>
                {latest.current && <Badge text="CURRENT" color={C.accent} />}
              </View>
              <View style={S.divider} />
              <View style={styles.rankRow}>
                {ranked && (
                  <>
                    <View style={styles.rankCol}>
                      {latest.image ? (
                        <Image
                          source={{ uri: latest.image }}
                          style={styles.rankIconLarge}
                          resizeMode="contain"
                        />
                      ) : (
                        <View style={styles.rankIconEmpty}>
                          <Feather name="award" size={34} color={C.subtle} />
                        </View>
                      )}
                      <Text style={S.h3}>{latest.tierName}</Text>
                      {latest.rr !== null ? (
                        <Text style={[S.small, { fontVariant: ['tabular-nums'] }]}>
                          {latest.rr} RR
                        </Text>
                      ) : null}
                    </View>
                    <View style={styles.rankDivider} />
                  </>
                )}
                <View style={[styles.rankCol, { gap: 12 }]}>
                  <View style={{ alignItems: 'center' }}>
                    <Text
                      style={[
                        styles.bigStat,
                        { color: C.ink },
                      ]}
                    >
                      {winRate(latest.wins, latest.games)}
                    </Text>
                    <Text style={S.small}>Win rate</Text>
                  </View>
                  <View style={{ alignItems: 'center' }}>
                    <Text style={[styles.bigStat, { color: C.ink }]}>
                      {latest.wins} / {latest.games}
                    </Text>
                    <Text style={S.small}>Wins / games</Text>
                  </View>
                </View>
              </View>
            </View>
            {model && own ? <OwnCareerPerformance model={model} /> : null}
            {model && ranked && own ? (
              <LeaderboardCard
                model={model}
                seasonId={latest.seasonId}
                seasonName={latest.name}
                onNavigate={onNavigate}
              />
            ) : null}
            <View style={S.card}>
              <View style={S.between}>
                <Text style={S.h3}>All-time</Text>
                <Text style={S.small}>
                  {current.acts.length} {current.acts.length === 1 ? 'act' : 'acts'}
                </Text>
              </View>
              <View style={S.row}>
                <MiniStat
                  label="Win rate"
                  value={winRate(current.wins, current.games)}
                  color={C.ink}
                />
                <MiniStat
                  label="Wins / games"
                  value={`${current.wins} / ${current.games}`}
                  color={C.ink}
                />
              </View>
            </View>
            {previous.length > 0 && (
              <SectionHeader title="Previous acts" detail={`${previous.length}`} />
            )}
            {previous.map((act) => {
              const expanded = open === act.seasonId;
              return (
                <Pressable
                  key={act.seasonId}
                  onPress={() => setOpen(expanded ? null : act.seasonId)}
                  style={S.card}
                >
                  <View style={S.row}>
                    {ranked ? (
                      act.image ? (
                        <Image
                          source={{ uri: act.image }}
                          style={{ width: 40, height: 40 }}
                          resizeMode="contain"
                        />
                      ) : (
                        <View style={[styles.rankIconEmpty, { width: 40, height: 40 }]}>
                          <Feather name="help-circle" size={20} color={C.subtle} />
                        </View>
                      )
                    ) : null}
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={S.h3}>{act.name}</Text>
                      <Text style={S.small}>
                        {ranked ? `${act.tierName} · ` : ''}
                        {act.games} {act.games === 1 ? 'game' : 'games'}
                      </Text>
                    </View>
                    <Feather
                      name={expanded ? 'chevron-up' : 'chevron-down'}
                      size={18}
                      color={C.subtle}
                    />
                  </View>
                  {expanded && (
                    <View style={[S.row, { flexWrap: 'wrap' }]}>
                      <MiniStat label="Win rate" value={winRate(act.wins, act.games)} />
                      <MiniStat label="Wins" value={act.wins} />
                      <MiniStat label="Games" value={act.games} />
                      {ranked && <MiniStat label="RR" value={act.rr} />}
                    </View>
                  )}
                </Pressable>
              );
            })}
          </>
        )}
      </ScrollView>
    </ModalPage>
  );
}
export function MatchCard({
  match,
  detail,
  issue,
  replayState,
  rank,
  onDownload,
  onPress,
}: {
  match: MatchSummary;
  detail?: MatchDetail;
  issue?: PreviewIssue;
  replayState?: 'loading' | 'saved' | 'error';
  rank?: Pick<Ranked, 'name' | 'image'>;
  onDownload?(): void;
  onPress(): void;
}) {
  const { C, S, isDark } = useTheme();
  const navInset = useNavInset();
  const styles = useThemedStyles(makeStyles);

  detail = detail ?? (match.preview as MatchDetail | undefined);
  if (!detail)
    return issue ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open unavailable match report"
        onPress={onPress}
        style={[
          styles.matchCard,
          { minHeight: MATCH_ROW_MIN_HEIGHT, padding: 16, justifyContent: 'center', gap: 6 },
        ]}
      >
        <Text style={S.h3}>Match preview unavailable</Text>
        <Text style={S.small}>
          {issue.code === 'RATE_LIMIT' ? 'Riot asked us to wait.' : 'Tap to open the report.'} Retry
          after{' '}
          {new Date(issue.retryAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </Text>
      </Pressable>
    ) : (
      <Skeleton kind="match" label="Loading match" testID={`match-skeleton-${match.id}`} />
    );
  const tone = resultTone(detail.result, C),
    map = detail.map,
    gauntlet = isGauntlet({
      queue: match.queue,
      mapId: detail.mapId ?? match.mapId,
      map: detail.map,
    }),
    score = gauntlet
      ? detail.placement
        ? `#${detail.placement}`
        : detail.result === 'WIN'
          ? 'Winning duo'
          : detail.result === 'LOSS'
            ? 'Duo eliminated'
            : '2v2 survival'
      : detail.score;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${map} match`}
      onPress={onPress}
      style={({ pressed }) => [styles.matchRow, { opacity: pressed ? 0.75 : 1 }]}
    >
      {detail?.agentImage ? (
        <Image
          source={{ uri: detail.agentImage }}
          contentFit="cover"
          style={styles.matchRowAgent}
          transition={0}
        />
      ) : (
        <View style={[styles.matchRowAgent, { backgroundColor: C.raised }]} />
      )}
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={[S.h3, { fontSize: 16 }]} numberOfLines={1}>
          {map}
        </Text>
        <View style={{ flexDirection: 'row', minWidth: 0 }}>
          <Text style={[S.small, { flexShrink: 1 }]} numberOfLines={1}>
            {queueName(match.queue)} · {ago(match.startedAt)}
          </Text>
          {rank?.name && queueKey(match.rawQueue ?? match.queue) !== 'competitive' ? (
            <Text style={[S.small, { flexShrink: 0 }]} numberOfLines={1}>
              {` · ${rank.name}`}
            </Text>
          ) : null}
        </View>
        {detail ? (
          <Text style={[S.small, { color: C.muted, fontSize: 11 }]} numberOfLines={1}>
            K/D/A {detail.kills ?? '-'}/{detail.deaths ?? '-'}/{detail.assists ?? '-'}
          </Text>
        ) : null}
      </View>
      <View style={{ alignItems: 'flex-end', gap: 2 }}>
        <View style={[S.row, { gap: 6 }]}>
          <Text style={[styles.resultText, { color: tone }]}>
            {resultLabel(detail.result).toUpperCase()}
          </Text>
          <Text style={styles.matchScore}>{score}</Text>
        </View>
        {match.rrChange !== undefined && (
          <Text style={[styles.rr, { color: match.rrChange >= 0 ? C.mint : C.danger }]}>
            {match.rrChange > 0 ? '+' : ''}
            {match.rrChange} RR
          </Text>
        )}
      </View>
      {onDownload && replayState !== 'saved' ? (
        <Pressable
          testID={`download-replay-${match.id}`}
          accessibilityRole="button"
          accessibilityLabel={
            replayState === 'loading'
              ? `Downloading ${map} replay`
              : replayState === 'error'
                ? `Retry downloading ${map} replay`
                : `Download ${map} replay`
          }
          disabled={replayState === 'loading'}
          onPress={(event) => {
            event.stopPropagation();
            onDownload?.();
          }}
          hitSlop={8}
          style={({ pressed }) => ({
            width: 32,
            height: 44,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed ? 0.6 : 1,
          })}
        >
          {replayState === 'loading' ? (
            <ActivityIndicator size={12} color={C.muted} />
          ) : (
            <Feather
              name={replayState === 'error' ? 'alert-circle' : 'download'}
              size={15}
              color={replayState === 'error' ? C.danger : C.subtle}
            />
          )}
        </Pressable>
      ) : null}
    </Pressable>
  );
}
const ROUND_ICONS: Record<
  RoundOutcome,
  React.ComponentProps<typeof MaterialCommunityIcons>['name']
> = {
  elimination: 'skull-outline',
  detonate: 'bomb',
  defuse: 'bomb-off',
  time: 'timer-sand',
  surrender: 'flag-outline',
  other: 'circle-small',
};
function MatchMedal({
  label,
  icon,
  featured = false,
}: {
  label: string;
  icon: React.ComponentProps<typeof Feather>['name'];
  featured?: boolean;
}) {
  const { C, isDark } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const ink = featured ? (isDark ? '#201500' : '#FFFFFF') : C.subtle;
  return (
    <View style={[styles.matchMedal, featured && { backgroundColor: C.gold }]}>
      <Feather name={icon} color={ink} size={11} />
      <Text style={[styles.matchMedalText, { color: ink }]}>{label}</Text>
    </View>
  );
}

function PlayerRow({
  player,
  ally,
  onOpen,
  model,
  grouped = false,
  accolades,
  partyColor,
}: {
  player: MatchPlayer;
  ally: boolean;
  onOpen(): void;
  model: AppModel;
  grouped?: boolean;
  accolades?: MatchAccolades;
  partyColor?: string;
}) {
  const { C, S } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const [expanded, setExpanded] = useState(false);
  const [rank, setRank] = useState<Ranked | null>();
  const ownId = model.active?.puuid;
  const you = player.subject === ownId;
  const ownRank = you && model.snapshot?.rank.status === 'ready' ? model.snapshot.rank.data : undefined;
  const currentRank = ownRank ?? rank;
  const rankLoading = !player.hidden && currentRank === undefined;
  const loadRank = model.playerRank;
  useEffect(() => {
    if (!expanded || player.hidden || ownRank || rank !== undefined) return;
    let active = true;
    void loadRank(player)
      .then((value) => { if (active) setRank(value); })
      .catch(() => { if (active) setRank(null); });
    return () => { active = false; };
  }, [expanded, loadRank, ownRank, player, rank]);

  const label = playerLabel(player, ownId);
  const hasMedals = accolades && (accolades.mvp || accolades.topFrag || accolades.aces > 0 || accolades.firstBloods > 0 || accolades.clutches > 0);
  const rankTile = (caption: string, name?: string, image?: string, detail?: string) => (
    <View style={styles.playerRankTile}>
      <Text style={[S.small, { fontSize: 11 }]}>{caption}</Text>
      <View style={[S.row, { gap: 6 }]}>
        {image && <Image source={{ uri: image }} style={styles.playerRankIcon} contentFit="contain" />}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.playerName}>{name ?? (rankLoading ? 'Loading…' : 'Unavailable')}</Text>
          {detail && <Text style={[S.small, { fontSize: 11 }]}>{detail}</Text>}
        </View>
      </View>
    </View>
  );
  const statCol = (value: string, caption: string, wide = false) => (
    <View style={[styles.playerStat, wide && { minWidth: 47 }]}>
      <Text style={styles.playerStatValue}>{value}</Text>
      <Text style={styles.playerStatLabel}>{caption}</Text>
    </View>
  );
  return (
    <View style={[grouped ? styles.playerRowGrouped : styles.playerCard, you && { backgroundColor: `${C.accent}14` }]}>
      <Pressable
        onPress={() => setExpanded((value) => !value)}
        accessibilityRole="button"
        accessibilityLabel={`${expanded ? 'Hide' : 'Show'} ${label} match stats`}
        accessibilityState={{ expanded }}
        style={({ pressed }) => [styles.playerSummary, pressed && { opacity: 0.8 }]}
      >
        <View style={[styles.playerStripe, { backgroundColor: ally ? C.accent : C.border }]} />
        <AgentFrame image={player.agentImage} size={30} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, minWidth: 0 }}>
            {partyColor ? (
              <View
                testID={`party-color-${player.subject}`}
                accessibilityLabel="Premade teammate color"
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: 4,
                  backgroundColor: partyColor,
                  flexShrink: 0,
                }}
              />
            ) : null}
            <Text style={[styles.playerName, { flexShrink: 1 }]} numberOfLines={1}>{label}</Text>
          </View>
          <Text style={styles.playerMeta} numberOfLines={1}>
            {[player.agent, player.tierName].filter(Boolean).join(' · ')}
          </Text>
          {accolades?.mvp && <MatchMedal label="MVP" icon="award" featured />}
        </View>
        {statCol((player.performanceScore ?? player.acs) === null ? '–' : String(player.performanceScore ?? player.acs), player.performanceScore != null ? 'PERF' : 'SCORE')}
        {statCol(`${player.kills ?? '–'}/${player.deaths ?? '–'}/${player.assists ?? '–'}`, 'K/D/A', true)}
        {statCol(player.headshotPct === null ? '–' : `${Math.round(player.headshotPct)}%`, 'HS')}
        <Feather name={expanded ? 'chevron-up' : 'chevron-down'} size={14} color={C.muted} />
      </Pressable>
      {expanded && (
        <View style={styles.playerDetails}>
          <View style={[S.row, { alignItems: 'flex-start' }]}>
            {rankTile(
              currentRank ? 'Current rank' : 'Rank at match',
              currentRank?.name ?? player.tierName,
              currentRank ? currentRank.smallArt ?? currentRank.image : player.tierImage,
              currentRank?.rr != null ? `${currentRank.rr} RR` : undefined,
            )}
            {rankTile(
              'Peak rank',
              currentRank?.peak?.name,
              currentRank?.peak?.smallArt ?? currentRank?.peak?.image,
              currentRank?.peak?.seasonName,
            )}
          </View>
          {hasMedals ? (
            <View style={styles.playerDetailSection}>
              <Text style={S.eyebrow}>MEDALS IN THIS MATCH</Text>
              <View style={styles.playerMedals}>
                {accolades.mvp && <MatchMedal label="MVP" icon="award" featured />}
                {accolades.topFrag && <MatchMedal label={`Top Frag · ${player.kills}`} icon="bar-chart-2" />}
                {accolades.aces > 0 && <MatchMedal label={`Ace · ${accolades.aces}`} icon="star" />}
                {accolades.firstBloods > 0 && <MatchMedal label={`First Blood · ${accolades.firstBloods}`} icon="droplet" />}
                {accolades.clutches > 0 && <MatchMedal label={`Clutch · ${accolades.clutches}`} icon="shield" />}
              </View>
            </View>
          ) : null}
          {player.performanceScore != null && (
            <View style={styles.playerDetailSection}>
              <Text style={styles.playerMeta}>
                Performance {player.performanceScore}
                {player.performanceCombat != null ? ` · Combat ${player.performanceCombat}` : ''}
                {player.performanceSupport != null ? ` · Support ${player.performanceSupport}` : ''}
              </Text>
            </View>
          )}
          {player.damagePerRound != null && (
            <View style={styles.playerDetailSection}>
              <Text style={styles.playerMeta}>Damage per round · {player.damagePerRound.toFixed(1)}</Text>
            </View>
          )}
          {!player.hidden && (
            <Pressable
              onPress={onOpen}
              accessibilityRole="button"
              accessibilityLabel={`View ${label} profile`}
              style={({ pressed }) => [styles.playerProfileButton, pressed && { opacity: 0.7 }]}
            >
              <Text style={styles.playerProfileLabel}>Open Profile</Text>
              <Feather name="chevron-right" size={14} color={C.accent} />
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}
export function MatchReport({
  id,
  model,
  onClose,
  onNavigate,
  subject,
}: {
  id: string;
  model: AppModel;
  onClose(): void;
  onNavigate: Navigate;
  subject?: string;
}) {
  const { C, S, isDark } = useTheme();
  const styles = useThemedStyles(makeStyles);

  const [detail, setDetail] = useState<MatchDetail | null>(null),
    [error, setError] = useState<string | null>(null),
    [tab, setTab] = useState<'teams' | 'scoreboard' | 'rounds' | 'progress' | 'duels'>('teams');
  useEffect(() => {
    let alive = true;
    setDetail(null);
    setError(null);
    setTab('teams');
    if (id)
      model
        .matchDetail(id, subject)
        .then((data) => {
          if (alive) setDetail(data);
        })
        .catch((reason) => {
          if (alive) setError(safeError(reason).message);
        });
    return () => {
      alive = false;
    };
  }, [id, subject, model.matchDetail]);
  const own = detail?.teams.find((t) => t.id === detail.teamId),
    other = detail?.teams.find((t) => t.id !== detail.teamId),
    gauntletMode = !!detail && isGauntlet(detail),
    teamGame = !gauntletMode && detail?.teams.length === 2,
    ownReport = !subject || subject === model.active?.puuid;
  const tone = resultTone(detail?.result, C);
  const accolades = useMemo(() => (detail ? matchAccolades(detail) : undefined), [detail]);
  const partyColors = useMemo(
    () => (detail ? premadePartyColors(detail.players) : new Map<string, string>()),
    [detail],
  );
  return (
    <ModalPage>
      <ModalHeader
        eyebrow={detail ? queueName(detail.queue).toUpperCase() : undefined}
        title="Match Details"
        closeLabel="Close match report"
        onClose={onClose}
      />
      <ScrollView contentContainerStyle={[S.content, styles.reportContent]}>
        {error ? (
          <Empty title="Report unavailable" detail={error} icon="alert-circle" />
        ) : !detail ? (
          <Skeleton kind="report" label="Loading match report" />
        ) : (
          <>
            <View style={[styles.reportHero, { minHeight: 132, padding: 16, gap: 5 }]}>
              {detail.mapImage ? (
                <Image source={{ uri: detail.mapImage }} style={fill} resizeMode="cover" />
              ) : (
                <LinearGradient colors={[`${tone}40`, C.surface]} style={fill} />
              )}
              <LinearGradient colors={[`${C.background}80`, `${C.background}F2`]} style={fill} />
              <ShareMatchButton detail={detail} />
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'flex-end',
                  justifyContent: 'space-between',
                  gap: 12,
                  marginTop: 'auto',
                }}
              >
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text style={[S.title, { fontSize: 24 }]} numberOfLines={1}>
                    {detail.map}
                  </Text>
                  <Text style={S.small} numberOfLines={1}>
                    {queueName(detail.queue)}
                  </Text>
                  {duration(detail.durationMs) ? (
                    <Text style={S.small} numberOfLines={1}>
                      {duration(detail.durationMs)}
                    </Text>
                  ) : null}
                </View>
                <View style={{ alignItems: 'flex-end', gap: 2 }}>
                  {gauntletMode ? (
                    <Text style={[styles.heroScore, { fontSize: 22 }]}>
                      {gauntletOwnResult(detail)}
                    </Text>
                  ) : teamGame && own && other && own.roundsWon !== null && other.roundsWon !== null ? (
                    <Text style={styles.heroScore}>
                      <Text style={{ color: C.mint }}>{own.roundsWon}</Text>
                      <Text style={{ color: C.subtle }}> - </Text>
                      <Text style={{ color: C.danger }}>{other.roundsWon}</Text>
                      <Text style={{ color: tone, fontSize: 15, fontWeight: '700' }}>
                        {'  '}
                        {resultLabel(detail.result)}
                      </Text>
                    </Text>
                  ) : (
                    <Text style={styles.heroScore}>{detail.score}</Text>
                  )}
                  <Text style={S.small} numberOfLines={1}>
                    {date(detail.startedAt)}
                  </Text>
                </View>
              </View>
            </View>
            <View style={[S.card, { padding: 12 }]}>
              <View style={S.row}>
                <MiniStat
                  label="K/D/A"
                  value={`${detail.kills ?? '-'}/${detail.deaths ?? '-'}/${detail.assists ?? '-'}`}
                />
                <MiniStat
                  label={detail.performanceScore != null ? 'PERF' : 'SCORE'}
                  value={detail.performanceScore ?? detail.acs}
                />
                <MiniStat
                  label="HS%"
                  value={detail.headshotPct === null ? null : `${detail.headshotPct}%`}
                />
                <MiniStat
                  label="K/D"
                  value={
                    detail.kills !== null && detail.deaths
                      ? (detail.kills / detail.deaths).toFixed(2)
                      : null
                  }
                />
                <MiniStat
                  label="ADR"
                  value={detail.players.find((player) => player.self)?.damagePerRound ?? null}
                />
              </View>
            </View>
            <Tabs
              wrap
              value={tab}
              onChange={setTab}
              items={[
                ...(teamGame ? [{ id: 'teams' as const, label: 'Teams' }] : []),
                { id: 'scoreboard', label: 'Board' },
                ...(teamGame && detail.rounds.length
                  ? [{ id: 'rounds' as const, label: 'Rounds' }]
                  : []),
                ...(ownReport ? [{ id: 'progress' as const, label: 'XP' }] : []),
                { id: 'duels', label: 'Duels' },
              ]}
            />
            {tab === 'teams' &&
              (gauntletMode ? (
                <GauntletReportTeams
                  detail={detail}
                  ownId={model.active?.puuid}
                  renderPlayer={(player, friendly) => (
                    <PlayerRow
                      player={player}
                      model={model}
                      ally={friendly}
                      accolades={accolades?.get(player.subject)}
                      partyColor={player.partyId ? partyColors.get(player.partyId) : undefined}
                      onOpen={() => onNavigate({ type: 'player', player })}
                    />
                  )}
                />
              ) : teamGame ? (
                [own, other].map(
                  (team) =>
                    team && (
                      <View key={team.id} style={{ gap: 10 }}>
                        <SectionHeader
                          title={
                            team === own
                              ? subject && subject !== model.active?.puuid
                                ? 'Player’s team'
                                : 'Your team'
                              : 'Opposing team'
                          }
                          detail={team.roundsWon !== null ? `${team.roundsWon} rounds` : undefined}
                        />
                        <View
                          style={{
                            backgroundColor: C.surface,
                            borderRadius: 12,
                            overflow: 'hidden',
                          }}
                        >
                          {detail.players
                            .filter((p) => p.teamId === team.id)
                            .map((player, index) => (
                              <View key={player.subject}>
                                {index > 0 && (
                                  <View
                                    style={{
                                      height: StyleSheet.hairlineWidth,
                                      backgroundColor: C.border,
                                      marginLeft: 14,
                                    }}
                                  />
                                )}
                                <PlayerRow
                                  grouped
                                  player={player}
                                  model={model}
                                  ally={team === own}
                                  accolades={accolades?.get(player.subject)}
                                  partyColor={player.partyId ? partyColors.get(player.partyId) : undefined}
                                  onOpen={() => onNavigate({ type: 'player', player })}
                                />
                              </View>
                            ))}
                        </View>
                      </View>
                    ),
                )
              ) : (
                detail.players.map((player) => (
                  <PlayerRow
                    key={player.subject}
                    player={player}
                    model={model}
                    ally={player.self}
                    accolades={accolades?.get(player.subject)}
                    partyColor={player.partyId ? partyColors.get(player.partyId) : undefined}
                    onOpen={() => onNavigate({ type: 'player', player })}
                  />
                ))
              ))}
            {tab === 'scoreboard' && (
              <View
                style={{
                  backgroundColor: C.surface,
                  borderRadius: 12,
                  overflow: 'hidden',
                }}
              >
                {[...detail.players]
                  .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
                  .map((player, index) => (
                    <View key={player.subject}>
                      {index > 0 && (
                        <View
                          style={{
                            height: StyleSheet.hairlineWidth,
                            backgroundColor: C.border,
                            marginLeft: 14,
                          }}
                        />
                      )}
                      <PlayerRow
                        grouped
                        player={player}
                        model={model}
                        ally={player.teamId === own?.id || (!own && player.self)}
                        accolades={accolades?.get(player.subject)}
                        partyColor={player.partyId ? partyColors.get(player.partyId) : undefined}
                        onOpen={() => onNavigate({ type: 'player', player })}
                      />
                    </View>
                  ))}
              </View>
            )}
            {tab === 'progress' &&
              (() => {
                const roundEstimate =
                    own && other && own.roundsWon !== null && other.roundsWon !== null,
                  played = roundEstimate ? (own?.roundsWon ?? 0) + (other?.roundsWon ?? 0) : 0,
                  won = own?.roundsWon ?? 0,
                  playedXp = played * 100,
                  wonXp = won * 200,
                  estimatedXp = roundEstimate ? playedXp + wonXp : undefined,
                  exact = model.snapshot?.xp.status === 'ready'
                    ? model.snapshot.xp.data.history?.find((entry) => entry.id === detail.id.toLowerCase())
                    : undefined,
                  totalXp = exact?.xpDelta ?? estimatedXp,
                  progression =
                    model.snapshot?.progression.status === 'ready'
                      ? model.snapshot.progression.data
                      : undefined,
                  pass = progression?.contracts.find((contract) => contract.currentBattlepass),
                  passProgress = battlePassMatchProgress(
                    pass,
                    pass ? model.catalog.contracts[pass.id] : undefined,
                    model.snapshot?.xp.status === 'ready' ? model.snapshot.xp.data.history : undefined,
                    detail.id,
                  ),
                  checkpointCharges = checkpointChargesForMatch(detail.queue, won),
                  missionXp = missionXpFromSources(exact?.sources);
                const line = (label: string, value: string) => (
                  <View style={S.between} key={label}>
                    <Text style={S.small}>{label}</Text>
                    <Text style={[S.body, { color: C.ink, fontVariant: ['tabular-nums'] }]}>
                      {value}
                    </Text>
                  </View>
                );
                const sourceName = (id: string) =>
                  id
                    .split('-')
                    .filter(Boolean)
                    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
                    .join(' ');
                return (
                  <View style={S.card}>
                    <View style={S.between}>
                      <View>
                        <Text style={[S.title, { fontSize: 24, fontVariant: ['tabular-nums'] }]}>
                          {totalXp === undefined ? '—' : `${totalXp.toLocaleString()} XP`}
                        </Text>
                        <Text style={S.small}>
                          {exact ? 'XP reported by Riot' : roundEstimate ? 'Estimated round XP' : 'XP estimate unavailable in this mode'}
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={[S.title, { fontSize: 24, fontVariant: ['tabular-nums'] }]}>
                          {checkpointCharges === undefined ? '—' : `+${checkpointCharges.toLocaleString()}`}
                        </Text>
                        <Text style={S.small}>Checkpoint charges</Text>
                      </View>
                    </View>
                    <View style={S.divider} />
                    {exact?.sources.length
                      ? exact.sources
                          .filter((source) => !source.id.toLowerCase().includes('mission'))
                          .map((source) =>
                            line(sourceName(source.id), `+${source.amount.toLocaleString()} XP`),
                          )
                      : roundEstimate
                        ? [
                            line('Rounds played', `+${playedXp.toLocaleString()} XP`),
                            line('Rounds won', `+${wonXp.toLocaleString()} XP`),
                          ]
                        : null}
                    {exact && exact.levelUps > 0
                      ? line(
                          'Account level',
                          `${exact.startLevel ?? '?'} → ${exact.endLevel ?? '?'} · +${exact.levelUps}`,
                        )
                      : null}
                    {missionXp > 0 ? line('Mission XP', `+${missionXp.toLocaleString()} XP`) : null}
                    {passProgress
                      ? line(
                          'Battle Pass',
                          passProgress.completionUncertain
                            ? 'Completed · exact crossing unavailable'
                            : passProgress.completeBeforeMatch
                              ? 'Already complete'
                              : `Level ${passProgress.startLevel} → ${passProgress.endLevel}${passProgress.levelUps ? ` · +${passProgress.levelUps}` : ' · no level-up'}`,
                        )
                      : null}
                    {passProgress && !passProgress.completionUncertain && !passProgress.completeBeforeMatch
                      ? line('Battle Pass XP applied', `+${passProgress.xpApplied.toLocaleString()} XP`)
                      : null}
                    {checkpointCharges !== undefined
                      ? line(
                          'Daily checkpoint progress',
                          checkpointCharges
                            ? `up to +${checkpointCharges} ${checkpointCharges === 1 ? 'charge' : 'charges'}`
                            : 'No charges in this mode',
                        )
                      : null}
                    <Text style={[S.small, { fontSize: 11, marginTop: 8 }]}>
                      Battle Pass level-ups are reconstructed from exact match XP and the current contract total. Riot does not expose exact Kingdom Credit amounts or which mission objectives moved; checkpoint charges are mode-based and can be limited by the daily ticket.
                    </Text>
                  </View>
                );
              })()}
            {tab === 'rounds' && <RoundOverview detail={detail} onNavigate={onNavigate} />}
            {tab === 'duels' && (
              <DuelMatrix detail={detail} ownId={model.active?.puuid} onNavigate={onNavigate} />
            )}
          </>
        )}
      </ScrollView>
    </ModalPage>
  );
}
export const HistoryRow = memo(function HistoryRow({
  match,
  detail,
  issue,
  replayState,
  rank,
  onDownload,
  onOpen,
  catalog,
}: {
  catalog?: import('../core/types').Catalog;
  match: MatchSummary;
  rank?: Pick<Ranked, 'name' | 'image'>;
  detail?: MatchDetail;
  issue?: PreviewIssue;
  replayState?: 'loading' | 'saved' | 'error';
  onDownload?(): void;
  onOpen(id: string): void;
}) {
  return (
    <MatchCard
      match={catalog ? hydrateMatchSummary(catalog, match) : match}
      detail={detail && catalog ? hydrateMatchDetail(catalog, detail) : detail}
      issue={issue}
      replayState={detail || match.previewComplete ? 'saved' : replayState}
      rank={rank}
      onDownload={onDownload}
      onPress={() => onOpen(match.id)}
    />
  );
});
type ProfileRow = MatchSummary;
const profileRowKey = (row: ProfileRow) => row.id;
const HistoryGap = () => <View style={{ height: 12 }} />;
export function MatchesScreen({ model, onNavigate }: Props) {
  const polling = useLivePolling(model);
  const { C, S } = useTheme(),
    navInset = useNavInset();
  const styles = useThemedStyles(makeStyles);
  const scrollHeader = useScrollHeader();
  const [filter, setFilter] = useState<MatchFilter>(EMPTY_FILTER),
    [loadingOlder, setLoadingOlder] = useState(false);
  const previews = useMatchPreviews(model),
    details = previews.details,
    replayDownloads = useReplayDownloads(model);
  const savedMatches =
    model.snapshot?.matches.status === 'ready' ? model.snapshot.matches.data : undefined;
  const matches = useMemo(
    () =>
      savedMatches
        ?.filter((row) => matchVisibleOnPlatform(row, model.settings.gamePlatform))
        .map((row) => hydrateMatchSummary(model.catalog, row)),
    [savedMatches, model.catalog.maps, model.settings.gamePlatform],
  );
  const options = useMemo(() => matchFilterOptions(matches ?? [], details), [matches, details]);
  const active = useMemo(() => reconcileFilter(filter, options), [filter, options]);
  const shown = useMemo(
    () => applyMatchFilter(matches ?? [], active, details),
    [matches, active, details],
  );
  const open = useCallback((id: string) => onNavigate({ type: 'match', id }), [onNavigate]);
  const rank = model.snapshot?.rank.status === 'ready' ? model.snapshot.rank.data : undefined;
  const game =
    model.snapshot?.liveGame.status === 'ready' ? model.snapshot.liveGame.data : undefined;
  const rewindDays = useMemo(
    () => groupRankedRewind(matches ?? [], model.catalog.tiers),
    [matches, model.catalog.tiers],
  );
  useEffect(() => {
    if (matches?.length) previews.preload(matches.slice(0, 8).map((match) => match.id));
  }, [matches, previews.preload]);
  const rows = useMemo<ProfileRow[]>(() => shown as ProfileRow[], [shown]);
  const menuRows = (
    <ListGroup>
      <ListRow
        icon="mail"
        title="Riot mail"
        subtitle={
          model.mailUnread
            ? `${model.mailUnread} unread report feedback or account notice${model.mailUnread === 1 ? '' : 's'}`
            : 'Report feedback and Riot account notices'
        }
        label="Open Riot mail"
        testID="open-mailbox"
        trailing={model.mailUnread ? <Badge text={String(model.mailUnread)} color={C.accent} /> : undefined}
        onPress={() => onNavigate({ type: 'mailbox' })}
      />
      <ListRow
        icon="award"
        title="Rank History"
        subtitle={`${rank?.seasonName ? `${rank.seasonName} · ` : ''}Map ratings & act history`}
        label="Open rank history"
        onPress={() => onNavigate({ type: 'rank-history' })}
      />
      <ListRow
        icon="rewind"
        title="Ranked Rewind"
        subtitle={rewindEntryLabel(rewindDays)}
        label="Open ranked rewind"
        onPress={() => onNavigate({ type: 'ranked-rewind' })}
      />
      <ListRow
        icon="award"
        title="VCT"
        subtitle="Pro schedule, live matches and results"
        label="Open VCT schedule"
        testID="open-esports"
        onPress={() => onNavigate({ type: 'esports' })}
      />
      <ListRow
        icon="shield"
        title="Premier"
        subtitle="Team, division, matches and tournaments"
        label="Open Premier"
        onPress={() => onNavigate({ type: 'premier' })}
      />
      <ListRow
        icon="users"
        title="Party"
        subtitle="Queue, invites and party code"
        label="Open your party"
        testID="open-party"
        onPress={() => onNavigate({ type: 'party' })}
        last
      />
    </ListGroup>
  );
  const insights = shown.length === 0 && matches ? (
    <Empty
      title="No matches in this view"
      detail={activeFilterCount(active) ? 'Clear a filter to see more matches.' : undefined}
      icon="crosshair"
    />
  ) : null;
  const render = useCallback(
    ({ item }: { item: ProfileRow }) => (
      <HistoryRow
        catalog={model.catalog}
        match={item}
        detail={details[item.id]}
        issue={previews.issue}
        replayState={replayDownloads.downloads[item.id]}
        rank={rank}
        onDownload={() => void replayDownloads.download(item.id)}
        onOpen={open}
      />
    ),
    [details, previews.issue, replayDownloads, open, model.catalog, rank],
  );
  const liveTitle =
    game?.state === 'in_game'
      ? `In game${game.map ? ` · ${game.map}` : ''}`
      : game?.state === 'agent_select'
        ? 'Agent select'
        : 'Not in a game';
  return (
    <View style={{ flex: 1 }}>
      <Animated.FlatList
      {...scrollHeader}
      data={rows}
      renderItem={render}
      keyExtractor={profileRowKey}
      ItemSeparatorComponent={HistoryGap}
      onViewableItemsChanged={previews.onViewableItemsChanged}
      viewabilityConfig={previews.viewabilityConfig}
      initialNumToRender={6}
      maxToRenderPerBatch={6}
      windowSize={5}
      updateCellsBatchingPeriod={32}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[S.content, { gap: 0, paddingBottom: 24 + navInset }]}
      refreshControl={
        <RefreshControl
          refreshing={polling.refreshing}
          onRefresh={polling.refresh}
          tintColor={C.accent}
        />
      }
      ListHeaderComponent={
        <View style={{ gap: 16, paddingBottom: 16 }}>
          <TabHeader title="Profile" />
          <ProfileBanner model={model} onNavigate={onNavigate} />
          <RankOverview
            model={model}
            onOpen={() => rank && onNavigate({ type: 'career', rank, own: true })}
          />
          {model.snapshot?.profileIssue && (
            <Text style={[S.small, { color: C.gold }]}>{model.snapshot.profileIssue.message}</Text>
          )}
          {menuRows}
          <ListGroup>
            <ListRow
              icon={game?.state === 'in_game' ? 'radio' : 'moon'}
              title={liveTitle}
              subtitle={
                polling.busy
                  ? 'Checking live status'
                  : game?.state === 'in_game' || game?.state === 'agent_select'
                    ? 'Tap to inspect roster & skins'
                    : 'Updates automatically when in match'
              }
              label="View live game details"
              trailing={polling.busy ? <ActivityIndicator size="small" color={C.muted} /> : null}
              onPress={() => onNavigate({ type: 'live' })}
              last
            />
          </ListGroup>
          <SectionHeader title="Match history" />
          {!!matches?.length && (
            <MatchFilterBar
              matches={matches}
              details={details}
              value={active}
              onChange={setFilter}
            />
          )}
          {!!matches?.length && (
            <Text style={S.small}>
              {activeFilterCount(active)
                ? `${shown.length} filtered ${shown.length === 1 ? 'match' : 'matches'}`
                : `Latest ${shown.length} ${shown.length === 1 ? 'match' : 'matches'}`}
            </Text>
          )}
          {insights}
          {model.snapshot?.matches.status !== 'ready' && (
            <Resource title="Match history" section={model.snapshot?.matches}>
              {() => null}
            </Resource>
          )}
        </View>
      }
      ListFooterComponent={
        !model.active?.demo && !!matches?.length && matches.length < 10000 ? (
          <View style={{ paddingTop: 16 }}>
            <View style={{ gap: 12 }}>
              {loadingOlder && <Skeleton kind="match" count={2} label="Loading older matches" />}
              <Button
                title="Load older matches"
                secondary
                disabled={loadingOlder}
                onPress={() => {
                  if (loadingOlder) return;
                  setLoadingOlder(true);
                  void model.moreMatches().finally(() => setLoadingOlder(false));
                }}
              />
            </View>
          </View>
        ) : null
      }
      />
    </View>
  );
}
export function AccountScreen({ model, onLink, onBackToProfile, onOpenAccounts }: Props) {
  const { C, S, isDark } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const navInset = useNavInset();

  const [confirm, setConfirm] = useState<'remove' | 'cache' | 'signout' | null>(null),
    [working, setWorking] = useState(false),
    [actionError, setActionError] = useState<string>();
  const active = model.active!;
  useEffect(() => {
    setConfirm(null);
    setActionError(undefined);
  }, [active.puuid]);
  const confirmAction = async () => {
    if (!confirm || working) return;
    setWorking(true);
    setActionError(undefined);
    try {
      if (confirm === 'signout') await model.signOut(active.puuid);
      else if (confirm === 'remove') await model.remove(active.puuid);
      else await model.clearCache();
      setConfirm(null);
    } catch (e) {
      setActionError(safeError(e).message);
    } finally {
      setWorking(false);
    }
  };
  const live = active.expiresAt > Date.now(),
    renewable = active.canReauth;
  const theme = model.settings.theme ?? 'navy';
  const accent = model.settings.accent ?? 'red';
  const card = model.snapshot?.loadout.status === 'ready'
    ? model.snapshot.loadout.data.card
    : model.observedIdentity?.player.card;
  const accentRow = (
    <View style={{ gap: 2 }}>
      <Text style={S.h3}>Accent</Text>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', height: 52, alignItems: 'center', marginHorizontal: -6 }}>
        {ACCENT_ORDER.map((choice) => {
          const colors = ACCENT_COLORS[choice];
          const hex = isDark ? colors.dark : colors.light;
          const selected = accent === choice;
          return (
            <Pressable
              key={choice}
              accessibilityRole="button"
              accessibilityLabel={`Accent ${choice}${selected ? ' selected' : ''}`}
              accessibilityState={{ selected }}
              onPress={() => void model.setAccent(choice)}
              style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
            >
              <View style={{
                width: 28,
                height: 28,
                borderRadius: 14,
                backgroundColor: hex,
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: selected ? 2 : 0,
                borderColor: C.ink,
                opacity: selected ? 1 : 0.75,
              }}>
                {selected ? <Feather name="check" size={14} color="#FFFFFF" /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
  return (
    <>
      <Page model={model}>
        <TabHeader title="Settings" leading={onBackToProfile ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to profile"
            onPress={onBackToProfile}
            style={styles.tabHeaderButton}
          >
            <Feather name="chevron-left" size={22} color={C.accent} />
          </Pressable>
        ) : null} />
        <View style={S.card}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Switch account, ${active.gameName}`}
            onPress={onOpenAccounts}
            style={[S.row, { gap: 10, minHeight: 44 }]}
          >
            <PlayerAvatar card={card} catalog={model.catalog} size={44} circular />
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text style={S.h2}>
                {active.gameName}
                <Text style={{ color: C.subtle }}> #{active.tagLine}</Text>
              </Text>
              <Text style={S.small}>Region · {active.region.toUpperCase()}</Text>
            </View>
            <Badge
              text={
                active.demo
                  ? 'DEMO'
                  : live
                    ? 'CONNECTED'
                    : renewable
                      ? 'AUTO RENEW'
                      : 'SIGN IN AGAIN'
              }
              color={active.demo ? C.gold : live ? C.mint : C.subtle}
            />
            <Feather name="chevron-right" size={18} color={C.subtle} />
          </Pressable>
          {!active.demo && (
            <>
              <View style={S.divider} />
              <InfoRow label="Session expires" value={date(active.expiresAt)} />
              <InfoRow label="Account created" value={date(active.createdAt)} />
              <InfoRow label="Country" value={active.country ?? '-'} />
              <InfoRow
                label="Email verified"
                value={
                  active.emailVerified === undefined ? '-' : active.emailVerified ? 'Yes' : 'No'
                }
              />
              <SessionStatus accountId={active.puuid} revision={model.snapshot?.fetchedAt} />
              <View style={S.row}>
                <View style={{ flex: 1 }}>
                  <Button
                    title="Reconnect"
                    secondary
                    icon="refresh-cw"
                    onPress={() => onLink(active.puuid)}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Button
                    title="Sign out"
                    secondary
                    icon="log-out"
                    onPress={() => {
                      setActionError(undefined);
                      setConfirm('signout');
                    }}
                  />
                </View>
              </View>
            </>
          )}
        </View>
        {SHOW_SETTINGS_ACCOUNTS && (
          <>
            <SectionHeader title="Accounts" detail={`${model.accounts.length} / ${MAX_ACCOUNTS}`} />
            {model.accounts.map((account) => {
              const current = account.puuid === active.puuid;
              return (
                <Pressable
                  key={account.puuid}
                  accessibilityRole="button"
                  onPress={() => model.switchAccount(account)}
                  style={[S.card, S.between, current && { borderColor: `${C.accent}80` }]}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={S.h3}>
                      {account.gameName}
                      <Text style={{ color: C.subtle }}>#{account.tagLine}</Text>
                    </Text>
                    <Text style={S.small}>
                      {account.region.toUpperCase()} ·{' '}
                      {account.expiresAt > Date.now()
                        ? 'Connected'
                        : account.canReauth
                          ? 'Auto-renew available'
                          : 'Sign in again'}
                    </Text>
                  </View>
                  <Feather
                    name={current ? 'check-circle' : 'chevron-right'}
                    size={20}
                    color={current ? C.accent : C.subtle}
                  />
                </Pressable>
              );
            })}
            <Button
              title="Add account"
              icon="plus"
              disabled={model.accounts.length >= MAX_ACCOUNTS || Platform.OS === 'web'}
              onPress={() => onLink()}
            />
          </>
        )}

        <SettingsGuidePanel />
        <SectionHeader small title="Appearance" />
        <View style={S.card}>
          <Tabs
            wrap
            value={theme}
            onChange={(choice) => void model.setTheme(choice)}
            items={[
              { id: 'navy', label: 'Navy' },
              { id: 'dark', label: 'Dark' },
              { id: 'light', label: 'Light' },
              { id: 'system', label: 'System' },
            ]}
          />
          {accentRow}
          <AppIconPicker />
        </View>
        <SectionHeader small title="Gameplay" />
        <View style={S.card}>
          <Text style={S.h3}>Platform</Text>
          <Tabs
            wrap
            value={model.settings.gamePlatform ?? 'pc'}
            onChange={(choice) =>
              void model.saveSettings({ ...model.settings, gamePlatform: choice })
            }
            items={[
              { id: 'pc', label: 'PC' },
              { id: 'playstation', label: 'PlayStation' },
              { id: 'xbox', label: 'Xbox' },
            ]}
          />
          <Text style={S.small}>
            Match history, stats, and rank use this platform. PlayStation and Xbox share Riot
            console queues.
          </Text>
        </View>
        <ListGroup>
          <Setting
            title="Safe Mode"
            detail="Block agent-select, queue, and quit actions until explicitly disabled."
            value={model.settings.safeMode !== false}
            onChange={(value) => void model.saveSettings({ ...model.settings, safeMode: value })}
          />
          <Setting
            title="Auto-detect game & party"
            detail="Poll Riot for live game and party state while Outpost is open."
            value={model.settings.autoDetect !== false}
            onChange={(value) => void model.saveSettings({ ...model.settings, autoDetect: value })}
          />
          <Setting
            title="Auto-open live match"
            detail="Open Game Details when a new agent select or match is detected."
            value={model.settings.autoOpenLive !== false}
            onChange={(value) => void model.saveSettings({ ...model.settings, autoOpenLive: value })}
          />
          <Setting
            title="Live match alerts"
            detail="Show the live score in Dynamic Island, Live Activities, and the Android ongoing notification."
            value={model.settings.liveMatchAlerts !== false}
            onChange={(value) =>
              void model.saveSettings({ ...model.settings, liveMatchAlerts: value })
            }
            last
          />
        </ListGroup>
        <SectionHeader small title="Video" />
        <ListGroup>
          <Setting
            title="Autoplay previews"
            detail="Play skin previews automatically."
            value={model.settings.autoplayVideos !== false}
            onChange={(value) => void model.setAutoplayVideos(value)}
          />
          <Setting
            title="Video sound"
            detail="Start previews with sound."
            value={model.settings.videoSound !== false}
            onChange={(value) => void model.setVideoSound(value)}
            last
          />
        </ListGroup>
        <SectionHeader small title="Chat history" />
        <View style={S.card}>
          <ChatSettings model={model} />
        </View>
        <SectionHeader small title="Refresh schedule" />
        <View style={S.card}>
          <InfoRow label="Live matches" value="Every 5 seconds in game" />
          <View style={S.divider} />
          <InfoRow label="Automatic store refresh" value="When the daily timer resets" />
          <View style={S.divider} />
          <InfoRow label="Skins & catalog" value="Patch-aware cache" />
          <Text style={S.small}>
            Idle and Profile updates run every 60 seconds. Saved match reports are reused. Pull to
            check for new data.
          </Text>
          <GameDataPanel key={active.puuid} model={model} />
        </View>
        <SectionHeader small title="Notifications" />
        <ListGroup>
          <Setting
            title="Store reminders"
            detail="At the daily reset."
            value={model.settings.reminders}
            disabled={active.demo || Platform.OS === 'web'}
            onChange={(value) => void model.saveSettings({ ...model.settings, reminders: value })}
          />
          <Setting
            title="Wishlist alerts"
            detail="Daily store, Night Market and bundles."
            value={!!model.settings.wishlistAlerts}
            disabled={active.demo || Platform.OS === 'web'}
            onChange={(value) =>
              void model.saveSettings({ ...model.settings, wishlistAlerts: value })
            }
          />
          <Setting
            title="Chat alerts"
            detail="New messages while Outpost is open."
            value={!!model.settings.chatAlerts}
            disabled={active.demo || Platform.OS === 'web'}
            onChange={(value) => void model.saveSettings({ ...model.settings, chatAlerts: value })}
          />
          <Setting
            title="Riot mail alerts"
            detail="Report feedback and Riot account mail, checked with background refresh."
            value={!!model.settings.mailAlerts}
            disabled={active.demo || Platform.OS === 'web'}
            onChange={(value) => void model.saveSettings({ ...model.settings, mailAlerts: value })}
          />
          <Setting
            title="News announcements"
            detail="New Outpost features and important changes."
            value={!!model.settings.newsAlerts}
            disabled={active.demo || Platform.OS === 'web'}
            onChange={(value) => void model.saveSettings({ ...model.settings, newsAlerts: value })}
          />
          <Setting
            title="Notification previews"
            detail="Show names and message text on the lock screen."
            value={!!model.settings.notificationPreviews}
            disabled={active.demo || Platform.OS === 'web'}
            onChange={(value) =>
              void model.saveSettings({ ...model.settings, notificationPreviews: value })
            }
          />
          <Setting
            title="Background refresh"
            detail="At store reset, when your phone allows it."
            value={model.settings.backgroundSync}
            disabled={active.demo || Platform.OS === 'web'}
            onChange={(value) =>
              void model.saveSettings({ ...model.settings, backgroundSync: value })
            }
            last
          />
        </ListGroup>
        <SectionHeader small title="Phone purchases" />
        <View style={S.card}>
          <Setting
            title="Allow VP purchases"
            detail="Daily skins only. Confirmation required."
            value={!!model.settings.allowPurchases}
            disabled={active.demo || Platform.OS === 'web'}
            onChange={(value) =>
              void model.saveSettings({ ...model.settings, allowPurchases: value })
            }
          />
          <PurchaseHistory model={model} />
        </View>
        <SectionHeader small title="Data" />
        <StoragePanel model={model} />
        <BackupPanel model={model} />
        <DiagnosticsPanel model={model} />
        <Button
          title="Clear cached data"
          secondary
          icon="trash-2"
          disabled={!!active.demo}
          onPress={() => setConfirm('cache')}
        />
        {!active.demo && (
          <Button
            title="Remove this account"
            secondary
            icon="log-out"
            onPress={() => setConfirm('remove')}
          />
        )}
        <SectionHeader small title="About" />
        <UpdatePanel />
        <View style={S.card}>
          <Text style={S.body}>Unofficial VALORANT companion. Not endorsed by Riot Games.</Text>
          <Text style={S.body}>
            Sessions are saved securely. Chats are encrypted on this device. Sign out ends the saved
            Riot web session; Remove locally only deletes local data.
          </Text>
          <Text style={S.small}>Outpost {Constants.expoConfig?.version ?? '0.10.4'}</Text>
        </View>
              {active.demo && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Leave demo"
            onPress={model.leaveDemo}
            style={({ pressed }) => [
              {
                backgroundColor: C.surface,
                borderRadius: 12,
                minHeight: 48,
                alignItems: 'center',
                justifyContent: 'center',
              },
              pressed && { opacity: 0.7 },
            ]}
          >
            <Text style={[S.h3, { color: C.danger }]}>Leave demo</Text>
          </Pressable>
        )}
        </Page>
      <Modal
        visible={confirm !== null}
        presentationStyle="fullScreen"
        animationType="slide"
        onRequestClose={() => {
          if (!working) setConfirm(null);
        }}
      >
        <ModalPage>
          <ModalHeader
            title={confirm === 'signout' ? 'Sign out' : confirm === 'remove' ? 'Remove account' : 'Clear cached data'}
            closeLabel="Back from confirmation"
            onClose={() => {
              if (!working) setConfirm(null);
            }}
          />
          <ScrollView contentContainerStyle={S.content}>
            <Text style={S.body}>
              {confirm === 'signout'
                ? 'End this Riot web session and delete this account’s local chats, wishlist and presets? Other accounts and devices are not signed out.'
                : confirm === 'remove'
                  ? 'Delete this account and its local chats, wishlist and presets?'
                  : 'Temporary game data, artwork and catalog will be cleared. Saved matches, store history, accounts, chats and presets stay.'}
            </Text>
            {actionError && (
              <Text accessibilityRole="alert" style={[S.small, { color: C.gold }]}>
                {actionError}
              </Text>
            )}
            {confirm === 'signout' && actionError && (
              <Button
                secondary
                title="Remove locally instead"
                disabled={working}
                onPress={() => {
                  setActionError(undefined);
                  setConfirm('remove');
                }}
              />
            )}
            <Button
              title={working ? 'Working…' : 'Confirm'}
              disabled={working}
              onPress={() => void confirmAction()}
            />
            <Button title="Cancel" secondary disabled={working} onPress={() => setConfirm(null)} />
          </ScrollView>
        </ModalPage>
      </Modal>
    </>
  );
}
function Setting({
  title,
  detail,
  value,
  onChange,
  disabled,
  last,
}: {
  title: string;
  detail: string;
  value: boolean;
  onChange(value: boolean): void;
  disabled?: boolean;
  last?: boolean;
}) {
  const { C } = useTheme();
  return (
    <ListRow
      title={title}
      subtitle={detail}
      disabled={disabled}
      last={last}
      trailing={
        <Toggle
          accessibilityLabel={title}
          value={value}
          disabled={disabled}
          onValueChange={onChange}
          trackColor={{ false: C.raised, true: C.accent }}
          thumbColor="#FFFFFF"
        />
      }
    />
  );
}
export function ItemModal({
  item: original,
  model,
  onClose,
}: {
  item: CatalogItem;
  model: AppModel;
  onClose(): void;
}) {
  const { C, S, isDark } = useTheme();
  const navInset = useNavInset();
  const styles = useThemedStyles(makeStyles);

  const item = hydrateItem(model.catalog, original);
  const [preview, setPreview] = useState<CatalogMedia | null>(null);
  useEffect(() => setPreview(null), [item?.id]);
  const selectedPreview = preview
    ? ([...(item?.levels ?? []), ...(item?.chromas ?? [])].find((p) => p.id === preview.id) ??
      preview)
    : null;
  const shown = selectedPreview ?? item,
    video = selectedPreview ? selectedPreview.video : item?.video,
    tint = rarityColor(item?.rarity);
  const wished = item ? model.wishlist.includes(item.canonicalId) : false,
    weaponItem = item?.kind === 'skin' || item?.kind === 'chroma';
  const store = model.snapshot?.store.status === 'ready' ? model.snapshot.store.data : undefined;
  const prices = useMemo(
    () => observedSkinPrices(store, model.markets, model.catalog),
    [store, model.markets, model.catalog],
  );
  const price = item ? skinPrice(item, prices) : undefined,
    stats = item ? shopStats(item, model.markets, model.catalog) : undefined,
    favorited =
      item?.favorite === true ||
      (item &&
        model.snapshot?.collection.status === 'ready' &&
        model.snapshot.collection.data.some(
          (owned) => owned.favorite && owned.canonicalId.toLowerCase() === item.canonicalId.toLowerCase(),
        ));
  return (
    <ModalPage>
      <ModalHeader
        eyebrow={(item?.weapon ?? item?.kind ?? '').toUpperCase()}
        title={item?.name ?? ''}
        closeLabel="Close item details"
        onClose={onClose}
      />
      {item && (
        <ScrollView contentContainerStyle={[S.content, { paddingBottom: 24 + navInset }]}>
          <LinearGradient
            colors={[`${tint}40`, `${tint}0D`, C.background]}
            style={styles.detailHero}
          >
            {shown?.image ? (
              <Image
                source={{ uri: shown.image }}
                style={{ width: '100%', height: 200 }}
                resizeMode="contain"
              />
            ) : (
              <ItemArt item={item} size={200} />
            )}
          </LinearGradient>
          <View style={S.between}>
            <View style={{ flex: 1, gap: 6 }}>
              {selectedPreview && selectedPreview.name !== item.name && (
                <Text style={S.h2} numberOfLines={2}>{selectedPreview.name}</Text>
              )}
              {item.rarity ? (
                <View style={[S.row, { gap: 6 }]}>
                  <RarityIcon rarity={item.rarity} size={16} />
                  <Text style={[S.small, { color: tint, fontWeight: '700' }]}>
                    {item.rarity.toUpperCase()}
                  </Text>
                </View>
              ) : null}
            </View>
            <WishButton
              wished={wished}
              name={item.name}
              size={26}
              onPress={() => void model.toggleWish(item.canonicalId)}
            />
          </View>
          <PurchaseControls key={`${model.active?.puuid}:${item.id}`} item={item} model={model} />
          {(price || (stats && stats.appearances > 0) || favorited) && (
            <View style={S.card}>
              {favorited && (
                <>
                  <InfoRow label="VALORANT favorite" value="Yes" />
                  <View style={S.divider} />
                </>
              )}
              {price && (
                <InfoRow
                  label={price.exact ? 'Observed shop price' : 'Edition list price'}
                  value={`${price.vp.toLocaleString()} VP`}
                />
              )}
              {stats && stats.appearances > 0 && (
                <>
                  <View style={S.divider} />
                  <InfoRow label="Shop appearances" value={String(stats.appearances)} />
                  {stats.lastSeenAt && (
                    <>
                      <View style={S.divider} />
                      <InfoRow label="Last seen" value={date(stats.lastSeenAt)} />
                    </>
                  )}
                </>
              )}
            </View>
          )}
          {video ? (
            <SkinVideo
              key={video}
              uri={video}
              autoplay={model.settings.autoplayVideos !== false}
              sound={model.settings.videoSound !== false}
              onSoundChange={model.setVideoSound}
              refresh={model.refreshMedia}
              inlineControls={false}
            />
          ) : weaponItem ? (
            <Text style={S.small}>No preview for this selection.</Text>
          ) : null}
          {item.levels && item.levels.length > 1 ? (
            <>
              <SectionHeader title="Levels" />
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 10 }}
              >
                {item.levels.map((level, index) => (
                  <Pressable
                    key={level.id}
                    onPress={() => setPreview(level)}
                    style={[
                      styles.mediaChip,
                      preview?.id === level.id && { borderColor: C.accent },
                    ]}
                  >
                    <View style={S.between}>
                      <Text style={[S.small, { fontWeight: '700' }]}>LEVEL {index + 1}</Text>
                      {level.video ? (
                        <Feather name="play-circle" color={C.accent} size={14} />
                      ) : null}
                    </View>
                    {level.image ? (
                      <Image
                        source={{ uri: level.image }}
                        style={{ width: 120, height: 56 }}
                        resizeMode="contain"
                      />
                    ) : null}
                    <Text style={[S.h3, { fontSize: 13 }]} numberOfLines={1}>
                      {level.name}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </>
          ) : null}
          {item.chromas && item.chromas.length > 1 ? (
            <>
              <SectionHeader title="Variants" />
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 10 }}
              >
                {item.chromas.map((chroma) => (
                  <Pressable
                    key={chroma.id}
                    onPress={() => setPreview(chroma)}
                    style={[
                      styles.mediaChip,
                      preview?.id === chroma.id && { borderColor: C.accent },
                    ]}
                  >
                    {chroma.image ? (
                      <Image
                        source={{ uri: chroma.image }}
                        style={{ width: 120, height: 64 }}
                        resizeMode="contain"
                      />
                    ) : null}
                    <View style={S.between}>
                      <Text style={[S.h3, { fontSize: 13, flex: 1 }]} numberOfLines={1}>
                        {chroma.name}
                      </Text>
                      {chroma.video ? (
                        <Feather name="play-circle" color={C.accent} size={14} />
                      ) : null}
                    </View>
                  </Pressable>
                ))}
              </ScrollView>
            </>
          ) : null}
        </ScrollView>
      )}
    </ModalPage>
  );
}
const makeStyles = (C: Palette) =>
  StyleSheet.create({
    tabHeaderButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface },
    countdown: {
      borderRadius: 18,
      padding: 16,
      borderWidth: 0,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    countdownIcon: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
    },
    wallet: {
      flexDirection: 'row',
      gap: 2,
      backgroundColor: C.surface,
      borderRadius: 18,
      paddingHorizontal: 8,
      paddingVertical: 5,
    },
    currencyDivider: { width: 0.5, height: 20, backgroundColor: C.border, alignSelf: 'center' },
    currency: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      borderRadius: 14,
      paddingHorizontal: 4,
      paddingVertical: 8,
    },
    balance: { color: C.ink, fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'] },
    bundle: {
      height: 200,
      borderRadius: 20,
      overflow: 'hidden',
      backgroundColor: C.surface,
      justifyContent: 'flex-end',
    },
    bundleInfo: { padding: 16, gap: 6 },
    tileGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    tileCell: { width: '48%', flexGrow: 1, maxWidth: '50%' },
    archiveCard: {
      width: '48%',
      flexGrow: 1,
      maxWidth: '50%',
      backgroundColor: C.surface,
      borderRadius: 18,
      overflow: 'hidden',
      paddingBottom: 12,
      gap: 10,
    },
    archiveImage: { width: '100%', height: 90, backgroundColor: C.raised },
    tile: {
      backgroundColor: C.surface,
      borderRadius: 18,
      padding: 12,
      paddingBottom: 14,
      gap: 8,
      overflow: 'hidden',
    },
    tileName: { color: C.ink, fontSize: 13, fontWeight: '600', lineHeight: 17, minHeight: 34 },
    tileBar: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 3 },
    search: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: C.surface,
      borderRadius: 14,
      paddingHorizontal: 14,
    },
    searchInput: { flex: 1, color: C.ink, fontSize: 15, paddingVertical: 12 },
    rewardCard: {
      width: 130,
      backgroundColor: C.surface,
      borderRadius: 18,
      padding: 12,
      gap: 6,
    },
    nextReward: { backgroundColor: C.raised, borderRadius: 14, padding: 10 },
    rankRow: { flexDirection: 'row', alignItems: 'center' },
    rankCol: { flex: 1, alignItems: 'center', gap: 6, paddingHorizontal: 6 },
    rankDivider: { width: 1, alignSelf: 'stretch', backgroundColor: C.border, marginVertical: 8 },
    rankIcon: { width: 64, height: 64 },
    rankIconLarge: { width: 88, height: 88 },
    rankIconEmpty: {
      width: 64,
      height: 64,
      borderRadius: 32,
      backgroundColor: C.raised,
      alignItems: 'center',
      justifyContent: 'center',
    },
    bigStat: { fontSize: 22, fontWeight: '800', fontVariant: ['tabular-nums'] },
    miniValue: { fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
    miniLabel: { color: C.subtle, fontSize: 10, fontWeight: '600', letterSpacing: 0.8 },
    liveCard: {
      overflow: 'hidden',
      minHeight: 76,
      backgroundColor: C.surface,
      borderRadius: 20,
      padding: 14,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    liveIcon: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
    },
    matchCard: {
      height: 96,
      borderRadius: 18,
      overflow: 'hidden',
      backgroundColor: C.surface,
    },
    matchTop: {
      position: 'absolute',
      top: 8,
      left: 12,
      right: 8,
      flexDirection: 'row',
      alignItems: 'center',
    },
    matchAgent: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: `${C.surface}B3`,
    },
    matchRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: C.surface,
      borderRadius: 14,
      paddingHorizontal: 12,
      paddingVertical: 10,
      minHeight: 64,
    },
    matchRowAgent: { width: 36, height: 36, borderRadius: 18, overflow: 'hidden' },
    matchBody: {
      position: 'absolute',
      left: 14,
      right: 12,
      bottom: 10,
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: 12,
      paddingLeft: 4,
    },
    matchStripe: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 4 },
    agentFrame: {
      backgroundColor: C.raised,
      overflow: 'hidden',
      alignItems: 'center',
      justifyContent: 'center',
    },
    resultText: { fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
    matchScore: { color: C.ink, fontSize: 20, fontWeight: '700', fontVariant: ['tabular-nums'] },
    rr: { fontWeight: '700', fontSize: 12, fontVariant: ['tabular-nums'] },
    reportContent: { width: '100%', maxWidth: 620, alignSelf: 'center', paddingTop: 12, gap: 12 },
    reportHero: {
      borderRadius: 20,
      overflow: 'hidden',
      minHeight: 170,
      padding: 18,
      justifyContent: 'flex-end',
      gap: 4,
      backgroundColor: C.surface,
    },
    heroScore: {
      color: C.ink,
      fontSize: 27,
      fontWeight: '800',
      letterSpacing: -1,
      fontVariant: ['tabular-nums'],
    },
    playerCard: {
      backgroundColor: C.surface,
      borderRadius: 18,
      padding: 12,
      paddingLeft: 16,
      gap: 12,
      overflow: 'hidden',
    },
    playerRowGrouped: {
      paddingHorizontal: 14,
      paddingVertical: 10,
      gap: 10,
    },
    playerSummary: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingLeft: 7 },
    playerStripe: { position: 'absolute', left: -5, top: 5, bottom: 5, width: 3, borderRadius: 2 },
    playerName: { color: C.ink, fontSize: 13, lineHeight: 17, fontWeight: '700' },
    playerMeta: { color: C.muted, fontSize: 11, lineHeight: 15 },
    playerStat: { alignItems: 'flex-end', minWidth: 28 },
    playerStatValue: { color: C.ink, fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
    playerStatLabel: { color: C.muted, fontSize: 9 },
    playerDetails: { paddingLeft: 7, gap: 10 },
    playerRankTile: { flex: 1, minWidth: 0, gap: 4 },
    playerRankIcon: { width: 26, height: 26 },
    playerDetailSection: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.border, paddingTop: 8, gap: 5 },
    playerMedals: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
    matchMedal: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, backgroundColor: C.raised, paddingHorizontal: 7, paddingVertical: 2, maxWidth: '100%' },
    matchMedalText: { flexShrink: 1, fontSize: 10, lineHeight: 13, fontWeight: '700' },
    playerProfileButton: { minHeight: 44, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, borderColor: C.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
    playerProfileLabel: { color: C.ink, fontSize: 13, fontWeight: '600' },
    roundLine: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    roundLabel: { width: 52, fontSize: 11, fontWeight: '800', letterSpacing: 0.6 },
    roundNumber: { width: 26, textAlign: 'center', color: C.subtle, fontSize: 10 },
    roundCell: {
      width: 26,
      height: 26,
      borderRadius: 6,
      backgroundColor: C.raised,
      alignItems: 'center',
      justifyContent: 'center',
    },
    legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    duelScore: { fontSize: 17, fontWeight: '800', fontVariant: ['tabular-nums'] },
    duelBar: { flexDirection: 'row', height: 6, borderRadius: 3, overflow: 'hidden', gap: 2 },
    detailHero: {
      borderRadius: 22,
      padding: 18,
      minHeight: 240,
      alignItems: 'center',
      justifyContent: 'center',
    },
    videoShell: {
      backgroundColor: '#000',
      borderRadius: 18,
      overflow: 'hidden',
    },
    video: { width: '100%', aspectRatio: 16 / 9 },
    mediaChip: {
      width: 148,
      backgroundColor: C.surface,
      borderRadius: 16,
      padding: 10,
      gap: 6,
    },
  });
