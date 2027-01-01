import { xmlEscape as xml } from './xmppXml';
import { AppError } from './validation';

export type GroupChatKind = 'party' | 'match';
export interface GroupChatRoomSpec {
  room: string;
  kind: GroupChatKind;
  token?: string;
}

export function validMucRoom(value: unknown): string {
  const room = typeof value === 'string' ? value.trim() : '';
  const parts = room.split('@');
  if (
    parts.length !== 2 ||
    !parts[0] ||
    !parts[1] ||
    room.length > 320 ||
    /[\s<>"'&/]/.test(parts[0]) ||
    !/^[a-z0-9.-]+\.pvp\.net$/i.test(parts[1]!)
  )
    throw new AppError('MUC_ROOM_INVALID', 'Riot returned an invalid group chat room.');
  return room;
}

export function normalizeGroupRooms(input: readonly GroupChatRoomSpec[]): GroupChatRoomSpec[] {
  const rooms = new Map<string, GroupChatRoomSpec>();
  for (const value of input.slice(0, 8)) {
    const room = validMucRoom(value.room);
    if (value.token !== undefined && (value.token.length < 1 || value.token.length > 24000))
      throw new AppError('INVALID_TOKEN', 'Riot returned an invalid group chat token.');
    rooms.set(room.toLowerCase(), { room, kind: value.kind, token: value.token });
  }
  return [...rooms.values()];
}

export function joinGroupXml(spec: GroupChatRoomSpec, nick: string): string {
  const room = validMucRoom(spec.room),
    target = `${room}/${nick}`;
  if (spec.kind === 'party') {
    const password = spec.token ? `<password>${xml(spec.token)}</password>` : '';
    return `<presence to="${xml(target)}"><x xmlns="http://jabber.org/protocol/muc">${password}</x></presence>`;
  }
  const token = spec.token
    ? `<token xmlns="urn:riotgames:match:token">${xml(spec.token)}</token>`
    : '';
  return `<presence to="${xml(target)}"><x xmlns="http://jabber.org/protocol/muc"><history maxstanzas="0"/></x>${token}</presence>`;
}

export function leaveGroupXml(roomValue: string, nick: string): string {
  const room = validMucRoom(roomValue);
  return `<presence to="${xml(`${room}/${nick}`)}" type="unavailable"/>`;
}

export function groupMessageXml(id: string, roomValue: string, body: string): string {
  const room = validMucRoom(roomValue);
  return `<message id="${xml(id)}" to="${xml(room)}" type="groupchat"><body>${xml(body)}</body></message>`;
}

export function splitMucJid(value: string): { room: string; nick: string } | undefined {
  const slash = value.indexOf('/');
  if (slash <= 0 || slash === value.length - 1) return;
  try {
    return { room: validMucRoom(value.slice(0, slash)), nick: value.slice(slash + 1) };
  } catch {
    return;
  }
}
