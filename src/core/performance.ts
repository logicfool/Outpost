import type { MatchDetail, MatchSummary } from './types';

export interface AgentPerformance {
  agent: string;
  image?: string;
  games: number;
  wins: number;
  kills: number;
  deaths: number;
  assists: number;
}
export interface WeaponPerformance {
  id: string;
  name: string;
  image?: string;
  kills: number;
}
export interface PerformanceSummary {
  games: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: number;
  kd: number | null;
  kda: number | null;
  acs: number | null;
  headshotPct: number | null;
  form: ('WIN' | 'LOSS' | 'DRAW' | 'UNKNOWN')[];
  agents: AgentPerformance[];
  weapons: WeaponPerformance[];
}

const numeric = (value: number | null | undefined) =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined;

/** Aggregates only data returned by Riot; unavailable match fields are excluded rather than zero-filled. */
export function performanceSummary(
  rows: readonly { summary: MatchSummary; detail?: MatchDetail }[],
  subject: string,
): PerformanceSummary {
  const agents = new Map<string, AgentPerformance>(),
    weapons = new Map<string, WeaponPerformance>(),
    form: PerformanceSummary['form'] = [];
  let games = 0,
    wins = 0,
    losses = 0,
    draws = 0,
    kills = 0,
    deaths = 0,
    assists = 0,
    combatGames = 0,
    acsTotal = 0,
    acsGames = 0,
    headshotTotal = 0,
    headshotGames = 0;
  const ordered = [...rows].sort(
    (a, b) => b.summary.startedAt - a.summary.startedAt || a.summary.id.localeCompare(b.summary.id),
  );
  for (const row of ordered) {
    const detail = row.detail,
      source = detail ?? row.summary.preview;
    if (!source) continue;
    const result = source.result ?? 'UNKNOWN',
      agent = source.agent ?? 'Unknown agent';
    games++;
    if (result === 'WIN') wins++;
    else if (result === 'LOSS') losses++;
    else if (result === 'DRAW') draws++;
    form.push(result);

    const k = numeric(source.kills),
      d = numeric(source.deaths),
      a = numeric(source.assists);
    if (k !== undefined && d !== undefined && a !== undefined) {
      kills += k;
      deaths += d;
      assists += a;
      combatGames++;
    }
    const current = agents.get(agent) ?? {
      agent,
      image: source.agentImage,
      games: 0,
      wins: 0,
      kills: 0,
      deaths: 0,
      assists: 0,
    };
    current.games++;
    if (result === 'WIN') current.wins++;
    current.kills += k ?? 0;
    current.deaths += d ?? 0;
    current.assists += a ?? 0;
    current.image ??= source.agentImage;
    agents.set(agent, current);

    const acs = detail ? numeric(detail.acs) : undefined;
    if (acs !== undefined) {
      acsTotal += acs;
      acsGames++;
    }
    const headshot = detail ? numeric(detail.headshotPct) : undefined;
    if (headshot !== undefined) {
      headshotTotal += headshot;
      headshotGames++;
    }
    for (const event of detail?.analysis?.events ?? []) {
      if (event.kind !== 'kill' || event.actor !== subject) continue;
      const id = event.weaponId ?? event.weaponName ?? 'unknown';
      if (!id || id === 'unknown') continue;
      const weapon = weapons.get(id) ?? {
        id,
        name: event.weaponName ?? 'Unknown weapon',
        image: event.weaponImage,
        kills: 0,
      };
      weapon.kills++;
      weapon.image ??= event.weaponImage;
      weapons.set(id, weapon);
    }
  }
  return {
    games,
    wins,
    losses,
    draws,
    winRate: games ? (wins * 100) / games : 0,
    kd: combatGames ? kills / Math.max(1, deaths) : null,
    kda: combatGames ? (kills + assists) / Math.max(1, deaths) : null,
    acs: acsGames ? acsTotal / acsGames : null,
    headshotPct: headshotGames ? headshotTotal / headshotGames : null,
    form: form.slice(0, 8),
    agents: [...agents.values()]
      .sort(
        (a, b) =>
          b.games - a.games ||
          b.wins - a.wins ||
          b.kills - a.kills ||
          a.agent.localeCompare(b.agent),
      )
      .slice(0, 4),
    weapons: [...weapons.values()]
      .sort((a, b) => b.kills - a.kills || a.name.localeCompare(b.name))
      .slice(0, 4),
  };
}
