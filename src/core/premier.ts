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
export interface PremierEligibility {
  accountVerified?: boolean;
  placementsComplete?: boolean;
  matchLimitReached?: boolean;
  onRoster?: boolean;
  restrictions: string[];
}
export interface PremierCrest {
  seasonId: string;
  rosterId?: string;
  rosterName?: string;
  rosterTag?: string;
  conference?: string;
  division?: number;
  points?: number;
  crest?: string;
  championshipPointRequirement?: number;
  gamesByEventType: Record<string, number>;
}
export interface PremierEventWindow {
  start: number;
  end?: number;
}
export interface PremierSeasonEvent {
  id: string;
  type: string;
  start?: number;
  end?: number;
  mapIds: string[];
  pointsRequired?: number;
  windows: PremierEventWindow[];
}
export interface PremierDivisionInfo {
  division: number;
  name?: string;
  group?: string;
  eventPreset?: string;
}
export interface PremierSeasonMeta {
  id: string;
  name?: string;
  start?: number;
  end?: number;
  active: boolean;
  events: PremierSeasonEvent[];
  divisions: PremierDivisionInfo[];
  championshipPointRequirement?: number;
  enrollmentStart?: number;
  enrollmentEnd?: number;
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
  eligibility?: PremierEligibility;
  activeSeason?: PremierSeasonMeta;
  crests: PremierCrest[];
  name?: string;
  tag?: string;
  icon?: string;
  primaryColor?: string;
  secondaryColor?: string;
  tertiaryColor?: string;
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
const dateStamp = (value: unknown): number | undefined => {
  if (typeof value === 'string') {
    const time = Date.parse(value);
    if (Number.isFinite(time)) return time;
  }
  return stamp(value);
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
export function normalizePremierEligibility(raw: unknown): PremierEligibility {
  const row = object(raw),
    restrictions = object(row.playerRestrictions ?? row.PlayerRestrictions);
  return {
    accountVerified:
      row.accountVerificationStatus === undefined && row.AccountVerificationStatus === undefined
        ? undefined
        : (row.accountVerificationStatus ?? row.AccountVerificationStatus) === true,
    placementsComplete:
      row.rankedPlacementCompletionStatus === undefined &&
      row.RankedPlacementCompletionStatus === undefined
        ? undefined
        : (row.rankedPlacementCompletionStatus ?? row.RankedPlacementCompletionStatus) === true,
    matchLimitReached:
      row.matchLimitReached === undefined && row.MatchLimitReached === undefined
        ? undefined
        : (row.matchLimitReached ?? row.MatchLimitReached) === true,
    onRoster:
      row.isOnProvidedRoster === undefined && row.IsOnProvidedRoster === undefined
        ? undefined
        : (row.isOnProvidedRoster ?? row.IsOnProvidedRoster) === true,
    restrictions: Object.entries(restrictions)
      .filter(([, value]) => value === true || typeof value === 'string')
      .map(([key, value]) => (typeof value === 'string' && value ? value : key))
      .slice(0, 12),
  };
}
export function normalizePremierCrests(raw: unknown): PremierCrest[] {
  return Object.values(object(object(raw).seasons))
    .map(object)
    .map((row): PremierCrest | undefined => {
      const seasonId = text(row.seasonId);
      if (!seasonId) return;
      return {
        seasonId,
        rosterId: text(row.rosterId) || undefined,
        rosterName: text(row.rosterName) || undefined,
        rosterTag: text(row.rosterTag) || undefined,
        conference: text(row.conference) || undefined,
        division: int(row.division),
        points: int(row.points),
        crest: text(row.crest) || undefined,
        championshipPointRequirement: int(row.championshipPointRequirement),
        gamesByEventType: Object.fromEntries(
          Object.entries(object(row.gamesPlayedByEventType))
            .map(([key, value]): [string, number] => [key, int(value) ?? 0])
            .filter(([, value]) => value > 0),
        ),
      };
    })
    .filter((row): row is PremierCrest => !!row)
    .slice(0, 20);
}
function scheduleWindows(value: unknown, conference?: string, depth = 0): PremierEventWindow[] {
  if (!value || depth > 5) return [];
  if (Array.isArray(value))
    return value.flatMap((entry) => scheduleWindows(entry, conference, depth + 1)).slice(0, 12);
  const row = object(value);
  const start = dateStamp(row.StartTime ?? row.startTime ?? row.StartDateTime ?? row.startDateTime),
    end = dateStamp(row.EndTime ?? row.endTime ?? row.EndDateTime ?? row.endDateTime);
  if (start) return [{ start, end }];
  const entries = Object.entries(row);
  if (!entries.length) return [];
  const selected = conference
    ? entries.filter(([key]) => key.toUpperCase() === conference.toUpperCase())
    : [];
  const source = selected.length ? selected : entries;
  return source
    .flatMap(([, entry]) => scheduleWindows(entry, conference, depth + 1))
    .slice(0, 12);
}
export function normalizePremierSeasonMeta(
  raw: unknown,
  conference?: string,
): PremierSeasonMeta | undefined {
  const row = object(raw),
    id = text(row.ID ?? row.id);
  if (!id) return;
  return {
    id,
    name: text(row.Name ?? row.name) || undefined,
    start: dateStamp(row.StartTime ?? row.startTime),
    end: dateStamp(row.EndTime ?? row.endTime),
    active: (row.IsActive ?? row.isActive) === true,
    events: array(row.Events ?? row.events)
      .map(object)
      .map((event): PremierSeasonEvent | undefined => {
        const eventId = text(event.ID ?? event.id);
        if (!eventId) return;
        return {
          id: eventId,
          type: text(event.Type ?? event.type).toUpperCase() || 'EVENT',
          start: dateStamp(event.StartDateTime ?? event.startDateTime),
          end: dateStamp(event.EndDateTime ?? event.endDateTime),
          mapIds: array(event.MapPoolMapIDs ?? event.mapPoolMapIDs)
            .map((value) => text(value))
            .filter(Boolean)
            .slice(0, 20),
          pointsRequired: int(event.PointsRequiredToParticipate ?? event.pointsRequiredToParticipate),
          windows: conference
            ? scheduleWindows(event.SchedulePerConference ?? event.schedulePerConference, conference)
            : [],
        };
      })
      .filter((event): event is PremierSeasonEvent => !!event)
      .slice(0, 20),
    divisions: array(row.Divisions ?? row.divisions)
      .map(object)
      .map((division): PremierDivisionInfo | undefined => {
        const number = int(division.Division ?? division.division);
        if (!number) return;
        return {
          division: number,
          name: text(division.DivisionName ?? division.divisionName) || undefined,
          group: text(division.DivisionGroup ?? division.divisionGroup) || undefined,
          eventPreset: text(division.EventPresetName ?? division.eventPresetName) || undefined,
        };
      })
      .filter((division): division is PremierDivisionInfo => !!division)
      .slice(0, 30),
    championshipPointRequirement: int(
      row.ChampionshipPointRequirement ?? row.championshipPointRequirement,
    ),
    enrollmentStart: dateStamp(row.EnrollmentPhaseStartDateTime ?? row.enrollmentPhaseStartDateTime),
    enrollmentEnd: dateStamp(row.EnrollmentPhaseEndDateTime ?? row.enrollmentPhaseEndDateTime),
  };
}
export function normalizePremierMatchHistory(raw: unknown): {
  matches: PremierMatch[];
  tournaments: PremierTournament[];
} {
  const root = object(raw),
    league = array(root.leagueMatchHistory ?? root.LeagueMatchHistory),
    tournamentRows = array(root.tournamentMatchHistory ?? root.TournamentMatchHistory);
  return {
    matches: league
      .map(object)
      .map((row): PremierMatch | undefined => {
        const id = text(row.matchId ?? row.matchID);
        if (!id) return;
        return {
          id,
          startedAt: stamp(row.startTime) ?? dateStamp(row.startTime) ?? 0,
          pointsBefore: int(row.leaguePointsBefore),
          pointsAfter: int(row.leaguePointsAfter),
          pointsEarned: int(row.leaguePointsEarned),
        };
      })
      .filter((row): row is PremierMatch => !!row && !!row.startedAt)
      .sort((a, b) => b.startedAt - a.startedAt)
      .slice(0, 20),
    tournaments: tournamentRows
      .map(object)
      .map((row): PremierTournament | undefined => {
        const id = text(row.tournamentId ?? row.tournamentID);
        if (!id) return;
        return {
          id,
          startedAt: stamp(row.startTime) ?? dateStamp(row.startTime),
          placement: int(row.finalPlacement),
          pointsEarned: int(row.leaguePointsEarned),
        };
      })
      .filter((row): row is PremierTournament => !!row)
      .sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0))
      .slice(0, 12),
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
    tertiaryColor: color(customization.tertiaryColor),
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
    crests: [],
  };
}
export function premierWinRate(season?: PremierSeason): number | undefined {
  if (!season || season.gamesPlayed <= 0) return;
  return Math.round((season.wins / season.gamesPlayed) * 1000) / 10;
}
