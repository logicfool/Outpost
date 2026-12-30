import { array, nullableNumber, object, text } from './validation';

export interface RiotMail {
  id: string;
  state: 'NEW' | 'READ' | 'ACKNOWLEDGED' | string;
  type: string;
  tags: string[];
  createdAt: number;
  product: string;
  region?: string;
  category?: string;
  offenderRiotId?: string;
  recipientType?: string;
  fields: Record<string, string>;
}
export interface MailboxCache {
  fetchedAt: number;
  mails: RiotMail[];
}
const clean = (value: unknown) => text(value).trim();
const scalarFields = (value: unknown): Record<string, string> =>
  Object.fromEntries(
    Object.entries(object(value))
      .map(([key, entry]): [string, string] | undefined => {
        if (typeof entry === 'string' && entry.trim()) return [key, entry.trim()];
        if (typeof entry === 'number' && Number.isFinite(entry)) return [key, String(entry)];
        if (typeof entry === 'boolean') return [key, entry ? 'Yes' : 'No'];
        return undefined;
      })
      .filter((entry): entry is [string, string] => !!entry)
      .slice(0, 30),
  );
function parseMessage(raw: unknown): Record<string, string> {
  const encoded = text(raw);
  if (!encoded) return {};
  try {
    return scalarFields(JSON.parse(encoded));
  } catch {
    return { message: encoded.slice(0, 500) };
  }
}
export function normalizeMailbox(raw: unknown, expectedSubject: string): RiotMail[] {
  const subject = expectedSubject.toLowerCase();
  return array(raw)
    .map(object)
    .map((row): RiotMail | undefined => {
      const id = text(row.mailId),
        puuid = text(row.puuid).toLowerCase(),
        createdAt = nullableNumber(row.createdAt);
      if (!id || puuid !== subject || !createdAt || createdAt <= 0) return;
      const fields = parseMessage(row.message);
      return {
        id: id.toLowerCase(),
        state: text(row.state).toUpperCase() || 'READ',
        type: text(row.mailType).toUpperCase() || 'MESSAGE',
        tags: array(row.tags)
          .map((tag) => clean(tag))
          .filter(Boolean)
          .slice(0, 12),
        createdAt,
        product: clean(row.product) || 'valorant',
        region: clean(row.region) || undefined,
        category: fields.category,
        offenderRiotId: fields.offenderRiotId,
        recipientType: fields.recipientType,
        fields,
      };
    })
    .filter((mail): mail is RiotMail => !!mail)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 100);
}
const enumLabel = (value: string) =>
  value
    .toLowerCase()
    .split('_')
    .filter(Boolean)
    .map((part) => part[0]!.toUpperCase() + part.slice(1))
    .join(' ');
export function mailTitle(mail: RiotMail): string {
  if (mail.tags.includes('ga-reporter-feedback-notification')) return 'Report feedback';
  if (mail.category) return enumLabel(mail.category);
  if (mail.type && mail.type !== 'MESSAGE') return enumLabel(mail.type);
  return 'Riot mail';
}
export function mailSummary(mail: RiotMail): string {
  const parts = [
    mail.category && !mail.tags.includes('ga-reporter-feedback-notification')
      ? enumLabel(mail.category)
      : undefined,
    mail.offenderRiotId ? `About ${mail.offenderRiotId}` : undefined,
    mail.type === 'ACK_REQUIRED' ? 'Acknowledgment required in VALORANT' : undefined,
  ].filter((part): part is string => !!part);
  return parts.join(' · ') || 'Open to read the details Riot provided.';
}
export function unreadMailCount(mails: readonly RiotMail[]): number {
  return mails.filter((mail) => mail.state === 'NEW').length;
}
export function encodeMailboxCache(mails: readonly RiotMail[], fetchedAt = Date.now()): string {
  return JSON.stringify({ fetchedAt, mails: mails.slice(0, 50) });
}
export function decodeMailboxCache(raw: string | null | undefined): MailboxCache | undefined {
  if (!raw) return;
  try {
    const root = object(JSON.parse(raw)),
      fetchedAt = nullableNumber(root.fetchedAt);
    if (!fetchedAt || fetchedAt <= 0) return;
    const mails = array(root.mails)
      .map(object)
      .map((row): RiotMail | undefined => {
        const id = text(row.id),
          createdAt = nullableNumber(row.createdAt);
        if (!id || !createdAt) return;
        return {
          id: id.toLowerCase(),
          state: text(row.state).toUpperCase() || 'READ',
          type: text(row.type).toUpperCase() || 'MESSAGE',
          tags: array(row.tags).map((tag) => clean(tag)).filter(Boolean).slice(0, 12),
          createdAt,
          product: clean(row.product) || 'valorant',
          region: clean(row.region) || undefined,
          category: clean(row.category) || undefined,
          offenderRiotId: clean(row.offenderRiotId) || undefined,
          recipientType: clean(row.recipientType) || undefined,
          fields: scalarFields(row.fields),
        };
      })
      .filter((mail): mail is RiotMail => !!mail);
    return { fetchedAt, mails };
  } catch {
    return;
  }
}
