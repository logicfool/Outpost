import type { Catalog, Progression } from './types';
import { missionBoard } from './missions';

const DAY_MS = 86400000;

export interface BattlePassPlan {
  totalLevels: number;
  remainingXp: number;
  daysRemaining?: number;
  xpPerDay?: number;
  missionXp: number;
  activeMissionXp: number;
  upcomingMissionXp: number;
  xpPerDayAfterMissions?: number;
  complete: boolean;
  missionsCoverRest: boolean;
}

/** Estimates the remaining Battle Pass pace using only the contract and mission schedule published in the catalog. */
export function battlePassPlan(
  progression: Progression,
  catalog: Catalog,
  now = Date.now(),
): BattlePassPlan | undefined {
  const pass = progression.contracts.find((contract) => contract.currentBattlepass);
  if (!pass) return undefined;
  const definition = catalog.contracts[pass.id],
    levels = definition?.levels ?? [],
    totalLevels = levels.length;
  const grossRemaining = levels
    .slice(Math.max(0, pass.level))
    .reduce((sum, level) => sum + Math.max(0, level.xp), 0);
  const remainingXp = Math.max(
    0,
    totalLevels && pass.level >= totalLevels ? 0 : grossRemaining - Math.max(0, pass.xp),
  );
  const season = catalog.currentSeasonId ? catalog.seasons?.[catalog.currentSeasonId] : undefined,
    daysRemaining = season?.endsAt ? Math.max(0, (season.endsAt - now) / DAY_MS) : undefined;
  const board = missionBoard(progression.missions, progression, catalog, now),
    activeMissionXp = board.active
      .filter((mission) => !mission.complete)
      .reduce((sum, mission) => sum + (mission.xpGrant ?? 0), 0),
    upcomingMissionXp = board.upcoming.reduce(
      (sum, week) => sum + week.missions.reduce((weekSum, mission) => weekSum + mission.xpGrant, 0),
      0,
    ),
    missionXp = activeMissionXp + upcomingMissionXp;
  const afterMissions = Math.max(0, remainingXp - missionXp);
  return {
    totalLevels,
    remainingXp,
    ...(daysRemaining !== undefined ? { daysRemaining } : {}),
    ...(daysRemaining !== undefined && daysRemaining > 0
      ? {
          xpPerDay: Math.ceil(remainingXp / daysRemaining),
          xpPerDayAfterMissions: Math.ceil(afterMissions / daysRemaining),
        }
      : {}),
    missionXp,
    activeMissionXp,
    upcomingMissionXp,
    complete: totalLevels > 0 && pass.level >= totalLevels,
    missionsCoverRest: remainingXp > 0 && afterMissions === 0,
  };
}
