import type { MatchPlayer } from './types';

export const PREMADE_COLORS = ['#FF7A59', '#58C7F3', '#B987FF', '#FFD166', '#5CE1A0'];

/** Assigns stable colors only to party IDs shared by multiple players; solo party IDs stay uncolored. */
export function premadePartyColors(
  players: readonly Pick<MatchPlayer, 'partyId'>[],
  palette: readonly string[] = PREMADE_COLORS,
): Map<string, string> {
  const counts = new Map<string, number>();
  for (const player of players) {
    if (!player.partyId) continue;
    counts.set(player.partyId, (counts.get(player.partyId) ?? 0) + 1);
  }
  const result = new Map<string, string>();
  for (const player of players) {
    const id = player.partyId;
    if (!id || result.has(id) || (counts.get(id) ?? 0) < 2) continue;
    result.set(id, palette[result.size % palette.length]!);
  }
  return result;
}
