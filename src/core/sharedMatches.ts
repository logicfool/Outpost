import type { MatchSummary } from './types';

/**
 * Matches both players appeared in, found by intersecting match ids. Match ids
 * are unique per game, so an id present in both histories is a shared game by
 * definition — no detail fetches are needed to confirm.
 */
export function intersectMatches(mine: MatchSummary[], theirs: MatchSummary[]): MatchSummary[] {
  if (!mine.length || !theirs.length) return [];
  const own = new Map(mine.map((match) => [match.id, match]));
  const seen = new Set<string>(),
    shared: MatchSummary[] = [];
  for (const their of theirs) {
    if (seen.has(their.id)) continue;
    const mineMatch = own.get(their.id);
    if (!mineMatch) continue;
    seen.add(their.id);
    shared.push({ ...their, ...mineMatch, id: their.id });
  }
  return shared.sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0));
}
