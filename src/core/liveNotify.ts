import type { LiveGame } from './types';

export interface LiveNotifyView {
  key: string;
  title: string;
  subtitle?: string;
  score?: { ally: number; enemy: number };
  share: number;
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
    subtitle = score ? context : undefined;
  const share = score ? score.ally / Math.max(1, score.ally + score.enemy) : 0.5;
  return {
    key: [game.matchId, game.state, score?.ally ?? '-', score?.enemy ?? '-'].join('|'),
    title,
    subtitle,
    score,
    share,
    active: true,
  };
}
