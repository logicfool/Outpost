import { isGauntlet, readGauntlet, duoStatus } from './gauntlet';
import { mapMetadata } from './maps';
import { bundleMeta, bundleArtwork } from './bundles';
import { bundleMetadata } from './bundleMetadata';
import type {
  AccountXp,
  ActStat,
  Bundle,
  Catalog,
  CatalogItem,
  HistoryEntry,
  Loadout,
  MatchDetail,
  MatchPlayer,
  MatchSummary,
  Money,
  Progression,
  QueueCareer,
  Ranked,
  RoundOutcome,
  Store,
  StoreOffer,
} from './types';
import {
  AppError,
  array,
  nullableNumber,
  number,
  object,
  requiredArray,
  requiredNumber,
  text,
  timestamp,
} from './validation';
import { catalogItem } from './catalog';
import { normalizeBloomline } from './agentMastery';
import { queueDisplayName, queueKey, queuePlatform } from './queues';
import { normalizeAnalysis, isEnemyKill } from './matchAnalysis';
export const CURRENCIES = {
  VP: '85ad13f7-3d1b-5128-9eb2-7cd8ee0b5741',
  RP: 'e59aa87c-4cbf-517a-5983-6e81511be9b7',
  KC: '85ca954a-41f2-ce94-9b45-8ca3dd39a00d',
};
export const ITEM_TYPES = {
  skin: 'e7c63390-eda7-46e0-bb7a-a6abdacd2433',
  chroma: '3ad1b2b2-acdb-4524-852f-954a76ddae0a',
  buddy: 'dd3bf334-87f3-40bd-b043-682a57a8dc3a',
  spray: 'd5f120f8-ff8c-4aac-92ea-f2b5acbe9475',
  card: '3f296c07-64c3-494c-923b-fe692a4fa1bd',
  title: 'de7caa6b-adf7-4588-bbd1-143831e786c6',
  agent: '01bb38e1-da47-4e6a-9b3d-945fe4655707',
  flex: '03a572de-4234-31ed-d344-ababa488f981',
};
export function queueName(id: string): string {
  return queueDisplayName(id);
}
const resolved = (item: CatalogItem, fallback: string) =>
  item.name.startsWith('Unresolved') ? fallback : item.name;
export const AGENT_TOKEN_ID = 'f08d4ae3-939c-4576-ab26-09ce1f23bb37';
export function currencySymbol(id: string): string {
  const key = id.toLowerCase();
  return (
    Object.entries(CURRENCIES).find(([, value]) => value === key)?.[0] ??
    (key === AGENT_TOKEN_ID ? 'Agent token' : 'Unknown')
  );
}
export function money(raw: unknown): Money[] {
  return Object.entries(object(raw))
    .filter(([, amount]) => typeof amount === 'number' && Number.isFinite(amount) && amount >= 0)
    .map(([id, amount]) => ({
      currencyId: id.toLowerCase(),
      symbol: currencySymbol(id),
      amount: amount as number,
    }));
}
export function walletOverview(balances: Money[]) {
  return (['VP', 'RP', 'KC'] as const).map((symbol) => ({
    symbol,
    currencyId: CURRENCIES[symbol],
    amount: balances.find((b) => b.currencyId.toLowerCase() === CURRENCIES[symbol])?.amount ?? null,
  }));
}

function offer(raw: unknown, catalog: Catalog, overridePrices?: unknown, id?: string): StoreOffer {
  const o = object(raw),
    rewards = array(o.Rewards).map(object);
  return {
    id: id ?? text(o.OfferID),
    item: catalogItem(
      catalog,
      text(rewards[0]?.ItemID, text(o.OfferID)),
      (Object.entries(ITEM_TYPES).find(
        ([, type]) => type === text(rewards[0]?.ItemTypeID).toLowerCase(),
      )?.[0] ?? 'unknown') as CatalogItem['kind'],
    ),
    prices: money(overridePrices ?? o.Cost),
  };
}
export function normalizeStore(
  raw: unknown,
  catalog: Catalog,
  serverTime: number,
  receivedAt: number,
  endpoint: 'v2' | 'v3' | 'demo' = 'v2',
  fallbackPrices: unknown = {},
): Store {
  const store = object(raw),
    panel = object(store.SkinsPanelLayout);
  const dailyIds = requiredArray(panel.SingleItemOffers, 'store offers').map((v) => text(v));
  const ttl = requiredNumber(panel.SingleItemOffersRemainingDurationInSeconds, 'store reset');
  const dailyDetails = new Map(
    array(panel.SingleItemStoreOffers).map((o) => [text(object(o).OfferID), o]),
  );
  for (const o of array(object(fallbackPrices).Offers))
    if (!dailyDetails.has(text(object(o).OfferID))) dailyDetails.set(text(object(o).OfferID), o);
  const daily = dailyIds.map((id) =>
    offer(dailyDetails.get(id) ?? { OfferID: id, Rewards: [{ ItemID: id }] }, catalog),
  );
  const featured = object(store.FeaturedBundle);
  const rawBundles = [...array(featured.Bundles), ...(featured.Bundle ? [featured.Bundle] : [])];
  const bundles: Bundle[] = [];
  for (const value of rawBundles) {
    const b = object(value),
      id = text(b.ID);
    if (!id || bundles.some((existing) => existing.id === id)) continue;
    const catalogId = text(b.DataAssetID) || id;
    const meta = bundleMeta(catalog, catalogId);
    const images = bundleArtwork(catalogId, meta);
    const offers = array(b.ItemOffers).map((rawItem) => {
      const io = object(rawItem);
      return offer(io.Offer, catalog, io.DiscountedCost);
    });
    if (!offers.length)
      for (const value of array(b.Items)) {
        const bi = object(value),
          item = object(bi.Item),
          itemId = text(item.ItemID);
        offers.push({
          id: itemId,
          item: catalogItem(
            catalog,
            itemId,
            (Object.entries(ITEM_TYPES).find(
              ([, type]) => type === text(item.ItemTypeID).toLowerCase(),
            )?.[0] ?? 'unknown') as CatalogItem['kind'],
          ),
          prices: money({ [text(bi.CurrencyID)]: bi.DiscountedPrice ?? bi.BasePrice }),
        });
      }
    const checkout = bundleMetadata(b, catalog, CURRENCIES.VP, ITEM_TYPES);
    bundles.push({
      ...(checkout ? { checkout } : {}),
      id,
      catalogId: text(b.DataAssetID) || undefined,
      name: meta?.name ?? 'Featured collection',
      image: images[0],
      imageFallbacks: images.slice(1),
      prices: money(b.TotalDiscountedCost ?? b.TotalBaseCost),
      expiresAt:
        serverTime +
        number(b.DurationRemainingInSeconds, number(featured.BundleRemainingDurationInSeconds)) *
          1000,
      offers,
    });
  }
  const bonus = object(store.BonusStore),
    accessory = object(store.AccessoryStore);
  const nightMarket = store.BonusStore
    ? {
        offers: requiredArray(bonus.BonusStoreOffers, 'Night Market').map((raw) => {
          const bo = object(raw),
            base = object(bo.Offer),
            normalized = offer(base, catalog, bo.DiscountCosts, text(bo.BonusOfferID));
          const discount = nullableNumber(bo.DiscountPercent);
          return {
            ...normalized,
            originalPrices: money(base.Cost),
            discountPercent: discount === null ? undefined : Math.max(0, Math.min(100, discount)),
            seen: typeof bo.IsSeen === 'boolean' ? bo.IsSeen : undefined,
          };
        }),
        expiresAt:
          serverTime +
          requiredNumber(bonus.BonusStoreRemainingDurationInSeconds, 'Night Market reset') * 1000,
      }
    : null;
  return {
    daily,
    dailyExpiresAt: serverTime + ttl * 1000,
    bundles,
    nightMarket,
    accessories: array(accessory.AccessoryStoreOffers).map((v) => offer(object(v).Offer, catalog)),
    accessoriesExpireAt:
      typeof accessory.AccessoryStoreRemainingDurationInSeconds === 'number'
        ? serverTime + number(accessory.AccessoryStoreRemainingDurationInSeconds) * 1000
        : undefined,
    fetchedAt: receivedAt,
    clockOffsetMs: serverTime - receivedAt,
    endpoint,
  };
}
export function normalizeWallet(raw: unknown): Money[] {
  const r = object(raw);
  if (!r.Balances || typeof r.Balances !== 'object' || Array.isArray(r.Balances))
    throw new AppError('SCHEMA', 'Wallet balances are unavailable.');
  return money(r.Balances);
}
export { resolveRank as normalizeRank } from './rank';
export function normalizeCollection(raw: unknown, catalog: Catalog): CatalogItem[] {
  const root = object(raw);
  const groups = requiredArray(root.EntitlementsByTypes, 'collection');
  const unique = new Map<string, CatalogItem>();
  for (const value of groups) {
    const group = object(value),
      kind = Object.entries(ITEM_TYPES).find(
        ([, id]) => id === text(group.ItemTypeID).toLowerCase(),
      )?.[0] as CatalogItem['kind'] | undefined;
    for (const rawItem of requiredArray(group.Entitlements, 'owned items')) {
      const item = catalogItem(catalog, text(object(rawItem).ItemID), kind ?? 'unknown');

      const key = item.kind === 'skin' ? item.canonicalId : `${item.kind}:${item.id}`;
      if (!unique.has(key)) unique.set(key, item);
    }
  }
  return [...unique.values()].sort((a, b) => a.name.localeCompare(b.name));
}
export function normalizeLoadout(raw: unknown, catalog: Catalog): Loadout {
  const r = object(raw),
    identity = object(r.Identity);
  const guns = requiredArray(r.Guns, 'loadout').map((value) => {
    const g = object(value),
      skin = catalogItem(catalog, text(g.SkinLevelID, text(g.SkinID)), 'skin');
    return {
      weapon: skin.weapon ?? 'Weapon',
      skin,
      buddy: g.CharmID ? catalogItem(catalog, text(g.CharmID), 'buddy') : undefined,
    };
  });
  return {
    version: nullableNumber(r.Version) ?? undefined,
    guns,
    card: identity.PlayerCardID
      ? catalogItem(catalog, text(identity.PlayerCardID), 'card')
      : undefined,
    title: identity.PlayerTitleID
      ? catalogItem(catalog, text(identity.PlayerTitleID), 'title')
      : undefined,
  };
}
export function normalizeAccountXp(raw: unknown): AccountXp {
  const root = object(raw),
    progress = object(root.Progress);
  const level = requiredNumber(progress.Level, 'account level'),
    xp = requiredNumber(progress.XP, 'account XP');
  const history = array(root.History)
    .map((value) => {
      const match = object(value),
        start = object(match.StartProgress),
        end = object(match.EndProgress),
        startLevel = nullableNumber(start.Level) ?? undefined,
        endLevel = nullableNumber(end.Level) ?? undefined;
      return {
        id: text(match.ID).toLowerCase(),
        ...(timestamp(match.MatchStart) ? { startedAt: timestamp(match.MatchStart) } : {}),
        xpDelta: nullableNumber(match.XPDelta) ?? 0,
        sources: array(match.XPSources).flatMap((source) => {
          const row = object(source),
            amount = nullableNumber(row.Amount);
          return amount === null ? [] : [{ id: text(row.ID, 'xp'), amount }];
        }),
        ...(startLevel !== undefined ? { startLevel } : {}),
        ...(nullableNumber(start.XP) !== null ? { startXp: nullableNumber(start.XP)! } : {}),
        ...(endLevel !== undefined ? { endLevel } : {}),
        ...(nullableNumber(end.XP) !== null ? { endXp: nullableNumber(end.XP)! } : {}),
        levelUps:
          startLevel !== undefined && endLevel !== undefined ? Math.max(0, endLevel - startLevel) : 0,
      };
    })
    .filter((match) => !!match.id);
  return {
    level,
    xp,
    ...(history.length ? { history } : {}),
    ...(timestamp(root.NextTimeFirstWinAvailable)
      ? { nextFirstWinAt: timestamp(root.NextTimeFirstWinAvailable) }
      : {}),
  };
}

export function normalizeDailyTicket(raw: unknown, now = Date.now()): Progression['dailyTicket'] {
  const root = object(raw),
    rewards = object(root.DailyRewards),
    source = Object.keys(rewards).length ? rewards : root;
  const milestones = array(source.Milestones)
    .map(object)
    .map((milestone) => ({
      progress: Math.max(0, Math.min(4, number(milestone.Progress))),
      bonusApplied: milestone.BonusApplied === true,
    }))
    .filter((milestone) => milestone.progress >= 0);
  if (!milestones.length) return undefined;
  const lifetime = nullableNumber(source.RemainingLifetimeSeconds);
  return {
    milestones,
    ...(lifetime !== null && lifetime > 0 ? { refillsAt: now + lifetime * 1000 } : {}),
    ...(nullableNumber(source.BonusMilestonesPending) !== null
      ? { bonusMilestonesPending: nullableNumber(source.BonusMilestonesPending)! }
      : {}),
  };
}

export function normalizeProgression(
  raw: unknown,
  catalog: Catalog,
  masteryRaw?: unknown,
  masterySubject?: string,
): Progression {
  const r = object(raw);
  const contracts = requiredArray(r.Contracts, 'progression')
    .map((value) => {
      const c = object(value),
        id = text(c.ContractDefinitionID),
        meta = catalog.contracts[id];
      const level = requiredNumber(c.ProgressionLevelReached, 'contract level'),
        xp = requiredNumber(c.ProgressionTowardsNextLevel, 'contract XP'),
        progression = object(c.ContractProgression),
        totalProgression = nullableNumber(progression.TotalProgressionEarned);
      const next = meta?.levels[level];
      return {
        id,
        name: meta?.name ?? `Contract · ${id.slice(0, 8)}`,
        level,
        xp,
        ...(totalProgression !== null ? { totalProgression } : {}),
        nextLevelXp: next && next.xp > 0 ? next.xp : undefined,
        nextReward: next?.rewardId ? catalogItem(catalog, next.rewardId) : undefined,
        currentBattlepass: Boolean(
          catalog.currentSeasonId &&
          meta?.relationId === catalog.currentSeasonId &&
          meta?.relationType?.toLowerCase() === 'season',
        ),
      };
    })
    .sort((a, b) => Number(b.currentBattlepass) - Number(a.currentBattlepass) || b.level - a.level);
  const metadata = object(r.MissionMetadata);
  const missions = array(r.Missions)
    .map((value) => {
      const m = object(value),
        objectives: Record<string, number> = {};
      for (const [id, progress] of Object.entries(object(m.Objectives))) {
        if (id !== '__proto__' && typeof progress === 'number' && Number.isFinite(progress))
          objectives[id.toLowerCase()] = progress;
      }
      return {
        id: text(m.ID).toLowerCase(),
        complete: m.Complete === true,
        expiresAt: timestamp(m.ExpirationTime),
        objectives,
      };
    })
    .filter((m) => !!m.id);
  return {
    contracts,
    ...(masteryRaw !== undefined ? { agentMastery: normalizeBloomline(masteryRaw, masterySubject) } : {}),
    missions,
    weeklyRefillAt: timestamp(metadata.WeeklyRefillTime),
    weeklyCheckpointAt: timestamp(metadata.WeeklyCheckpoint),
    ...(typeof metadata.NPECompleted === 'boolean' ? { npeCompleted: metadata.NPECompleted } : {}),
  };
}
export function normalizeMatches(raw: unknown, updates: unknown, catalog: Catalog): MatchSummary[] {
  const ranked = new Map(
    array(object(updates).Matches).map((v) => [text(object(v).MatchID), object(v)]),
  );
  return requiredArray(object(raw).History, 'match history').map((value) => {
    const m = object(value),
      id = text(m.MatchID),
      update = ranked.get(id),
      mapId = text(m.MapID) || text(m.MapId) || text(update?.MapID),
      meta = mapMetadata(catalog, mapId);
    const tierAfter = nullableNumber(update?.TierAfterUpdate) ?? undefined;
    const rrAfter = nullableNumber(update?.RankedRatingAfterUpdate) ?? undefined;
    return {
      id,
      startedAt: number(m.GameStartTime),
      rawQueue: text(m.QueueID, 'unknown') || 'unknown',
      platform: queuePlatform(text(m.QueueID, 'unknown')),
      queue: queueKey(text(m.QueueID, 'unknown')) || 'unknown',
      map: meta?.name ?? (mapId.split('/').pop() || 'Open match details'),
      mapId: mapId || undefined,
      mapImage: meta?.image,
      rrChange:
        typeof update?.RankedRatingEarned === 'number' ? update.RankedRatingEarned : undefined,
      tierAfter,
      rrAfter,
      tierImage: tierAfter ? catalog.tiers[String(tierAfter)]?.image : undefined,
    };
  });
}
function roundOutcome(round: Record<string, unknown>): RoundOutcome {
  const value = `${text(round.roundResultCode)} ${text(round.roundResult)}`.toLowerCase();
  return value.includes('defuse')
    ? 'defuse'
    : value.includes('detonat')
      ? 'detonate'
      : value.includes('elimin')
        ? 'elimination'
        : value.includes('surrender')
          ? 'surrender'
          : value.includes('time')
            ? 'time'
            : 'other';
}
const performanceScoreValue = (value: unknown): number | null => {
  const score = nullableNumber(value);
  return score !== null && score >= 0 && score <= 500 ? Math.round(score) : null;
};

export function normalizeMatchDetail(
  raw: unknown,
  accountId: string,
  catalog: Catalog,
  signedInId = accountId,
): MatchDetail {
  const r = object(raw),
    info = object(r.matchInfo),
    me = accountId.toLowerCase();
  const gauntletMode = isGauntlet({
    queue: text(info.queueID, text(info.queueId)),
    mapId: text(info.mapId),
  });
  const rawPlayers = requiredArray(r.players, 'match players')
    .map(object)
    .filter((p) => !gauntletMode || p.isObserver !== true);
  const player = rawPlayers.find((p) => text(p.subject).toLowerCase() === me);
  if (!player)
    throw new AppError('ACCOUNT_MISMATCH', 'This match does not contain the signed-in account.');
  const teams = array(r.teams).map(object),
    own = teams.find((t) => t.teamId === player.teamId),
    rivals = teams.filter((t) => t.teamId !== player.teamId),
    other = teams.length === 2 && rivals.length === 1 ? rivals[0] : undefined;
  const roundResults = array(r.roundResults).map(object);
  const hits = new Map<string, { head: number; body: number; legs: number }>(),
    damageTotals = new Map<string, number>(),
    duels = new Map<string, { kills: number; deaths: number }>();
  for (const round of roundResults)
    for (const stats of array(round.playerStats).map(object)) {
      const subject = text(stats.subject).toLowerCase();
      for (const damage of array(stats.damage).map(object)) {
        const h = hits.get(subject) ?? { head: 0, body: 0, legs: 0 };
        h.head += number(damage.headshots);
        h.body += number(damage.bodyshots);
        h.legs += number(damage.legshots);
        hits.set(subject, h);
        const amount = number(damage.damage);
        if (amount > 0) damageTotals.set(subject, (damageTotals.get(subject) ?? 0) + amount);
      }
      for (const kill of array(stats.kills).map(object)) {
        const killer = text(kill.killer).toLowerCase(),
          victim = text(kill.victim).toLowerCase();
        const opponent = killer === me ? victim : victim === me ? killer : '';
        if (!opponent || opponent === me) continue;
        const duel = duels.get(opponent) ?? { kills: 0, deaths: 0 };
        if (killer === me) duel.kills++;
        else duel.deaths++;
        duels.set(opponent, duel);
      }
    }
  const headshotPct = (subject: string) => {
    const h = hits.get(subject),
      total = h ? h.head + h.body + h.legs : 0;
    return h && total > 0 ? Math.round((h.head * 1000) / total) / 10 : null;
  };
  const players: MatchPlayer[] = rawPlayers
    .map((p) => {
      const subject = text(p.subject).toLowerCase(),
        stats = object(p.stats),
        identity = object(p.playerIdentity),
        hidden =
          (p.incognito === true || identity.Incognito === true) &&
          subject !== signedInId.toLowerCase(),
        hideLevel =
          (p.hideAccountLevel === true || identity.HideAccountLevel === true) &&
          subject !== signedInId.toLowerCase(),
        agent = catalogItem(catalog, text(p.characterId), 'agent');
      const score = nullableNumber(stats.score),
        rounds = nullableNumber(stats.roundsPlayed),
        tier = nullableNumber(p.competitiveTier),
        tierInfo = tier ? catalog.tiers[String(tier)] : undefined,
        performance = object(p.scores),
        performanceRatings = object(performance.TempValueL),
        performanceGrade = text(performanceRatings.TempValueO);
      return {
        subject,
        name: hidden ? 'Hidden player' : text(p.gameName) || 'Player',
        tag: hidden ? '' : text(p.tagLine),
        teamId: text(p.teamId),
        partyId: text(p.partyId).toLowerCase() || undefined,
        self: subject === me,
        hidden,
        hideLevel,
        card: text(p.playerCard) ? catalogItem(catalog, text(p.playerCard), 'card') : undefined,
        title: text(p.playerTitle) ? catalogItem(catalog, text(p.playerTitle), 'title') : undefined,
        agent: resolved(agent, 'Unknown agent'),
        agentImage: agent.image,
        level: hideLevel ? null : nullableNumber(p.accountLevel),
        tier,
        tierName: tierInfo?.name,
        tierImage: tierInfo?.image,
        kills: nullableNumber(stats.kills),
        deaths: nullableNumber(stats.deaths),
        assists: nullableNumber(stats.assists),
        score,
        acs: score !== null && rounds && rounds > 0 ? Math.round(score / rounds) : null,
        performanceScore: performanceScoreValue(performance.TempValueF),
        performanceCombat: performanceScoreValue(performance.TempValueG),
        performanceSupport: performanceScoreValue(performance.TempValueH),
        performanceGrade: ['pass', 'merit', 'distinction'].includes(performanceGrade)
          ? (performanceGrade as 'pass' | 'merit' | 'distinction')
          : undefined,
        headshotPct: headshotPct(subject),
        damage: damageTotals.get(subject) ?? null,
        damagePerRound:
          damageTotals.has(subject) && rounds && rounds > 0
            ? Math.round((damageTotals.get(subject)! / rounds) * 10) / 10
            : null,
      };
    })
    .sort((a, b) => (b.performanceScore ?? b.acs ?? -1) - (a.performanceScore ?? a.acs ?? -1));
  const self = players.find((p) => p.self)!,
    byId = new Map(players.map((p) => [p.subject, p]));
  const completed =
    info.isCompleted === true ||
    ['Completed', 'Surrendered', 'VoteDraw'].includes(text(info.completionState));
  const gauntlet = gauntletMode
    ? readGauntlet(text(info.matchId), teams, players, completed)
    : undefined;
  const ownDuo = gauntlet?.teams.find(
    (t) => t.id.toLowerCase() === text(player.teamId).toLowerCase(),
  );
  const tournamentStatus = ownDuo && gauntlet ? duoStatus(ownDuo, gauntlet) : 'unknown';
  const analysis = normalizeAnalysis(raw, catalog, players);
  const knownSubjects = new Set(players.map((player) => player.subject));
  const officialMvp = text(r.matchMvp).toLowerCase();
  const teamMvps = teams
    .map((team) => text(team.mvp).toLowerCase())
    .filter((subject) => knownSubjects.has(subject));
  duels.clear();
  for (const event of analysis.events) {
    if (!isEnemyKill(event, players)) continue;
    const opponent =
      event.actor === me ? event.victim : event.victim === me ? event.actor : undefined;
    if (!opponent) continue;
    const score = duels.get(opponent) ?? { kills: 0, deaths: 0 };
    if (event.actor === me) score.kills++;
    else score.deaths++;
    duels.set(opponent, score);
  }
  return {
    ...(gauntlet ? { gauntlet, placement: ownDuo?.placement } : {}),
    completed,
    id: text(info.matchId),
    map:
      mapMetadata(catalog, text(info.mapId))?.name ??
      (text(info.mapId).split('/').pop() || 'Unknown map'),
    mapId: text(info.mapId) || undefined,
    mapImage: mapMetadata(catalog, text(info.mapId))?.image,
    rawQueue: text(info.queueID, text(info.queueId, 'unknown')) || 'unknown',
    platform: queuePlatform(text(info.queueID, text(info.queueId, 'unknown'))),
    queue: queueKey(text(info.queueID, text(info.queueId, 'unknown'))) || 'unknown',
    startedAt: number(info.gameStartMillis),
    durationMs: nullableNumber(info.gameLengthMillis) ?? undefined,
    agent: self.agent,
    agentImage: self.agentImage,
    kills: self.kills,
    deaths: self.deaths,
    assists: self.assists,
    acs: self.acs,
    performanceScore: self.performanceScore ?? null,
    headshotPct: self.headshotPct,
    result: gauntletMode
      ? tournamentStatus === 'winner'
        ? 'WIN'
        : tournamentStatus === 'eliminated'
          ? 'LOSS'
          : 'UNKNOWN'
      : !completed
        ? 'UNKNOWN'
        : own?.won === true
          ? 'WIN'
          : own && rivals.some((t) => t.won === true)
            ? 'LOSS'
            : own && other && own.roundsWon === other.roundsWon
              ? 'DRAW'
              : 'UNKNOWN',
    score:
      !gauntletMode &&
      own &&
      other &&
      typeof own.roundsWon === 'number' &&
      typeof other.roundsWon === 'number'
        ? `${own.roundsWon} - ${other.roundsWon}`
        : '-',
    teamId: text(player.teamId) || undefined,
    teams: teams.map((t) => ({
      id: text(t.teamId),
      roundsWon: nullableNumber(t.roundsWon),
      won: t.won === true,
    })),
    players,
    ...(knownSubjects.has(officialMvp) ? { mvpSubject: officialMvp } : {}),
    ...(teamMvps.length ? { teamMvpSubjects: teamMvps } : {}),
    analysis,
    rounds: roundResults.map((round, index) => ({
      number:
        typeof round.roundNum === 'number' &&
        Number.isInteger(round.roundNum) &&
        round.roundNum >= 0
          ? round.roundNum + 1
          : index + 1,
      winningTeam: text(round.winningTeam),
      outcome: roundOutcome(round),
    })),
    duels: [...duels.entries()]
      .map(([subject, duel]) => ({
        subject,
        name: byId.get(subject)?.name ?? 'Player',
        agentImage: byId.get(subject)?.agentImage,
        ...duel,
      }))
      .sort((a, b) => b.kills + b.deaths - (a.kills + a.deaths)),
  };
}
export function remainingSeconds(expiresAt: number, now = Date.now(), clockOffsetMs = 0): number {
  return Math.max(0, Math.ceil((expiresAt - now - clockOffsetMs) / 1000));
}
export function countdown(expiresAt: number, now = Date.now(), clockOffsetMs = 0): string {
  const seconds = remainingSeconds(expiresAt, now, clockOffsetMs);
  if (!seconds) return 'Refresh available';
  const h = Math.floor(seconds / 3600),
    m = Math.floor((seconds % 3600) / 60),
    s = seconds % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
export function historyEntry(accountId: string, store: Store): HistoryEntry {
  const key = `${Math.round(store.dailyExpiresAt / 60000)}:${store.daily
    .map((o) => o.id)
    .sort()
    .join(',')}`;
  return {
    id: key,
    accountId,
    observedAt: store.fetchedAt,
    expiresAt: store.dailyExpiresAt,
    offers: store.daily,
  };
}
export function wishlistHits(store: Store, wishlist: string[]): StoreOffer[] {
  const wanted = new Set(wishlist);
  return [...store.daily, ...(store.nightMarket?.offers ?? [])].filter((offer) =>
    wanted.has(offer.item.canonicalId),
  );
}
