import { HttpClient } from './http';
import { AppError } from './validation';

export type EsportsStatus = 'upcoming' | 'live' | 'completed';
export interface EsportsTeam {
  name: string;
  flag?: string;
  score?: number;
}
export interface EsportsMatch {
  id: string;
  url: string;
  status: EsportsStatus;
  startAt?: number;
  timeLabel?: string;
  eta?: string;
  event: string;
  series?: string;
  icon?: string;
  teams: [EsportsTeam, EsportsTeam];
  winner?: 1 | 2;
}
export type EsportsLeague =
  | 'international'
  | 'americas'
  | 'emea'
  | 'pacific'
  | 'china'
  | 'game-changers'
  | 'challengers'
  | 'other';
const ORIGIN = 'https://www.vlr.gg';
const TAG = /<[^>]*>/g;
const decode = (value: string) =>
  value
    .replace(/&ndash;/gi, '–')
    .replace(/&mdash;/gi, '—')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code) || 32));
export const htmlText = (value: string) =>
  decode(value.replace(TAG, ' '))
    .replace(/\s+/g, ' ')
    .trim();
const attr = (attrs: string, name: string) =>
  attrs.match(new RegExp(`${name}=["']([^"']+)["']`, 'i'))?.[1] ?? '';
const classContent = (block: string, className: string) => {
  const re = new RegExp(
    `<div[^>]*class=["'][^"']*${className.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^"']*["'][^>]*>([\\s\\S]*?)</div>`,
    'i',
  );
  return block.match(re)?.[1] ?? '';
};
const numberText = (value: string) => {
  const text = htmlText(value).replace('–', '');
  return /^\d{1,2}$/.test(text) ? Number(text) : undefined;
};
const MONTHS: Record<string, number> = {
  january: 1,
  february: 2,
  march: 3,
  april: 4,
  may: 5,
  june: 6,
  july: 7,
  august: 8,
  september: 9,
  october: 10,
  november: 11,
  december: 12,
};
function nthSunday(year: number, month: number, ordinal: number) {
  const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  return 1 + ((7 - first) % 7) + (ordinal - 1) * 7;
}
/** Convert a VLR US-Eastern wall time to UTC using the post-2007 North American DST rules. */
export function easternTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
): number | undefined {
  if (!year || !month || !day || hour > 24 || minute > 59) return;
  const dstStart = nthSunday(year, 3, 2),
    dstEnd = nthSunday(year, 11, 1);
  const beforeStart = month < 3 || (month === 3 && day < dstStart),
    afterEnd = month > 11 || (month === 11 && day >= dstEnd),
    daylight = !beforeStart && !afterEnd;
  return Date.UTC(year, month - 1, day, hour, minute) + (daylight ? 4 : 5) * 3600000;
}
export function parseVlrDateTime(dateLabel: string, timeLabel: string): number | undefined {
  const date = htmlText(dateLabel).match(/(?:[A-Za-z]+,\s*)?([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})/),
    time = htmlText(timeLabel).match(/^(\d{1,2}):(\d{2})\s*([AP]M)$/i);
  if (!date || !time) return;
  const month = MONTHS[date[1]!.toLowerCase()];
  if (!month) return;
  let hour = Number(time[1]) % 12;
  if (time[3]!.toUpperCase() === 'PM') hour += 12;
  return easternTimeToUtc(Number(date[3]), month, Number(date[2]), hour, Number(time[2]));
}
function parseEta(eta: string, now: number): number | undefined {
  if (!eta || /live|ago/i.test(eta)) return;
  let total = 0;
  for (const match of eta.toLowerCase().matchAll(/(\d+)\s*([wdhm])/g)) {
    const value = Number(match[1]);
    total +=
      value *
      (match[2] === 'w' ? 7 * 86400000 : match[2] === 'd' ? 86400000 : match[2] === 'h' ? 3600000 : 60000);
  }
  return total > 0 ? now + total : undefined;
}
function timestampFrom(block: string, dateLabel: string, timeLabel: string, eta: string, now: number) {
  const raw = block.match(/data-utc-ts=["']([^"']+)["']/i)?.[1]?.trim();
  if (raw) {
    if (/^\d{9,13}$/.test(raw)) {
      const numeric = Number(raw);
      return numeric > 9999999999 ? numeric : numeric * 1000;
    }
    const stamp = raw.match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2})(?::\d{2})?$/);
    // VLR's datetime attribute is a US-Eastern wall time despite its name.
    if (stamp)
      return easternTimeToUtc(
        Number(stamp[1]),
        Number(stamp[2]),
        Number(stamp[3]),
        Number(stamp[4]),
        Number(stamp[5]),
      );
  }
  return parseVlrDateTime(dateLabel, timeLabel) ?? parseEta(eta, now);
}
function eventParts(block: string) {
  const series = htmlText(classContent(block, 'match-item-event-series'));
  const seriesAt = block.indexOf('match-item-event-series');
  if (seriesAt < 0) return { series: undefined, event: '' };
  const seriesClose = block.indexOf('</div>', seriesAt),
    iconClassAt = block.indexOf('match-item-icon', seriesClose),
    iconAt = iconClassAt >= 0 ? block.lastIndexOf('<div', iconClassAt) : -1;
  const event = htmlText(block.slice(seriesClose + 6, iconAt > seriesClose ? iconAt : undefined));
  return { series: series || undefined, event };
}
function parseCard(href: string, block: string, dateLabel: string, now: number): EsportsMatch | undefined {
  const id = href.match(/^\/(\d+)\//)?.[1];
  if (!id) return;
  const url = href.startsWith('http') ? href : ORIGIN + href;
  if (!url.startsWith(`${ORIGIN}/`)) return;
  const names = [...block.matchAll(/<div[^>]*class=["'][^"']*match-item-vs-team-name[^"']*["'][^>]*>[\s\S]*?<div[^>]*class=["']text-of["'][^>]*>([\s\S]*?)<\/div>/gi)].slice(0, 2),
    scoreHtml = [...block.matchAll(/<div[^>]*class=["'][^"']*match-item-vs-team-score[^"']*["'][^>]*>([\s\S]*?)<\/div>/gi)].slice(0, 2),
    winnerClasses = [...block.matchAll(/<div[^>]*class=["']([^"']*match-item-vs-team[^"']*)["'][^>]*>/gi)].slice(0, 2);
  if (names.length < 2) return;
  const teams = names.map((match, index): EsportsTeam => {
    const flag = match[1]!.match(/class=["'][^"']*flag\s+mod-([a-z0-9_-]+)/i)?.[1];
    return {
      name: htmlText(match[1]!) || 'TBD',
      ...(flag ? { flag } : {}),
      ...(numberText(scoreHtml[index]?.[1] ?? '') !== undefined
        ? { score: numberText(scoreHtml[index]?.[1] ?? '') }
        : {}),
    };
  }) as [EsportsTeam, EsportsTeam];
  const timeLabel = htmlText(classContent(block, 'match-item-time')) || undefined,
    statusText = htmlText(classContent(block, 'ml-status')).toLowerCase(),
    eta = htmlText(classContent(block, 'ml-eta')) || undefined,
    parts = eventParts(block),
    icon = block.match(/<div[^>]*class=["'][^"']*match-item-icon[^"']*["'][^>]*>[\s\S]*?<img[^>]+src=["']([^"']+)["']/i)?.[1],
    status: EsportsStatus = statusText.includes('live')
      ? 'live'
      : statusText.includes('completed') || (eta ?? '').toLowerCase().includes('ago')
        ? 'completed'
        : 'upcoming';
  return {
    id,
    url,
    status,
    ...(timestampFrom(block, dateLabel, timeLabel ?? '', eta ?? '', now)
      ? { startAt: timestampFrom(block, dateLabel, timeLabel ?? '', eta ?? '', now) }
      : {}),
    ...(timeLabel ? { timeLabel } : {}),
    ...(eta ? { eta } : {}),
    event: parts.event,
    ...(parts.series ? { series: parts.series } : {}),
    ...(icon ? { icon: icon.startsWith('//') ? `https:${icon}` : icon } : {}),
    teams,
    ...(teams[0].score !== undefined && teams[1].score !== undefined && teams[0].score !== teams[1].score
      ? { winner: teams[0].score! > teams[1].score! ? (1 as const) : (2 as const) }
      : winnerClasses[0]?.[1]?.includes('mod-winner')
        ? { winner: 1 as const }
        : winnerClasses[1]?.[1]?.includes('mod-winner')
          ? { winner: 2 as const }
          : {}),
  };
}
export function parseVlrMatches(html: string, now = Date.now(), limit = 60): EsportsMatch[] {
  const labels = [...html.matchAll(/<div[^>]*class=["'][^"']*wf-label\s+mod-large[^"']*["'][^>]*>([\s\S]*?)<\/div>/gi)],
    out: EsportsMatch[] = [],
    seen = new Set<string>();
  for (const [index, label] of labels.entries()) {
    const dateLabel = label[1]!,
      start = (label.index ?? 0) + label[0].length,
      end = index + 1 < labels.length ? labels[index + 1]!.index! : html.length,
      section = html.slice(start, end);
    for (const anchor of section.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
      const attrs = anchor[1]!,
        className = attr(attrs, 'class');
      if (!className.includes('wf-module-item') || !className.includes('match-item')) continue;
      const match = parseCard(attr(attrs, 'href'), anchor[2]!, dateLabel, now);
      if (match && !seen.has(match.id) && out.length < limit) {
        seen.add(match.id);
        out.push(match);
      }
    }
  }
  return out;
}
export function esportsLeague(event: string): EsportsLeague {
  const value = event.toLowerCase();
  if (value.includes('game changers')) return 'game-changers';
  if (value.includes('challengers')) return 'challengers';
  if (value.includes('americas')) return 'americas';
  if (value.includes('emea')) return 'emea';
  if (value.includes('pacific')) return 'pacific';
  if (value.includes('china')) return 'china';
  if (/masters|champions|international/.test(value)) return 'international';
  return 'other';
}
export function filterEsportsMatches(
  matches: readonly EsportsMatch[],
  league: EsportsLeague | 'all',
): EsportsMatch[] {
  return league === 'all' ? [...matches] : matches.filter((match) => esportsLeague(match.event) === league);
}
export class EsportsClient {
  private cache = new Map<string, { at: number; data: EsportsMatch[] }>();
  constructor(private http: HttpClient, private ttlMs = 5 * 60000) {}
  private async page(path: '/matches' | '/matches/results', fresh = false): Promise<EsportsMatch[]> {
    const cached = this.cache.get(path);
    if (!fresh && cached && Date.now() - cached.at < this.ttlMs) return cached.data;
    try {
      const response = await this.http.text(
        `${ORIGIN}${path}`,
        { headers: { accept: 'text/html,application/xhtml+xml' } },
        { maxResponseBytes: 512000 },
      );
      const matches = parseVlrMatches(String(response.data));
      this.cache.set(path, { at: Date.now(), data: matches });
      return matches;
    } catch (reason) {
      if (cached) return cached.data;
      if (reason instanceof AppError)
        throw new AppError(reason.code, 'VLR esports data is unavailable right now.', reason.retryAt, reason.status);
      throw reason;
    }
  }
  schedule(fresh = false) {
    return this.page('/matches', fresh);
  }
  results(fresh = false) {
    return this.page('/matches/results', fresh);
  }
}
