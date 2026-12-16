import { catalogItem } from './catalog';
import { mapMetadata } from './maps';
import type { Catalog, CatalogItem } from './types';
import { AppError, array, nullableNumber, object, text, uuid } from './validation';

export interface MapRatingMatch {
  id: string;
  agent?: CatalogItem;
  ratingBefore?: number;
  ratingAfter?: number;
  performance?: number;
  attackWinRatePct?: number;
  defenseWinRatePct?: number;
  outcome?: 'Win' | 'Lose' | 'Draw';
}
export interface MapRating {
  mapId: string;
  map: string;
  mapImage?: string;
  rating: number;
  performance?: number;
  winRatePct?: number;
  attackWinRatePct?: number;
  defenseWinRatePct?: number;
  totalGames: number;
  topAgents: CatalogItem[];
  bestMatch?: MapRatingMatch;
  recentMatches: MapRatingMatch[];
}

const finite = (value: unknown): number | undefined => {
  const n = nullableNumber(value);
  return n === null ? undefined : n;
};
const rating = (value: unknown): number | undefined => {
  const n = finite(value);
  return n !== undefined && n >= 0 && n <= 500 ? Math.round(n * 10) / 10 : undefined;
};
const percent = (value: unknown): number | undefined => {
  const n = finite(value);
  if (n === undefined) return;
  if (n >= 0 && n <= 1) return Math.round(n * 1000) / 10;
  if (n > 1 && n <= 100) return Math.round(n * 10) / 10;
};
const validUuid = (value: unknown): string | undefined => {
  try {
    return uuid(value);
  } catch {
    return;
  }
};
function match(raw: unknown, catalog: Catalog): MapRatingMatch | undefined {
  const row = object(raw),
    id = validUuid(row.matchId);
  if (!id) return;
  const outcome = text(row.outcome);
  return {
    id,
    agent: validUuid(row.agentId)
      ? catalogItem(catalog, validUuid(row.agentId)!, 'agent')
      : undefined,
    ratingBefore: rating(row.actIndexBefore),
    ratingAfter: rating(row.actIndexAfter),
    performance: finite(row.tempValueF),
    attackWinRatePct: percent(row.attackWinRate),
    defenseWinRatePct: percent(row.defenseWinRate),
    outcome: ['Win', 'Lose', 'Draw'].includes(outcome)
      ? (outcome as MapRatingMatch['outcome'])
      : undefined,
  };
}
export function normalizeMapRatings(
  raw: unknown,
  subject: string,
  seasonId: string,
  catalog: Catalog,
): MapRating[] {
  const root = object(raw);
  const returnedSubject = text(root.subject).toLowerCase();
  if (returnedSubject && returnedSubject !== subject.toLowerCase())
    throw new AppError('ACCOUNT_MISMATCH', 'Riot returned map ratings for a different account.');
  const returnedSeason = text(root.seasonId).toLowerCase();
  if (returnedSeason && returnedSeason !== seasonId.toLowerCase())
    throw new AppError('SCHEMA', 'Riot returned map ratings for a different act.');
  const rows = object(root.regionData);
  return Object.entries(rows)
    .map(([key, value]): MapRating | undefined => {
      const row = object(value),
        values = object(row.values),
        mapId = validUuid(row.regionId) ?? validUuid(key) ?? key;
      const score = rating(values.regionIndex);
      if (!mapId || score === undefined) return;
      const meta = mapMetadata(catalog, mapId);
      const matches = array(row.matchHistory)
        .map((entry) => match(entry, catalog))
        .filter((entry): entry is MapRatingMatch => !!entry)
        .slice(0, 20);
      return {
        mapId,
        map: meta?.name ?? `Map ${mapId.slice(0, 8)}`,
        mapImage: meta?.image,
        rating: score,
        performance: finite(values.tempValueF),
        winRatePct: percent(values.winRate),
        attackWinRatePct: percent(values.attackWinRate),
        defenseWinRatePct: percent(values.defenseWinRate),
        totalGames: Math.max(0, Math.floor(finite(values.totalGames) ?? 0)),
        topAgents: array(row.topAgents)
          .map((agent) => validUuid(object(agent).agentId))
          .filter((id): id is string => !!id)
          .slice(0, 4)
          .map((id) => catalogItem(catalog, id, 'agent')),
        bestMatch: match(row.bestMatch, catalog),
        recentMatches: matches,
      };
    })
    .filter((entry): entry is MapRating => !!entry)
    .sort(
      (a, b) => b.rating - a.rating || b.totalGames - a.totalGames || a.map.localeCompare(b.map),
    );
}
