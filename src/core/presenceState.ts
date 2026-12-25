import { object, text } from './validation';
import { queueKey } from './queues';
const stateName = (value: unknown) => text(value).trim().replace(/[_ -]/g, '').toUpperCase();

export function presenceFields(raw: unknown) {
  const root = object(raw);
  return {
    root,
    player: { ...root, ...object(root.playerPresenceData) },
    match: { ...root, ...object(root.matchPresenceData) },
    party: { ...root, ...object(root.partyPresenceData) },
  };
}

export function valorantActivity(raw: unknown, trustPartyOwner = false) {
  const { match, party } = presenceFields(raw),
    own = stateName(match.sessionLoopState);
  const useOwnerFallback = trustPartyOwner || party.isPartyOwner === true;
  const fallback = useOwnerFallback ? stateName(party.partyOwnerSessionLoopState) : '';
  const loop = ['INGAME', 'PREGAME', 'MENUS', 'REPLAY'].includes(own) ? own : fallback;
  const queue = queueKey(match.queueId) || queueKey(party.queueId) || undefined;
  const mapId =
    text(match.matchMap) || (useOwnerFallback ? text(party.partyOwnerMatchMap) : '');
  const presence =
    loop === 'INGAME'
      ? 'in_game'
      : loop === 'PREGAME'
        ? 'agent_select'
        : loop === 'REPLAY'
          ? 'replay'
          : stateName(party.partyState) === 'MATCHMAKING'
            ? 'queue'
            : 'online';
  return {
    presence: presence as 'in_game' | 'agent_select' | 'queue' | 'replay' | 'online',
    queue,
    mapId,
    activity:
      loop === 'REPLAY'
        ? 'Watching a replay'
        : loop === 'MENUS'
          ? 'In menus'
          : !loop
            ? 'Online'
            : undefined,
  };
}
