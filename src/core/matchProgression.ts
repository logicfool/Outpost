import type { AccountXpMatch, ContractDefinition } from './types';
import { queueKey } from './queues';

export interface BattlePassMatchProgress {
  startTotal: number;
  endTotal: number;
  startLevel: number;
  endLevel: number;
  levelUps: number;
  xpApplied: number;
  completeBeforeMatch: boolean;
  completionUncertain: boolean;
}

const cumulative = (levels: readonly { xp: number }[], count: number) =>
  levels.slice(0, Math.max(0, count)).reduce((sum, level) => sum + Math.max(0, level.xp), 0);

export function contractLevelForTotal(
  definition: Pick<ContractDefinition, 'levels'> | undefined,
  total: number,
): number {
  let level = 0,
    required = 0;
  for (const row of definition?.levels ?? []) {
    const xp = Math.max(0, row.xp);
    if (total < required + xp) break;
    required += xp;
    level++;
  }
  return level;
}

/** Reconstructs pass progress backwards from Riot's exact current contract total and exact per-match account XP. */
export function battlePassMatchProgress(
  contract: { totalProgression?: number } | undefined,
  definition: Pick<ContractDefinition, 'levels'> | undefined,
  history: readonly AccountXpMatch[] | undefined,
  matchId: string,
): BattlePassMatchProgress | undefined {
  const total = contract?.totalProgression,
    id = matchId.toLowerCase();
  if (total === undefined || !history?.length) return undefined;
  let endTotal = total;
  for (const entry of history) {
    if (entry.id === id) {
      const totalRequired = cumulative(definition?.levels ?? [], definition?.levels.length ?? 0),
        startTotal = Math.max(0, endTotal - Math.max(0, entry.xpDelta)),
        cappedAtEnd = totalRequired > 0 && endTotal >= totalRequired,
        completeBeforeMatch = cappedAtEnd && startTotal >= totalRequired,
        completionUncertain = cappedAtEnd && startTotal < totalRequired;
      if (completionUncertain) {
        return {
          startTotal,
          endTotal,
          startLevel: contractLevelForTotal(definition, startTotal),
          endLevel: contractLevelForTotal(definition, endTotal),
          levelUps: 0,
          xpApplied: 0,
          completeBeforeMatch,
          completionUncertain,
        };
      }
      const startLevel = contractLevelForTotal(definition, startTotal),
        endLevel = contractLevelForTotal(definition, endTotal);
      return {
        startTotal,
        endTotal,
        startLevel,
        endLevel,
        levelUps: Math.max(0, endLevel - startLevel),
        xpApplied: Math.max(0, endTotal - startTotal),
        completeBeforeMatch,
        completionUncertain,
      };
    }
    endTotal = Math.max(0, endTotal - Math.max(0, entry.xpDelta));
  }
  return undefined;
}

/** Conservative checkpoint-charge rules published by Riot; modes without a documented rule return undefined. */
export function checkpointChargesForMatch(
  queue: string,
  roundsWon?: number,
): number | undefined {
  const key = queueKey(queue);
  if (key === 'deathmatch') return 0;
  if (['spikerush', 'ggteam', 'hurm'].includes(key)) return 2;
  if (['competitive', 'unrated', 'premier', 'swiftplay', 'onefa', 'valaram', 'aros_replication'].includes(key))
    return Math.max(0, roundsWon ?? 0);
  return undefined;
}

export function missionXpFromSources(
  sources: readonly { id: string; amount: number }[] | undefined,
): number {
  return (sources ?? [])
    .filter((source) => source.id.toLowerCase().includes('mission'))
    .reduce((sum, source) => sum + Math.max(0, source.amount), 0);
}
