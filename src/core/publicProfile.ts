import type { PremierOverview } from './premier';
import type { Account, Catalog, CatalogItem, HistoryEntry, Loadout, MatchSummary, Ranked, Store } from './types';
import { collectionValue } from './collectionValue';

export interface PublicProfilePrivacy {
  rank: boolean;
  season: boolean;
  peak: boolean;
  level: boolean;
  matches: boolean;
  collection: boolean;
  premier: boolean;
}
export const DEFAULT_PUBLIC_PROFILE_PRIVACY: PublicProfilePrivacy = {
  rank: true,
  season: true,
  peak: true,
  level: true,
  matches: false,
  collection: false,
  premier: false,
};
export interface PublicProfileInput {
  account: Pick<Account, 'gameName' | 'tagLine' | 'region'>;
  rank?: Ranked;
  level?: number;
  matches?: MatchSummary[];
  loadout?: Loadout;
  collectionItems?: CatalogItem[];
  catalog?: Catalog;
  store?: Store;
  history?: HistoryEntry[];
  premier?: PremierOverview;
}
const clean = (value: unknown, max = 80): string | undefined =>
  typeof value === 'string' && value.trim() ? value.trim().replace(/[\r\n\t]+/g, ' ').slice(0, max) : undefined;
const percent = (wins: number, games: number) =>
  games > 0 ? `${Math.round((wins / games) * 100)}%` : undefined;

/** Builds only the public fields explicitly enabled by the player. */
export function buildPublicProfile(input: PublicProfileInput, privacy: PublicProfilePrivacy) {
  const rank = privacy.rank ? input.rank : undefined,
    stats: Record<string, string> = {};
  if (privacy.season && rank?.games != null && rank.wins != null) {
    const rate = percent(rank.wins, rank.games);
    if (rate) stats.winRate = rate;
    stats.seasonRecord = `${rank.wins}W · ${Math.max(0, rank.games - rank.wins)}L`;
  }
  if (privacy.peak && rank?.peak?.name) stats.peak = rank.peak.name;
  if (privacy.level && typeof input.level === 'number' && input.level > 0)
    stats.level = String(Math.floor(input.level));
  if (privacy.matches && input.matches?.length) {
    const recent = input.matches.slice(0, 10),
      decided = recent.filter((match) => match.preview?.result === 'WIN' || match.preview?.result === 'LOSS'),
      wins = decided.filter((match) => match.preview?.result === 'WIN').length;
    if (decided.length) stats.matches = `${wins}/${decided.length} recent wins`;
  }
  const recentMatches =
    privacy.matches && input.matches?.length
      ? input.matches.slice(0, 5).map((match) => ({
          map: clean(match.map, 40) ?? '',
          queue: clean(match.queue, 30) ?? '',
          result: match.preview?.result === 'WIN' || match.preview?.result === 'LOSS' || match.preview?.result === 'DRAW' ? match.preview.result : 'UNKNOWN',
          score: clean(match.preview?.score, 20) ?? '',
          agent: clean(match.preview?.agent, 40) ?? '',
          kda:
            match.preview?.kills != null && match.preview?.deaths != null && match.preview?.assists != null
              ? `${match.preview.kills}/${match.preview.deaths}/${match.preview.assists}`
              : '',
          startedAt: match.startedAt,
        }))
      : undefined;
  const equipped =
    privacy.collection && input.loadout?.guns.length
      ? input.loadout.guns.slice(0, 14).map((gun) => ({
          weapon: clean(gun.weapon, 40) ?? '',
          skin: clean(gun.skin.name, 70) ?? '',
        }))
      : undefined;
  const ownedReport =
    privacy.collection && input.collectionItems?.length
      ? collectionValue(input.collectionItems, input.store, input.history ?? [], input.catalog)
      : undefined;
  const topOwned = ownedReport
    ? [...ownedReport.items]
        .sort((a, b) => (b.vp ?? -1) - (a.vp ?? -1) || a.item.name.localeCompare(b.item.name))
        .slice(0, 24)
        .map((entry) => ({
          skin: clean(entry.item.name, 70) ?? '',
          weapon: clean(entry.item.weapon, 40) ?? '',
          value: entry.vp ? `${entry.vp} VP` : entry.source ?? '',
        }))
    : undefined;
  if (ownedReport?.owned)
    stats.collection = `${ownedReport.owned} weapon skins${ownedReport.value ? ` · about ${ownedReport.value} VP` : ''}`;
  else if (equipped?.length) stats.collection = `${input.loadout!.guns.length} equipped weapon looks`;
  const premier =
    privacy.premier && input.premier?.season
      ? {
          team: [clean(input.premier.name, 60), clean(input.premier.tag, 12) ? `#${clean(input.premier.tag, 12)}` : '']
            .filter(Boolean)
            .join(' '),
          division: clean(input.premier.season.division?.toString(), 8) ?? '',
          conference: clean(input.premier.season.conference, 60) ?? '',
          points: Math.max(0, Math.round(input.premier.season.points)),
          record: `${input.premier.season.wins}W · ${Math.max(0, input.premier.season.gamesPlayed - input.premier.season.wins)}L`,
        }
      : undefined;
  return {
    format: 'outpost-public-profile' as const,
    version: 1 as const,
    updatedAt: Date.now(),
    visibility: { ...privacy },
    identity: {
      gameName: clean(input.account.gameName, 60) ?? 'VALORANT player',
      tagLine: clean(input.account.tagLine, 20) ?? '',
      region: clean(input.account.region?.toUpperCase(), 8) ?? '',
    },
    ...(rank
      ? {
          rank: {
            name: clean(rank.name, 40) ?? '',
            rr: typeof rank.rr === 'number' ? Math.max(0, Math.round(rank.rr)) : null,
            image: clean(rank.image, 900) ?? '',
          },
        }
      : {}),
    stats,
    ...(recentMatches?.length ? { matches: recentMatches } : {}),
    ...(equipped?.length || topOwned?.length
      ? { collection: { ...(equipped?.length ? { equipped } : {}), ...(topOwned?.length ? { owned: topOwned } : {}) } }
      : {}),
    ...(premier ? { premier } : {}),
  };
}

/** Recreates visibility toggles from a published payload when managing it on another device. */
export function inferPublicProfilePrivacy(payload: any): PublicProfilePrivacy {
  const visibility = payload?.visibility && typeof payload.visibility === 'object' ? payload.visibility : undefined;
  if (visibility)
    return Object.fromEntries(
      Object.keys(DEFAULT_PUBLIC_PROFILE_PRIVACY).map((key) => [
        key,
        visibility[key] === true,
      ]),
    ) as unknown as PublicProfilePrivacy;
  const stats = payload?.stats && typeof payload.stats === 'object' ? payload.stats : {};
  return {
    rank: !!payload?.rank,
    season: !!(stats.winRate || stats.seasonRecord),
    peak: !!stats.peak,
    level: !!stats.level,
    matches: Array.isArray(payload?.matches) && payload.matches.length > 0,
    collection: !!payload?.collection,
    premier: !!payload?.premier,
  };
}
