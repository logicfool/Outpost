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

const pair = (game: LiveGame) => {
  const ally = game.progress?.allyScore,
    enemy = game.progress?.enemyScore;
  return typeof ally === 'number' && typeof enemy === 'number' ? { ally, enemy } : undefined;
};

/** Presentation state for the live-match platform notifier (Dynamic Island / ongoing notification). */
export function liveNotifyView(game?: LiveGame, mapName?: string): LiveNotifyView | undefined {
  if (!game?.matchId || (game.state !== 'in_game' && game.state !== 'agent_select')) return;
  const score = pair(game),
    where = game.state === 'agent_select' ? 'Agent select' : mapName || 'Live match';
  const round = game.progress?.roundNumber;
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
