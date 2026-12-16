import type { MatchSummary, Ranked } from './types';

export interface RankUpPlan {
  currentTier: number;
  nextTier: number;
  nextName: string;
  nextImage?: string;
  rrRemaining: number;
  sampleSize: number;
  averageChange?: number;
  estimatedMatches?: number;
  bestCaseMatches?: number;
}

/** Estimates next-tier pace from reported competitive RR changes without inventing a positive trend. */
export function rankUpPlan(
  rank: Ranked,
  matches: readonly MatchSummary[],
  tiers: Record<string, { name: string; image?: string }>,
): RankUpPlan | undefined {
  if (rank.tier === null || rank.rr === null || rank.rr < 0 || rank.rr >= 100) return undefined;
  const nextTier = rank.tier + 1,
    next = tiers[String(nextTier)];
  if (!next) return undefined;
  const changes = matches
    .filter(
      (match) =>
        match.queue === 'competitive' &&
        typeof match.rrChange === 'number' &&
        Number.isFinite(match.rrChange),
    )
    .sort((a, b) => b.startedAt - a.startedAt)
    .slice(0, 10)
    .map((match) => match.rrChange!);
  const sampleSize = changes.length,
    total = changes.reduce((sum, change) => sum + change, 0),
    averageChange = sampleSize ? total / sampleSize : undefined,
    bestChange = changes.length ? Math.max(...changes) : undefined,
    rrRemaining = Math.max(0, 100 - rank.rr);
  return {
    currentTier: rank.tier,
    nextTier,
    nextName: next.name,
    ...(next.image ? { nextImage: next.image } : {}),
    rrRemaining,
    sampleSize,
    ...(averageChange !== undefined ? { averageChange } : {}),
    ...(averageChange !== undefined && averageChange > 0
      ? { estimatedMatches: Math.ceil(rrRemaining / averageChange) }
      : {}),
    ...(bestChange !== undefined && bestChange > 0
      ? { bestCaseMatches: Math.ceil(rrRemaining / bestChange) }
      : {}),
  };
}
