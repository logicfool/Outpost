import type { MatchDetail, MatchSummary } from './types';

const RECENT_MS = 12 * 3600000,
  SESSION_GAP_MS = 150 * 60000;

export interface SessionRecap {
  games: number;
  wins: number;
  losses: number;
  draws: number;
  rrDelta: number;
  rrGames: number;
  kills: number;
  deaths: number;
  assists: number;
  kd: number | null;
  acs: number | null;
  headshotPct: number | null;
  startedAt: number;
  endedAt: number;
}

const numeric = (value: number | null | undefined) =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined;

/** Groups the latest contiguous run of matches; a gap over 2.5 hours starts a new session. */
export function sessionRecap(
  rows: readonly { summary: MatchSummary; detail?: MatchDetail }[],
  now = Date.now(),
): SessionRecap | undefined {
  const sorted = rows
    .filter((row) => row.summary.startedAt > 0 && row.summary.startedAt <= now + 60000)
    .sort((a, b) => b.summary.startedAt - a.summary.startedAt);
  const latest = sorted[0];
  if (!latest || now - latest.summary.startedAt > RECENT_MS) return undefined;
  const session = [latest];
  for (const row of sorted.slice(1)) {
    const previous = session[session.length - 1]!;
    if (previous.summary.startedAt - row.summary.startedAt > SESSION_GAP_MS) break;
    session.push(row);
  }
  let wins = 0,
    losses = 0,
    draws = 0,
    rrDelta = 0,
    rrGames = 0,
    kills = 0,
    deaths = 0,
    assists = 0,
    acsTotal = 0,
    acsGames = 0,
    hsTotal = 0,
    hsGames = 0;
  for (const { summary, detail } of session) {
    const source = detail ?? summary.preview;
    if (source?.result === 'WIN') wins++;
    else if (source?.result === 'LOSS') losses++;
    else if (source?.result === 'DRAW') draws++;
    if (typeof summary.rrChange === 'number') {
      rrDelta += summary.rrChange;
      rrGames++;
    }
    kills += numeric(source?.kills) ?? 0;
    deaths += numeric(source?.deaths) ?? 0;
    assists += numeric(source?.assists) ?? 0;
    const acs = numeric(detail?.acs),
      headshot = numeric(detail?.headshotPct);
    if (acs !== undefined) {
      acsTotal += acs;
      acsGames++;
    }
    if (headshot !== undefined) {
      hsTotal += headshot;
      hsGames++;
    }
  }
  return {
    games: session.length,
    wins,
    losses,
    draws,
    rrDelta,
    rrGames,
    kills,
    deaths,
    assists,
    kd: deaths ? Math.round((kills / deaths) * 100) / 100 : kills ? null : 0,
    acs: acsGames ? Math.round(acsTotal / acsGames) : null,
    headshotPct: hsGames ? Math.round((hsTotal / hsGames) * 10) / 10 : null,
    startedAt: session[session.length - 1]!.summary.startedAt,
    endedAt: latest.summary.startedAt,
  };
}
