import type { Catalog, CatalogItem } from './types';
import { tierMeta } from './rank';
import { array, number, object, text, uuid } from './validation';

export interface LeaderboardEntry {
  subject: string;
  gameName: string;
  tagLine: string;
  leaderboardRank: number;
  rankedRating: number;
  wins: number;
  competitiveTier: number;
  tierName: string;
  tierImage?: string;
  card?: CatalogItem;
  title?: CatalogItem;
  banned: boolean;
  anonymized: boolean;
}

export interface LeaderboardTierDetail {
  rankedRatingThreshold: number;
  startingPage?: number;
  startingIndex?: number;
}
export interface Leaderboard {
  seasonId: string;
  totalPlayers: number;
  startIndex: number;
  query?: string;
  entries: LeaderboardEntry[];
  immortalStartingPage?: number;
  immortalStartingIndex?: number;
  topTierRRThreshold?: number;
  tierDetails?: Record<number, LeaderboardTierDetail>;
}

/** Normalizes Riot's competitive leaderboard while preserving anonymous and banned states explicitly. */
export function normalizeLeaderboard(raw: unknown, catalog: Catalog): Leaderboard {
  const root = object(raw),
    entries = array(root.Players).map(object);
  return {
    seasonId: uuid(text(root.SeasonID)),
    totalPlayers: number(root.totalPlayers, entries.length),
    startIndex: number(root.startIndex, 0),
    ...(text(root.query) ? { query: text(root.query) } : {}),
    ...(root.immortalStartingPage !== undefined
      ? { immortalStartingPage: number(root.immortalStartingPage) }
      : {}),
    ...(root.immortalStartingIndex !== undefined
      ? { immortalStartingIndex: number(root.immortalStartingIndex) }
      : {}),
    ...(root.topTierRRThreshold !== undefined
      ? { topTierRRThreshold: number(root.topTierRRThreshold) }
      : {}),
    ...(root.tierDetails && typeof root.tierDetails === 'object' && !Array.isArray(root.tierDetails)
      ? {
          tierDetails: Object.fromEntries(
            Object.entries(object(root.tierDetails)).flatMap(([tier, value]) => {
              const detail = object(value),
                numericTier = Number(tier),
                threshold = number(detail.rankedRatingThreshold, NaN);
              return Number.isInteger(numericTier) && Number.isFinite(threshold)
                ? [
                    [
                      numericTier,
                      {
                        rankedRatingThreshold: threshold,
                        ...(detail.startingPage !== undefined
                          ? { startingPage: number(detail.startingPage) }
                          : {}),
                        ...(detail.startingIndex !== undefined
                          ? { startingIndex: number(detail.startingIndex) }
                          : {}),
                      },
                    ],
                  ]
                : [];
            }),
          ),
        }
      : {}),
    entries: entries.map((player) => {
      const tier = number(player.competitiveTier, 0),
        meta = tierMeta(catalog, tier),
        cardId = text(player.PlayerCardID).toLowerCase(),
        titleId = text(player.TitleID).toLowerCase(),
        anonymized = player.IsAnonymized === true;
      return {
        subject: uuid(text(player.puuid)),
        gameName: anonymized ? '' : text(player.gameName),
        tagLine: anonymized ? '' : text(player.tagLine),
        leaderboardRank: number(player.leaderboardRank),
        rankedRating: number(player.rankedRating),
        wins: number(player.numberOfWins),
        competitiveTier: tier,
        tierName: meta.name,
        ...(meta.image ? { tierImage: meta.image } : {}),
        ...(cardId && catalog.items[cardId] ? { card: catalog.items[cardId] } : {}),
        ...(titleId && catalog.items[titleId] ? { title: catalog.items[titleId] } : {}),
        banned: player.IsBanned === true,
        anonymized,
      };
    }),
  };
}
