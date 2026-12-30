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

export interface RankTargetPlan {
  targetTier: number;
  targetName: string;
  targetImage?: string;
  rrRemaining: number;
  sampleSize: number;
  averageWinChange?: number;
  averageLossChange?: number;
  estimatedMatches?: number;
  bestCaseMatches?: number;
  winRates: { rate: number; expectedChange: number; estimatedMatches?: number }[];
}

function competitiveChanges(matches: readonly MatchSummary[]) {
  return matches
    .filter(
      (match) =>
        match.queue === 'competitive' &&
        typeof match.rrChange === 'number' &&
        Number.isFinite(match.rrChange),
    )
    .sort((a, b) => b.startedAt - a.startedAt)
    .slice(0, 20)
    .map((match) => match.rrChange!);
}

/** RR distance to a target tier, using leaderboard thresholds for Immortal/Radiant when available. */
export function targetRrRemaining(
  rank: Ranked,
  targetTier: number,
  thresholds?: Record<number, { rankedRatingThreshold: number }>,
): number | undefined {
  if (
    rank.tier === null ||
    rank.rr === null ||
    rank.tier < 3 ||
    rank.tier > 27 ||
    targetTier < 4 ||
    targetTier > 27
  )
    return undefined;
  const currentAbsolute =
    rank.tier < 24
      ? -((24 - rank.tier - 1) * 100 + Math.max(0, 100 - rank.rr))
      : rank.rr;
  const targetAbsolute =
    targetTier < 24
      ? -((24 - targetTier) * 100)
      : targetTier === 24
        ? 0
        : (thresholds?.[targetTier]?.rankedRatingThreshold ?? (targetTier - 24) * 100);
  return Math.max(0, Math.ceil(targetAbsolute - currentAbsolute));
}

/** Projects a chosen target rank from observed win/loss RR magnitudes without inventing missing trends. */
export function rankTargetPlan(
  rank: Ranked,
  matches: readonly MatchSummary[],
  tiers: Record<string, { name: string; image?: string }>,
  targetTier: number,
  thresholds?: Record<number, { rankedRatingThreshold: number }>,
): RankTargetPlan | undefined {
  const target = tiers[String(targetTier)],
    rrRemaining = targetRrRemaining(rank, targetTier, thresholds);
  if (!target || rrRemaining === undefined) return undefined;
  const changes = competitiveChanges(matches),
    wins = changes.filter((change) => change > 0),
    losses = changes.filter((change) => change < 0).map((change) => Math.abs(change)),
    average = (values: number[]) =>
      values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : undefined,
    averageWinChange = average(wins),
    averageLossChange = average(losses),
    bestWin = wins.length ? Math.max(...wins) : undefined,
    netAverage = average(changes);
  return {
    targetTier,
    targetName: target.name,
    ...(target.image ? { targetImage: target.image } : {}),
    rrRemaining,
    sampleSize: changes.length,
    ...(averageWinChange !== undefined ? { averageWinChange } : {}),
    ...(averageLossChange !== undefined ? { averageLossChange } : {}),
    ...(netAverage !== undefined && netAverage > 0
      ? { estimatedMatches: Math.max(1, Math.ceil(rrRemaining / netAverage)) }
      : {}),
    ...(bestWin !== undefined && bestWin > 0
      ? { bestCaseMatches: Math.max(1, Math.ceil(rrRemaining / bestWin)) }
      : {}),
    winRates: [45, 50, 55, 60, 65].map((rate) => {
      const expectedChange =
        averageWinChange !== undefined && averageLossChange !== undefined
          ? (rate / 100) * averageWinChange - (1 - rate / 100) * averageLossChange
          : NaN;
      return {
        rate,
        expectedChange,
        ...(Number.isFinite(expectedChange) && expectedChange > 0
          ? { estimatedMatches: Math.max(1, Math.ceil(rrRemaining / expectedChange)) }
          : {}),
      };
    }),
  };
}
