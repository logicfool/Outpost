import type { Catalog, CatalogItem } from './types';
import type { Friend, Conversation } from './chatTypes';
import { cardArtworkCandidates } from './playerCardArt';
import { queueName } from './normalize';
import { progressLabel } from './liveProgress';
import { presencePriority } from './chatPresence';

export const DEFAULT_CARD_ART =
  'https://media.valorant-api.com/playercards/9fb348bc-41a0-91ad-8a3e-818035c4e561/displayicon.png';

export function squareCardCandidates(card: CatalogItem | undefined, catalog?: Catalog): string[] {
  return [...new Set([...cardArtworkCandidates(card, 'square', catalog), DEFAULT_CARD_ART])];
}
export function squareCardArt(
  card: CatalogItem | undefined,
  catalog?: Catalog,
): string | undefined {
  return squareCardCandidates(card, catalog)[0];
}
export function friendStatus(friend: Friend, connected = true, now = Date.now()): string {
  if (!connected) return 'Last seen · connect for live status';
  if (friend.presence === 'offline') return 'Offline';
  if (friend.presence === 'away') return friend.game ? `Away · ${friend.game}` : 'Away';
  const game = friend.game ?? (friend.presenceSource === 'valorant' ? 'VALORANT' : undefined);
  const action =
    (
      {
        in_game: 'In game',
        agent_select: 'Agent select',
        queue: 'In queue',
        replay: 'Watching a replay',
      } as Partial<Record<Friend['presence'], string>>
    )[friend.presence] ??
    friend.activity ??
    (game === 'VALORANT' ? 'In menus' : game ? 'Online' : 'Riot client');
  const party =
    friend.partySize && friend.partySize > 1
      ? `Party ${friend.partySize}${friend.partyMax ? '/' + friend.partyMax : ''}`
      : undefined;
  return [
    game && game !== 'VALORANT' ? game : undefined,
    action,
    friend.presence === 'in_game' ? progressLabel(friend.progress, now) : undefined,
    friend.queue && ['in_game', 'agent_select', 'queue'].includes(friend.presence)
      ? queueName(friend.queue)
      : undefined,
    ['in_game', 'agent_select'].includes(friend.presence) ? friend.map : undefined,
    party,
  ]
    .filter(Boolean)
    .join(' · ');
}
export interface FriendSection {
  key: string;
  title: string;
  data: Friend[];
}
export function friendSections(
  live: Friend[],
  saved: Conversation[],
  connected: boolean,
  search = '',
): FriendSection[] {
  const query = search.trim().toLocaleLowerCase();
  const entries = connected
    ? live
    : saved.flatMap((c) => (c.friend ? [{ ...c.friend, presence: 'offline' as const }] : []));
  const groups: FriendSection[] = connected
    ? [
        { key: 'online', title: 'Online', data: [] },
        { key: 'offline', title: 'Offline', data: [] },
      ]
    : [{ key: 'offline', title: 'Offline', data: [] }];
  const seen = new Set<string>();
  for (const f of entries) {
    if (seen.has(f.subject) || (query && !`${f.name}#${f.tag}`.toLocaleLowerCase().includes(query)))
      continue;
    seen.add(f.subject);
    const index = !connected || f.presence === 'offline' ? groups.length - 1 : 0;
    groups[index]!.data.push(f);
  }
  for (const group of groups) {
    group.data.sort(
      (a, b) =>
        presencePriority(b.presence) - presencePriority(a.presence) || a.name.localeCompare(b.name),
    );
    // Cluster friends sharing a party so mates render as one group.
    const counts = new Map<string, number>();
    for (const friend of group.data)
      if (friend.partyId) counts.set(friend.partyId, (counts.get(friend.partyId) ?? 0) + 1);
    const clustered: typeof group.data = [],
      placed = new Set<string>();
    for (const friend of group.data) {
      if (placed.has(friend.subject)) continue;
      const mates =
        friend.partyId && (counts.get(friend.partyId) ?? 0) > 1
          ? group.data.filter((f) => f.partyId === friend.partyId && !placed.has(f.subject))
          : [friend];
      for (const mate of mates) {
        placed.add(mate.subject);
        clustered.push(mate);
      }
    }
    group.data = clustered;
  }
  return groups.filter((g) => g.data.length);
}
