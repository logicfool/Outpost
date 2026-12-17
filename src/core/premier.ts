import type { PlayerRef } from './playerTypes';
import { array, nullableNumber, object, text, uuid } from './validation';

export interface PremierMember extends PlayerRef {
  role: 'OWNER' | 'MEMBER';
  joinedAt?: number;
}
export interface PremierMatch {
  id: string;
  startedAt: number;
  outcome?: 'win' | 'loss' | 'draw' | string;
  pointsBefore?: number;
  pointsAfter?: number;
  pointsEarned?: number;
  opponentRosterId?: string;
}
export interface PremierTournament {
  id: string;
  startedAt?: number;
  placement?: number;
  pointsEarned?: number;
}
export interface PremierSeason {
  id?: string;
  enrolled: boolean;
  conference?: string;
  division?: number;
  provisional: boolean;
  points: number;
  wins: number;
  gamesPlayed: number;
  roundWins: number;
  roundsPlayed: number;
  crest?: string;
  plating?: string;
}
export interface PremierOverview {
  rosterId?: string;
  name?: string;
  tag?: string;
  icon?: string;
  primaryColor?: string;
  secondaryColor?: string;
  members: PremierMember[];
  season?: PremierSeason;
  matches: PremierMatch[];
  tournaments: PremierTournament[];
}
const finite = (value: unknown): number | undefined => {
  const n = nullableNumber(value);
  return n === null ? undefined : n;
};
const int = (value: unknown): number | undefined => {
  const n = finite(value);
  return n === undefined ? undefined : Math.round(n);
};
const stamp = (value: unknown): number | undefined => {
  const n = finite(value);
  if (!n || n <= 0) return;
  return n < 10000000000 ? n * 1000 : n;
};
const rows = (value: unknown): unknown[] =>
  Array.isArray(value) ? value : Object.values(object(value));
function color(value: unknown): string | undefined {
  const raw = text(value).trim();
  if (/^#?[0-9a-f]{6}([0-9a-f]{2})?$/i.test(raw)) {
    const hex = raw.replace('#', '').slice(0, 6);
    return `#${hex.toUpperCase()}`;
  }
  const match = raw.match(/R=([\d.]+),G=([\d.]+),B=([\d.]+)/i);
  if (!match) return;
  const channel = (input: string) =>
    Math.max(0, Math.min(255, Math.round(Number(input) * 255)))
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${channel(match[1]!)}${channel(match[2]!)}${channel(match[3]!)}`;
}
function match(raw: unknown): PremierMatch | undefined {
  const row = object(raw),
    id = text(row.matchId) || text(row.id),
    startedAt = stamp(row.startTime) ?? stamp(row.startedAt);
  if (!id || !startedAt) return;
  const deltas = object(row.pointDeltas),
    outcome = text(row.outcome).toLowerCase();
  return {
    id,
    startedAt,
    outcome: outcome || undefined,
    pointsBefore: int(deltas.before),
    pointsAfter: int(deltas.after),
    pointsEarned: int(deltas.earned),
    opponentRosterId: text(row.opponentRosterID) || text(row.opponentRosterId) || undefined,
  };
}
function tournament(raw: unknown): PremierTournament | undefined {
  const row = object(raw),
    id = text(row.tournamentId) || text(row.id);
  if (!id) return;
  return {
    id,
    startedAt: stamp(row.startTime),
    placement: int(row.placement),
    pointsEarned: int(object(row.pointDeltas).earned ?? row.pointsEarned),
  };
}
export function normalizePremierPlayer(raw: unknown, expectedSubject: string): string | undefined {
  const row = object(raw);
  if (text(row.puuid).toLowerCase() !== expectedSubject.toLowerCase()) return;
  const rosterId = text(row.rosterId);
  return rosterId ? uuid(rosterId) : undefined;
}
export function normalizePremierRoster(raw: unknown): PremierOverview {
  const root = object(raw),
    season = object(root.season),
    customization = object(root.customization);
  const matches = rows(season.matches)
      .map(match)
      .filter((row): row is PremierMatch => !!row)
      .sort((a, b) => b.startedAt - a.startedAt)
      .slice(0, 20),
    tournaments = rows(season.tournaments)
      .map(tournament)
      .filter((row): row is PremierTournament => !!row)
      .sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0))
      .slice(0, 12);
  return {
    rosterId: text(root.rosterId) || undefined,
    name: text(root.name) || undefined,
    tag: text(root.tag) || undefined,
    icon: text(customization.icon) || undefined,
    primaryColor: color(customization.primaryColor),
    secondaryColor: color(customization.secondaryColor),
    members: array(root.members)
      .map(object)
      .map((member): PremierMember | undefined => {
        const subject = text(member.puuid);
        if (!subject) return;
        const role = text(member.role).toUpperCase();
        return {
          subject,
          name: 'Name unavailable',
          tag: '',
          role: role === 'OWNER' ? 'OWNER' : 'MEMBER',
          joinedAt: stamp(member.createdAt),
        };
      })
      .filter((member): member is PremierMember => !!member)
      .sort((a, b) => Number(b.role === 'OWNER') - Number(a.role === 'OWNER')),
    season: Object.keys(season).length
      ? {
          id: text(season.id) || undefined,
          enrolled: season.isEnrolled === true,
          conference: text(season.conference) || undefined,
          division: int(season.division),
          provisional: season.isProvisionalDivision === true,
          points: int(season.points) ?? 0,
          wins: int(season.wins) ?? 0,
          gamesPlayed: int(season.gamesPlayed) ?? 0,
          roundWins: int(season.seasonMatchRoundWins) ?? 0,
          roundsPlayed: int(season.seasonMatchRoundsPlayed) ?? 0,
          crest: text(season.crest) || undefined,
          plating: text(season.plating) || undefined,
        }
      : undefined,
    matches,
    tournaments,
  };
}
export function premierWinRate(season?: PremierSeason): number | undefined {
  if (!season || season.gamesPlayed <= 0) return;
  return Math.round((season.wins / season.gamesPlayed) * 1000) / 10;
}
