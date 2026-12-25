import type { CatalogItem } from './types';
import type { LivePlayer } from './playerTypes';

// Riot never returns the five starter agents in store entitlements.
export const STARTER_AGENT_IDS = new Set([
  'add6443a-41bd-e414-f6ad-e58d267f4e95',
  'eb93336a-449b-9c1b-0a54-a891f7921d69',
  '320b2a48-4d9b-a075-30f1-1f93a9b638fa',
  '9f0d8ba9-4140-b941-57d3-a7ad57c6b417',
  '569fdd95-4d10-43ab-ca70-79becc718b46',
]);

export function lockedAgentIds(players: LivePlayer[], self?: LivePlayer): Set<string> {
  const selfTeam = self?.teamId?.toLowerCase();
  return new Set(
    players
      .filter(
        (player) =>
          !player.self &&
          player.selection === 'locked' &&
          (!selfTeam || !player.teamId || player.teamId.toLowerCase() === selfTeam),
      )
      .map((player) => player.agentId?.toLowerCase())
      .filter((id): id is string => !!id),
  );
}

export function agentLocked(
  item: CatalogItem,
  owned: ReadonlySet<string>,
  lockedByOthers: ReadonlySet<string>,
): boolean {
  const ids = [item.id.toLowerCase(), item.canonicalId.toLowerCase()];
  if (ids.some((id) => lockedByOthers.has(id))) return true;
  if (item.isDefault || ids.some((id) => STARTER_AGENT_IDS.has(id))) return false;
  return !ids.some((id) => owned.has(id));
}
