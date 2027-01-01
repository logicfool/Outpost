import { isGauntlet, readGauntlet } from './gauntlet';
import { mapMetadata } from './maps';
import { normalizeLiveStats } from './liveStats';
import type { Catalog, LiveGame } from './types';
import type { LivePlayer } from './playerTypes';
import { catalogItem } from './catalog';
import { tierMeta } from './rank';
import { matchProgress } from './liveProgress';
import { AppError, array, nullableNumber, object, text, uuid } from './validation';
import { queueKey } from './queues';


function coreGameVersionTime(value: unknown, now: number): number | undefined {
  const version = nullableNumber(value);
  // GLZ object versions are millisecond timestamps in captured Valorant payloads.
  // Reject small object counters and stale fixture values rather than inventing a start time.
  if (
    version === null ||
    version < 1_577_836_800_000 ||
    version > now + 60000 ||
    now - version > 6 * 3600000
  )
    return;
  return Math.floor(version);
}

export function glzOrigin(region: string, shard: string): string {
  const actualRegion = shard === 'pbe' ? 'na' : region;
  if (
    !['na', 'br', 'latam', 'eu', 'ap', 'kr'].includes(actualRegion) ||
    !['na', 'pbe', 'eu', 'ap', 'kr'].includes(shard)
  ) {
    throw new AppError('REGION', 'The live-game region is invalid.');
  }
  return `https://glz-${actualRegion}-1.${shard}.a.pvp.net`;
}
export function normalizeLive(
  raw: unknown,
  state: 'agent_select' | 'in_game',
  matchId: string,
  self: string,
  catalog: Catalog,
): LiveGame {
  const root = object(raw),
    returnedId = text(root.MatchID) || text(root.ID);
  if (returnedId && uuid(returnedId) !== uuid(matchId))
    throw new AppError('MATCH_SCOPE', 'The live match changed. Refresh to try again.');
  const queueId = text(root.QueueID) || text(object(root.MatchmakingData).QueueID);
  const gauntletMode = isGauntlet({
    queue: queueId,
    mapId: text(root.MapID) || text(root.MapId),
  });
  const rawTeams = [...array(root.Teams), root.AllyTeam, root.EnemyTeam]
    .filter(Boolean)
    .map(object);
  const all = [
    ...array(root.Players),
    ...rawTeams.flatMap((t) => array(t.Players).map((p) => ({ ...object(p), TeamID: t.TeamID }))),
  ];
  if (!Array.isArray(root.Players) && !rawTeams.some((t) => Array.isArray(t.Players)))
    throw new AppError('SCHEMA', 'Riot did not return the live roster.');
  const players = new Map<string, LivePlayer>();
  for (const value of all) {
    const p = object(value);
    if (
      gauntletMode &&
      (p.IsObserver === true || p.isObserver === true || p.IsCoach === true || p.isCoach === true)
    )
      continue;
    const identity = object(p.PlayerIdentity),
      subject = uuid(p.Subject ?? identity.Subject);
    const hidden = identity.Incognito === true && subject !== self,
      hideLevel = identity.HideAccountLevel === true && subject !== self;
    const agentId = text(p.CharacterID),
      agent = agentId ? catalogItem(catalog, agentId, 'agent') : undefined;
    const tier = nullableNumber(p.CompetitiveTier),
      meta = tierMeta(catalog, tier);
    players.set(subject, {
      stats: normalizeLiveStats(p, state === 'in_game') ?? players.get(subject)?.stats,
      subject,
      self: subject === self,
      teamId: text(p.TeamID),
      hidden,
      hideLevel,
      name: hidden ? 'Hidden player' : text(p.GameName, subject === self ? 'You' : 'Player'),
      tag: hidden ? '' : text(p.TagLine),
      level: hideLevel ? null : nullableNumber(identity.AccountLevel),
      card: text(identity.PlayerCardID)
        ? catalogItem(catalog, text(identity.PlayerCardID), 'card')
        : undefined,
      title: text(identity.PlayerTitleID)
        ? catalogItem(catalog, text(identity.PlayerTitleID), 'title')
        : undefined,
      agent: agent?.name.startsWith('Unresolved') ? 'Not selected' : agent?.name,
      ...(agentId ? { agentId: agentId.toLowerCase() } : {}),
      agentImage: agent?.image,
      selection: text(p.CharacterSelectionState).toLowerCase() || undefined,
      tier,
      tierName: tier !== null ? meta.name : undefined,
      tierImage: meta.image,
    });
  }
  if (!players.has(self))
    throw new AppError('ACCOUNT_MISMATCH', 'The live match does not contain your account.');
  const mapId = text(root.MapID) || text(root.MapId),
    map = mapMetadata(catalog, mapId);
  const serverStartedAt = state === 'in_game' ? coreGameVersionTime(root.Version, Date.now()) : undefined;
  const remainingNs = nullableNumber(root.PhaseTimeRemainingNS),
    lastUpdated = Date.parse(text(root.LastUpdated)),
    clockBase = Number.isFinite(lastUpdated) ? lastUpdated : Date.now(),
    phaseEndAt =
      state === 'agent_select' && remainingNs !== null && remainingNs >= 0 && remainingNs <= 6 * 60 * 60 * 1e9
        ? clockBase + remainingNs / 1e6
        : undefined;
  const teamMucName = text(root.TeamMUCName) || text(root.MUCName) || undefined,
    allMucName = text(root.AllMUCName) || undefined;
  return {
    state,
    ...(gauntletMode ? { gauntlet: readGauntlet(matchId, rawTeams, [...players.values()]) } : {}),
    matchId: uuid(matchId),
    mapId,
    progress:
      state === 'in_game'
        ? matchProgress(raw, players.get(self)!.teamId, queueId, Date.now())
        : undefined,
    map: map?.name ?? (mapId.split('/').pop() || undefined),
    mapImage: map?.image,
    queue: queueKey(queueId) || undefined,
    gamePod: text(root.GamePodID) || undefined,
    players: [...players.values()],
    observedAt: Date.now(),
    ...(serverStartedAt ? { startedAt: serverStartedAt } : {}),
    ...(phaseEndAt ? { phaseEndAt } : {}),
    ...(teamMucName ? { teamMucName } : {}),
    ...(allMucName ? { allMucName } : {}),
  };
}
