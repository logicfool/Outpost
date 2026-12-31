import type { Account, Loadout, MatchSummary, Ranked } from './types';

export interface PublicProfilePrivacy {
  rank: boolean;
  season: boolean;
  peak: boolean;
  level: boolean;
  matches: boolean;
  collection: boolean;
}
export const DEFAULT_PUBLIC_PROFILE_PRIVACY: PublicProfilePrivacy = {
  rank: true,
  season: true,
  peak: true,
  level: true,
  matches: false,
  collection: false,
};
export interface PublicProfileInput {
  account: Pick<Account, 'gameName' | 'tagLine' | 'region'>;
  rank?: Ranked;
  level?: number;
  matches?: MatchSummary[];
  loadout?: Loadout;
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
  if (privacy.collection && input.loadout?.guns.length)
    stats.collection = `${input.loadout.guns.length} equipped weapon looks`;
  return {
    format: 'outpost-public-profile' as const,
    version: 1 as const,
    updatedAt: Date.now(),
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
  };
}
