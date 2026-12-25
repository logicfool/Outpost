import { mapMetadata } from './maps';
import { Buffer } from 'buffer';
import { presenceProgress, sharedPartyProgress } from './liveProgress';
import { valorantActivity, presenceFields } from './presenceState';
import type { Catalog } from './types';
import type { Friend } from './chatTypes';
import { catalogItem } from './catalog';
import { nullableNumber, object, text } from './validation';
import { child, type XmlNode } from './xmppXml';

function presenceJson(payload: string): Record<string, unknown> {
  const parse = (value: string) => {
    try {
      return object(JSON.parse(value));
    } catch {
      return undefined;
    }
  };
  const decode = (value: string) =>
    Buffer.from(value.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
  const clean = payload.trim();
  if (clean.startsWith('{')) return parse(clean) ?? {};
  try {
    const decoded = decode(clean),
      direct = parse(decoded);
    if (direct) return direct;
    const jwt = decoded.trim().startsWith('eyJ') ? decoded.trim() : clean,
      parts = jwt.split('.');
    if (parts.length >= 2) return parse(decode(parts[1]!)) ?? {};
  } catch {}
  return {};
}

export function riotPresenceTime(value: unknown, now = Date.now()): number | undefined {
  const raw = text(value).trim();
  if (!raw) return;
  let at: number | undefined;
  if (/^\d{10,13}$/.test(raw)) at = Number(raw) * (raw.length === 10 ? 1000 : 1);
  else {
    const dotted =
      /^(\d{4})\.(\d{2})\.(\d{2})-(\d{2})\.(\d{2})\.(\d{2})(?:\.(\d{1,3}))?$/.exec(raw);
    if (dotted)
      at = Date.UTC(
        Number(dotted[1]),
        Number(dotted[2]) - 1,
        Number(dotted[3]),
        Number(dotted[4]),
        Number(dotted[5]),
        Number(dotted[6]),
        Number((dotted[7] ?? '0').padEnd(3, '0')),
      );
    else {
      let iso = raw.replace(' ', 'T');
      if (!/(z|[+-]\d{2}:?\d{2})$/i.test(iso)) iso += 'Z';
      const parsed = Date.parse(iso);
      if (Number.isFinite(parsed)) at = parsed;
    }
  }
  if (!at || at > now + 60000) return;
  return at;
}

export function friendPresence(
  node: XmlNode,
  catalog: Catalog,
  now = Date.now(),
  own = false,
): Partial<Friend> {
  if (node.attrs.type === 'unavailable') return { presence: 'offline', updatedAt: now };
  const show = child(node, 'show')?.text,
    games = child(node, 'games'),
    valorant = games && child(games, 'valorant');
  const payload = valorant && child(valorant, 'p')?.text;
  const data = payload && payload.length < 64000 ? presenceJson(payload) : {};
  const { player, party, match } = presenceFields(data);
  const valOnline =
    !!valorant && data.isValid !== false && child(valorant, 'st')?.text !== 'offline';
  const activityData = valorantActivity(data, own);
  const loop = valOnline ? text(data.sessionLoopState) : '';
  const gameNames: Record<string, string> = {
    league_of_legends: 'League of Legends',
    league: 'League of Legends',
    bacon: 'Legends of Runeterra',
    wildrift: 'Wild Rift',
    wildrift_mobile: 'Wild Rift',
  };
  const other = games?.children.find(
    (g) => !!gameNames[g.name] && child(g, 'st')?.text !== 'offline',
  );
  const game = valOnline ? 'VALORANT' : other ? gameNames[other.name] : undefined;
  const activity = valOnline ? activityData.activity : other ? 'Online' : undefined;
  const rawPartyId = text(party.partyId),
    partyId =
      valOnline && rawPartyId && !/^0{8}-0{4}-0{4}-0{4}-0{12}$/i.test(rawPartyId)
        ? rawPartyId
        : undefined;
  const rawSize = nullableNumber(party.partySize),
    rawMax = nullableNumber(party.maxPartySize);
  const partySize =
    valOnline && rawSize !== null && Number.isInteger(rawSize) && rawSize >= 1 && rawSize <= 100
      ? rawSize
      : undefined;
  const partyMax =
    partySize && rawMax !== null && Number.isInteger(rawMax) && rawMax >= partySize && rawMax <= 100
      ? rawMax
      : undefined;
  const state: Friend['presence'] =
    valOnline && activityData.presence !== 'online'
      ? activityData.presence
      : show === 'away' || show === 'xa'
        ? 'away'
        : 'online';
  const cardId = text(player.playerCardId),
    titleId = text(player.playerTitleId),
    mapId = valOnline ? activityData.mapId : '';
  const hideLevel = player.hideAccountLevel === true;
  const stamp = riotPresenceTime(valorant && child(valorant, 's.t')?.text, now);
  const updatedAt = stamp ?? now;
  return {
    presence: state,
    updatedAt,
    progress: presenceProgress(data, state === 'in_game', updatedAt, own),
    partyProgress: sharedPartyProgress(data, state === 'in_game', updatedAt),
    matchId: valOnline ? text(match.matchId) || text(match.matchID) || undefined : undefined,
    game,
    activity,
    queue: valOnline ? activityData.queue : undefined,
    partySize,
    partyMax,
    partyId,
    presenceSource: valOnline ? 'valorant' : 'riot',
    mapId: mapId || undefined,
    map: mapMetadata(catalog, mapId)?.name,
    status: (child(node, 'status')?.text || (valOnline ? 'VALORANT' : 'Riot client')).slice(0, 200),
    ...(cardId
      ? {
          card: catalogItem(catalog, cardId, 'card'),
          cardObservedAt: now,
          cardSource: 'presence' as const,
        }
      : {}),
    ...(titleId ? { title: catalogItem(catalog, titleId, 'title') } : {}),
    ...(valOnline
      ? {
          tier: nullableNumber(player.competitiveTier) ?? undefined,
          level: hideLevel ? null : nullableNumber(player.accountLevel),
          hideLevel,
        }
      : {}),
  };
}
export function presencePriority(state: Friend['presence']): number {
  return { in_game: 7, agent_select: 6, queue: 5, replay: 4, online: 3, away: 2, offline: 0 }[
    state
  ];
}
