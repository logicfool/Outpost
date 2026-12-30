import type { MatchDetail, MatchSummary } from './types';
import type { MatchEvent } from './matchTypes';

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
export interface MapPerformance {
  map: string;
  image?: string;
  games: number;
  wins: number;
  kills: number;
  deaths: number;
}
export interface PerformanceMedals {
  mvps: number;
  topFrags: number;
  aces: number;
  firstBloods: number;
  clutches: number;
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
  adr: number | null;
  headshotPct: number | null;
  form: ('WIN' | 'LOSS' | 'DRAW' | 'UNKNOWN')[];
  agents: AgentPerformance[];
  weapons: WeaponPerformance[];
  maps: MapPerformance[];
  medals: PerformanceMedals;
}

const numeric = (value: number | null | undefined) =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined;

export interface PerformanceTrendPoint {
  id: string;
  result: 'WIN' | 'LOSS' | 'DRAW' | 'UNKNOWN';
  map: string;
  agent?: string;
  startedAt: number;
  acs: number;
  kd?: number;
  headshotPct?: number;
}
export interface PerformanceTrend {
  points: PerformanceTrendPoint[];
  averageAcs: number | null;
  acsDelta: number | null;
  wins: number;
  losses: number;
  draws: number;
}
/** Recent-match ACS series in chronological order; matches without detail combat data are excluded. */
export function performanceTrend(
  rows: readonly { summary: MatchSummary; detail?: MatchDetail }[],
  subject: string,
  limit = 10,
): PerformanceTrend {
  const points = [...rows]
    .sort(
      (a, b) =>
        b.summary.startedAt - a.summary.startedAt || a.summary.id.localeCompare(b.summary.id),
    )
    .map((row): PerformanceTrendPoint | undefined => {
      const detail = row.detail;
      if (!detail || typeof detail.acs !== 'number' || !Number.isFinite(detail.acs)) return;
      const me = detail.players?.find((player) => player.subject === subject),
        kills = typeof me?.kills === 'number' ? me.kills : undefined,
        deaths = typeof me?.deaths === 'number' ? me.deaths : undefined;
      return {
        id: row.summary.id,
        result: detail.result ?? row.summary.preview?.result ?? 'UNKNOWN',
        map: detail.map || row.summary.map,
        agent: detail.agent ?? row.summary.preview?.agent,
        startedAt: row.summary.startedAt,
        acs: detail.acs,
        kd: kills !== undefined && deaths !== undefined ? kills / Math.max(1, deaths) : undefined,
        headshotPct:
          typeof detail.headshotPct === 'number' && Number.isFinite(detail.headshotPct)
            ? detail.headshotPct
            : undefined,
      };
    })
    .filter((point): point is PerformanceTrendPoint => !!point)
    .slice(0, limit)
    .reverse();
  const average = (values: PerformanceTrendPoint[]) =>
      values.length ? values.reduce((sum, point) => sum + point.acs, 0) / values.length : null,
    averageAcs = average(points),
    midpoint = Math.floor(points.length / 2),
    first = average(points.slice(0, midpoint)),
    second = average(points.slice(midpoint));
  return {
    points,
    averageAcs: averageAcs === null ? null : Math.round(averageAcs),
    acsDelta:
      points.length >= 4 && first !== null && second !== null ? Math.round(second - first) : null,
    wins: points.filter((point) => point.result === 'WIN').length,
    losses: points.filter((point) => point.result === 'LOSS').length,
    draws: points.filter((point) => point.result === 'DRAW').length,
  };
}

/** Aggregates only data returned by Riot; unavailable match fields are excluded rather than zero-filled. */
export function performanceSummary(
  rows: readonly { summary: MatchSummary; detail?: MatchDetail }[],
  subject: string,
): PerformanceSummary {
  const agents = new Map<string, AgentPerformance>(),
    weapons = new Map<string, WeaponPerformance>(),
    maps = new Map<string, MapPerformance>(),
    medals: PerformanceMedals = { mvps: 0, topFrags: 0, aces: 0, firstBloods: 0, clutches: 0 },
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
    adrTotal = 0,
    adrGames = 0,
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

    const mapName = detail?.map || row.summary.map,
      mapImage = detail?.mapImage ?? row.summary.mapImage,
      map = maps.get(mapName) ?? {
        map: mapName,
        image: mapImage,
        games: 0,
        wins: 0,
        kills: 0,
        deaths: 0,
      };
    map.games++;
    if (result === 'WIN') map.wins++;
    map.kills += k ?? 0;
    map.deaths += d ?? 0;
    map.image ??= mapImage;
    maps.set(mapName, map);

    const acs = detail ? numeric(detail.acs) : undefined;
    if (acs !== undefined) {
      acsTotal += acs;
      acsGames++;
    }
    const adr = detail ? numeric((detail.players ?? []).find((player) => player.subject === subject)?.damagePerRound) : undefined;
    if (adr !== undefined) {
      adrTotal += adr;
      adrGames++;
    }
    const headshot = detail ? numeric(detail.headshotPct) : undefined;
    if (headshot !== undefined) {
      headshotTotal += headshot;
      headshotGames++;
    }
    if (detail) {
      const players = detail.players ?? [],
        me = players.find((player) => player.subject === subject),
        scoreOf = (player: { score: number | null; acs?: number | null; performanceScore?: number | null }) =>
          numeric(player.performanceScore ?? player.acs ?? player.score),
        scores = players.map(scoreOf).filter((v) => v !== undefined),
        killCounts = players.map((player) => numeric(player.kills)).filter((v) => v !== undefined);
      if (
        me !== undefined &&
        scoreOf(me) !== undefined &&
        scores.length > 1 &&
        scoreOf(me) === Math.max(...scores)
      )
        medals.mvps++;
      if (
        me?.kills !== null &&
        me?.kills !== undefined &&
        killCounts.length > 1 &&
        me.kills === Math.max(...killCounts)
      )
        medals.topFrags++;
      const firstKills = new Map<number, MatchEvent>(),
        aceVictims = new Map<number, Set<string>>();
      for (const event of detail.analysis?.events ?? []) {
        if (event.kind !== 'kill') continue;
        if (!firstKills.has(event.round)) firstKills.set(event.round, event);
        if (event.actor === subject && event.victim) {
          const victims = aceVictims.get(event.round) ?? new Set();
          victims.add(event.victim);
          aceVictims.set(event.round, victims);
        }
      }
      for (const event of firstKills.values()) if (event.actor === subject) medals.firstBloods++;
      for (const victims of aceVictims.values()) if (victims.size >= 5) medals.aces++;
      medals.clutches += matchAccolades(detail).get(subject)?.clutches ?? 0;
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
    adr: adrGames ? adrTotal / adrGames : null,
    headshotPct: headshotGames ? headshotTotal / headshotGames : null,
    form: form.slice(0, 8),
    agents: [...agents.values()].sort(
      (a, b) =>
        b.games - a.games || b.wins - a.wins || b.kills - a.kills || a.agent.localeCompare(b.agent),
    ),
    weapons: [...weapons.values()].sort(
      (a, b) => b.kills - a.kills || a.name.localeCompare(b.name),
    ),
    maps: [...maps.values()].sort(
      (a, b) =>
        b.games - a.games || b.wins - a.wins || b.kills - a.kills || a.map.localeCompare(b.map),
    ),
    medals,
  };
}

export interface MatchAccolades {
  mvp: boolean;
  topFrag: boolean;
  aces: number;
  firstBloods: number;
  clutches: number;
}

export function matchAccolades(detail: {
  mvpSubject?: string;
  players: {
    subject: string;
    teamId?: string;
    score: number | null;
    acs?: number | null;
    performanceScore?: number | null;
    kills: number | null;
  }[];
  rounds?: { number: number; winningTeam: string }[];
  analysis?: import('./matchTypes').MatchAnalysis;
}): Map<string, MatchAccolades> {
  const result = new Map<string, MatchAccolades>();
  const players = detail.players ?? [];
  const scoreOf = (p: { score: number | null; acs?: number | null; performanceScore?: number | null }) =>
    p.performanceScore ?? p.acs ?? p.score;
  const scores = players.map(scoreOf).filter((v): v is number => v !== null);
  const kills = players.map((p) => p.kills).filter((v): v is number => v !== null);
  const topScore = scores.length > 1 ? Math.max(...scores) : undefined;
  const topKills = kills.length > 1 ? Math.max(...kills) : undefined;
  const firstKills = new Map<number, import('./matchTypes').MatchEvent>(),
    aceVictims = new Map<string, Map<number, Set<string>>>(),
    roundKills = new Map<number, import('./matchTypes').MatchEvent[]>();
  for (const event of detail.analysis?.events ?? []) {
    if (event.kind !== 'kill') continue;
    if (!firstKills.has(event.round)) firstKills.set(event.round, event);
    const kills = roundKills.get(event.round) ?? [];
    kills.push(event);
    roundKills.set(event.round, kills);
    if (event.actor && event.victim) {
      const perPlayer = aceVictims.get(event.actor) ?? new Map();
      const victims = perPlayer.get(event.round) ?? new Set<string>();
      victims.add(event.victim);
      perPlayer.set(event.round, victims);
      aceVictims.set(event.actor, perPlayer);
    }
  }
  const teams = new Map<string, string>();
  for (const player of players) if (player.teamId) teams.set(player.subject, player.teamId);
  const roundWinners = new Map((detail.rounds ?? []).map((round) => [round.number, round.winningTeam]));
  const clutchCounts = new Map<string, number>();
  for (const [round, events] of roundKills) {
    events.sort(
      (a, b) =>
        (a.gameMs ?? a.atMs ?? 0) - (b.gameMs ?? b.atMs ?? 0) ||
        (a.atMs ?? 0) - (b.atMs ?? 0),
    );
    for (const player of players) {
      const team = teams.get(player.subject);
      if (!team || roundWinners.get(round) !== team) continue;
      const teammates = players.filter((row) => teams.get(row.subject) === team);
      if (teammates.length < 3) continue;
      const ownKills = events.filter((event) => event.actor === player.subject);
      if (ownKills.length < 2) continue;
      const firstOwn = ownKills[0];
      if (!firstOwn) continue;
      const firstAt = firstOwn.gameMs ?? firstOwn.atMs ?? 0,
        died = events.some((event) => event.victim === player.subject),
        deadBefore = new Set(
          events
            .filter((event) => (event.gameMs ?? event.atMs ?? 0) < firstAt)
            .map((event) => event.victim)
            .filter(Boolean),
        );
      if (
        !died &&
        teammates.every(
          (row) => row.subject === player.subject || deadBefore.has(row.subject),
        )
      )
        clutchCounts.set(player.subject, (clutchCounts.get(player.subject) ?? 0) + 1);
    }
  }
  for (const player of players) {
    const rounds = aceVictims.get(player.subject);
    let aces = 0;
    for (const victims of rounds?.values() ?? []) if (victims.size >= 5) aces++;
    let firstBloods = 0;
    for (const event of firstKills.values()) if (event.actor === player.subject) firstBloods++;
    result.set(player.subject, {
      mvp: detail.mvpSubject
        ? player.subject === detail.mvpSubject
        : topScore !== undefined && scoreOf(player) === topScore,
      topFrag: topKills !== undefined && player.kills === topKills,
      aces,
      firstBloods,
      clutches: clutchCounts.get(player.subject) ?? 0,
    });
  }
  return result;
}

