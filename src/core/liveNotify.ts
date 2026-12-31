import type { MatchProgress } from './matchTypes';
import type { LiveGame } from './types';

export interface LiveNotifyView {
  key: string;
  title: string;
  subtitle?: string;
  score?: { ally: number; enemy: number };
  agentName?: string;
  agentImage?: string;
  timerEndAt?: number;
  timerStartAt?: number;
  active: boolean;
}


/** Presentation state for the live-match platform notifier (Dynamic Island / ongoing notification). */
export function liveNotifyView(
  game?: LiveGame,
  mapName?: string,
  liveProgress?: MatchProgress,
): LiveNotifyView | undefined {
  if (!game?.matchId || (game.state !== 'in_game' && game.state !== 'agent_select')) return;
  const progress = liveProgress ?? game.progress,
    score =
      typeof progress?.allyScore === 'number' && typeof progress.enemyScore === 'number'
        ? { ally: progress.allyScore, enemy: progress.enemyScore }
        : undefined,
    where = game.state === 'agent_select' ? 'Agent select' : mapName || game.map || 'Live match';
  const round = progress?.roundNumber;
  const context =
    typeof round === 'number' && round >= 1 ? `${where} · Round ${round}` : where;
  const title = score ? `${score.ally} — ${score.enemy}` : where,
    subtitle = score
      ? context
      : game.state === 'agent_select'
        ? 'Waiting for agent locks'
        : 'Waiting for live score';
  const self = game.players?.find((player) => player.self),
    agentName = self?.agent && self.agent !== 'Not selected' ? self.agent : undefined,
    timerEndAt =
      game.state === 'agent_select' && game.phaseEndAt && game.phaseEndAt > Date.now()
        ? game.phaseEndAt
        : undefined,
    timerStartAt =
      game.state === 'in_game' && game.startedAt && game.startedAt <= Date.now()
        ? game.startedAt
        : undefined;
  return {
    key: [
      game.matchId,
      game.state,
      score?.ally ?? '-',
      score?.enemy ?? '-',
      round ?? '-',
      where,
      agentName ?? '-',
      timerEndAt ?? '-',
      timerStartAt ?? '-',
    ].join('|'),
    title,
    subtitle,
    score,
    ...(agentName ? { agentName } : {}),
    ...(self?.agentImage ? { agentImage: self.agentImage } : {}),
    ...(timerEndAt ? { timerEndAt } : {}),
    ...(timerStartAt ? { timerStartAt } : {}),
    active: true,
  };
}
