import type { PlayerRef } from './playerTypes';
import { array, object, text } from './validation';

export function hasPlayerName(value: string | undefined): boolean {
  return (
    !!value?.trim() &&
    !/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(value.trim()) &&
    !['player', 'you', 'friend', 'hidden player', 'name unavailable'].includes(
      value.trim().toLowerCase(),
    )
  );
}
export function mergePlayerIdentity<T extends PlayerRef>(old: T | undefined, next: T): T {
  if (next.hidden)
    return {
      ...old,
      ...next,
      name: hasPlayerName(next.name)
        ? next.name
        : hasPlayerName(old?.name)
          ? old!.name
          : 'Hidden player',
      tag: next.tag || old?.tag || '',
    };
  return {
    ...old,
    ...next,
    name: hasPlayerName(next.name) ? next.name : hasPlayerName(old?.name) ? old!.name : next.name,
    tag: next.tag || old?.tag || '',
    card: next.card ?? old?.card,
    title: next.title ?? old?.title,
    level: next.hideLevel ? null : (next.level ?? old?.level),
  };
}
export function nameAliases(
  raw: unknown,
  requested: string[],
): Map<string, { name: string; tag: string }> {
  const wanted = new Set(requested.map((id) => id.toLowerCase()));
  const aliases = new Map<string, { name: string; tag: string }>();
  for (const row of array(raw).map(object)) {
    const id = text(row.Subject).toLowerCase(),
      name = text(row.GameName).trim(),
      tag = text(row.TagLine).trim();
    if (wanted.has(id) && hasPlayerName(name)) aliases.set(id, { name, tag });
  }
  return aliases;
}
export function playerLabel(player: PlayerRef, ownId?: string): string {
  if (player.subject === ownId) return 'You';
  if (hasPlayerName(player.name)) return player.name;
  return player.hidden ? 'Hidden player' : 'Name unavailable';
}
