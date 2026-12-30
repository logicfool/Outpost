import { array, nullableNumber, object, text, timestamp, uuid } from './validation';

export interface AccountPenalty {
  id: string;
  issuingMatchId?: string;
  expiresAt?: number;
  gamesRemaining?: number;
  effects: string[];
  warning?: string;
}

export interface PenaltyReport {
  penalties: AccountPenalty[];
  version?: number;
}

const EFFECTS: Record<string, string> = {
  QueueDelayEffect: 'Queue delay',
  QueueRestrictionEffect: 'Queue restriction',
  RankedRatingPenaltyEffect: 'Ranked RR penalty',
  GameBanEffect: 'Game ban',
  XPMultiplierEffect: 'Reduced XP',
  WarningEffect: 'Warning',
  PremierRestrictionEffect: 'Premier restriction',
};

function scalar(value: unknown): string | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return String(Math.round(value * 100) / 100);
  if (typeof value === 'boolean') return value ? 'yes' : 'no';
  if (typeof value === 'string' && value && value.length <= 40 && !value.includes('-')) return value;
  return undefined;
}

function effectDetail(raw: unknown): string | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const data = object(raw);
  const preferred = [
    ['DurationInMillis', 'duration', 60000],
    ['DurationSeconds', 'duration', 1],
    ['GamesRemaining', 'games', 1],
    ['Amount', 'amount', 1],
    ['Multiplier', 'multiplier', 1],
  ] as const;
  const parts: string[] = [];
  for (const [key, label, divisor] of preferred) {
    const value = nullableNumber(data[key]);
    if (value !== null && value > 0) parts.push(`${label} ${Math.ceil(value / divisor)}${key === 'DurationInMillis' ? ' min' : ''}`);
  }
  if (!parts.length) {
    for (const [key, value] of Object.entries(data).slice(0, 4)) {
      if (/^(id|type|version)$/i.test(key)) continue;
      const textValue = scalar(value);
      if (textValue) parts.push(`${key.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()} ${textValue}`);
      if (parts.length >= 2) break;
    }
  }
  return parts.length ? parts.join(' · ') : undefined;
}

export function normalizePenalties(raw: unknown): PenaltyReport {
  const root = object(raw);
  const penalties = array(root.Penalties)
    .map((entry) => {
      const data = object(entry);
      const effects = Object.entries(EFFECTS).flatMap(([key, label]) => {
        if (data[key] === null || data[key] === undefined) return [];
        const detail = effectDetail(data[key]);
        return [detail ? `${label} · ${detail}` : label];
      });
      const warning = object(data.WarningEffect);
      const warningText = text(warning.Message) || text(warning.WarningText) || undefined;
      const infraction = text(data.InfractionID),
        validInfraction = /^[a-f0-9-]{36}$/i.test(infraction) ? infraction.toLowerCase() : undefined,
        match = text(data.IssuingMatchID),
        validMatch = /^[a-f0-9-]{36}$/i.test(match) ? uuid(match) : undefined;
      return {
        id: text(data.ID) || validInfraction || validMatch || 'penalty',
        ...(validMatch ? { issuingMatchId: validMatch } : {}),
        ...(timestamp(data.Expiry) ? { expiresAt: timestamp(data.Expiry) } : {}),
        ...(nullableNumber(data.GamesRemaining) !== null
          ? { gamesRemaining: nullableNumber(data.GamesRemaining)! }
          : {}),
        effects,
        ...(warningText ? { warning: warningText } : {}),
      };
    })
    .filter((penalty) => !!(penalty.effects.length || penalty.warning || penalty.gamesRemaining));
  return {
    penalties,
    ...(nullableNumber(root.Version) !== null ? { version: nullableNumber(root.Version)! } : {}),
  };
}

export function penaltyActive(penalty: AccountPenalty, now = Date.now()): boolean {
  return (penalty.expiresAt ?? now + 1) > now || (penalty.gamesRemaining ?? 0) > 0;
}
