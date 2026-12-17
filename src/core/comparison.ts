import type { PerformanceSummary } from './performance';

export interface ComparisonMetric {
  key: 'winRate' | 'kd' | 'kda' | 'acs' | 'headshotPct';
  label: string;
  you?: number;
  opponent?: number;
  percent?: boolean;
  digits: number;
  better: 'you' | 'opponent' | 'tie' | 'unknown';
}

const present = (value: number | null | undefined) =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined;

function metric(
  key: ComparisonMetric['key'],
  label: string,
  you: number | null | undefined,
  opponent: number | null | undefined,
  digits: number,
  percent = false,
): ComparisonMetric {
  const a = present(you),
    b = present(opponent);
  return {
    key,
    label,
    ...(a !== undefined ? { you: a } : {}),
    ...(b !== undefined ? { opponent: b } : {}),
    ...(percent ? { percent: true } : {}),
    digits,
    better:
      a === undefined || b === undefined
        ? 'unknown'
        : Math.abs(a - b) < 1 / 10 ** digits
          ? 'tie'
          : a > b
            ? 'you'
            : 'opponent',
  };
}

export function comparisonMetrics(
  you: PerformanceSummary,
  opponent: PerformanceSummary,
): ComparisonMetric[] {
  return [
    metric(
      'winRate',
      'Win rate',
      you.games ? you.winRate : undefined,
      opponent.games ? opponent.winRate : undefined,
      0,
      true,
    ),
    metric('kd', 'K/D', you.kd, opponent.kd, 2),
    metric('kda', 'KDA', you.kda, opponent.kda, 2),
    metric('acs', 'Average score', you.acs, opponent.acs, 0),
    metric('headshotPct', 'Headshot rate', you.headshotPct, opponent.headshotPct, 1, true),
  ];
}

export function comparisonValue(row: ComparisonMetric, side: 'you' | 'opponent'): string {
  const value = side === 'you' ? row.you : row.opponent;
  if (value === undefined) return '-';
  return `${value.toFixed(row.digits)}${row.percent ? '%' : ''}`;
}
