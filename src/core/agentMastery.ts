import type { Catalog, CatalogItem, Progression } from './types';
import { STARTER_AGENT_IDS } from './agentSelect';
import { array, number, object, safeImage, text } from './validation';

export interface MasteryReward {
  id: string;
  type: string;
  name: string;
  cost?: number;
  currency?: string;
  image?: string;
  wideImage?: string;
  weapon?: string;
  stat?: string;
  label?: string;
  text?: string;
  audio?: string;
  variant?: string;
  level?: number;
  color?: string;
}
export interface MasteryTrackLevel {
  level: number;
  cost?: number;
  rewards: MasteryReward[];
}
export interface AgentMasteryDefinition {
  agentId: string;
  name: string;
  maxLevel: number;
  image?: string;
  fullPortrait?: string;
  masteryIcon?: string;
  nameArt?: string;
  trackId: string;
  actTrackId?: string;
  actStages: { level: number; id: string }[];
  pointsPerLevel: number[];
  levels: MasteryTrackLevel[];
  totalCost?: number;
}
export interface AgentMasteryEntry {
  agentId: string;
  actLevel: number;
  previousActLevel: number;
  lifetimeLevel: number;
  points: number;
  pointsVersion?: number;
  slots: {
    hypeId?: string;
    backgroundId?: string;
    clipId?: string;
    borderId?: string;
  };
  tracks: { trackId: string; level: number }[];
}
export interface AgentMasteryProgress {
  agent: CatalogItem;
  definition?: AgentMasteryDefinition;
  owned: boolean;
  actLevel: number;
  previousActLevel: number;
  lifetimeLevel: number;
  points: number;
  progressIntoMp?: number;
  progressNeededMp?: number;
  nextActLevel?: number;
  progressMismatch?: boolean;
  legacyLevel?: number;
  legacyXp?: number;
}
const FALLBACK_POINTS_PER_LEVEL = [
  2000, 8500, 9300, 10500, 12000, 13800, 15800, 17900, 20100, 22500, 35000, 78000,
  205000, 418000,
  ...Array.from({ length: 16 }, () => 715000),
];
const uuid = (value: unknown) => {
  let id = text(value).trim().toLowerCase();
  if (/^[a-f0-9]{32}$/.test(id))
    id = `${id.slice(0, 8)}-${id.slice(8, 12)}-${id.slice(12, 16)}-${id.slice(16, 20)}-${id.slice(20)}`;
  return /^[a-f0-9-]{36}$/.test(id) && id !== '00000000-0000-0000-0000-000000000000'
    ? id
    : '';
};
const positiveCount = (value: unknown, max: number) => {
  if (value === undefined || value === null) return 0;
  const result = number(value, -1);
  return Number.isInteger(result) && result >= 0 && result <= max ? result : undefined;
};
export function normalizeBloomline(raw: unknown, subject?: string): AgentMasteryEntry[] {
  const responseSubject = uuid(object(raw).Subject);
  if (subject && responseSubject && responseSubject !== uuid(subject)) return [];
  const result: AgentMasteryEntry[] = [];
  for (const value of array(object(raw).Bonsais)) {
    const row = object(value),
      flourish = object(row.Flourish),
      agentId = uuid(row.BonsaiID),
      actLevel = positiveCount(flourish.ShortLevel, 10000),
      previousActLevel = positiveCount(flourish.PreviousShortLevel, 10000),
      longLevel = positiveCount(flourish.LongLevel, 10000),
      points = positiveCount(flourish.Points, 2_000_000_000);
    if (!agentId || actLevel === undefined || longLevel === undefined || points === undefined)
      continue;
    const tracks = array(row.TrackProgressList)
      .map(object)
      .map((track) => ({
        trackId: uuid(track.TrackID),
        level: positiveCount(track.TrackLevel, 10000) ?? 0,
      }))
      .filter((track) => track.trackId);
    const lifetimeLevel = Math.max(longLevel, ...tracks.map((track) => track.level), 0);
    if (actLevel > lifetimeLevel) continue;
    const slots: AgentMasteryEntry['slots'] = {
      ...(uuid(row.HypeID) ? { hypeId: uuid(row.HypeID) } : {}),
      ...(uuid(row.BackgroundID) ? { backgroundId: uuid(row.BackgroundID) } : {}),
      ...(uuid(row.ClipID) ? { clipId: uuid(row.ClipID) } : {}),
      ...(uuid(row.BorderID) ? { borderId: uuid(row.BorderID) } : {}),
    };
    if (!result.some((entry) => entry.agentId === agentId))
      result.push({
        agentId,
        actLevel,
        previousActLevel: previousActLevel ?? 0,
        lifetimeLevel,
        points,
        ...(positiveCount(flourish.PointsVersion, 1_000_000)
          ? { pointsVersion: positiveCount(flourish.PointsVersion, 1_000_000)! }
          : {}),
        slots,
        tracks,
      });
  }
  return result;
}
const reward = (raw: unknown): MasteryReward | undefined => {
  const r = object(raw),
    id = text(r.id).toLowerCase();
  if (!id) return undefined;
  const cost = number(r.cost, -1);
  return {
    id,
    type: text(r.type, 'reward'),
    name: text(r.name, 'Mastery reward'),
    ...(cost >= 0 ? { cost } : {}),
    ...(text(r.currency) ? { currency: text(r.currency) } : {}),
    ...(safeImage(r.displayIcon) || safeImage(r.fullIcon)
      ? { image: safeImage(r.displayIcon) ?? safeImage(r.fullIcon) }
      : {}),
    ...(safeImage(r.wideIcon) ? { wideImage: safeImage(r.wideIcon) } : {}),
    ...(text(r.weapon) ? { weapon: text(r.weapon) } : {}),
    ...(text(r.stat) ? { stat: text(r.stat) } : {}),
    ...(text(r.label) ? { label: text(r.label) } : {}),
    ...(text(r.text) ? { text: text(r.text) } : {}),
    ...(text(r.audio) ? { audio: text(r.audio) } : {}),
    ...(text(r.variant) ? { variant: text(r.variant) } : {}),
    ...(number(r.level, -1) >= 0 ? { level: number(r.level) } : {}),
    ...(text(r.color) ? { color: text(r.color) } : {}),
  };
};
export function normalizeAgentMasteryDefinitions(
  raw: unknown,
): Record<string, AgentMasteryDefinition> {
  const result: Record<string, AgentMasteryDefinition> = Object.create(null);
  for (const value of array(object(raw).data)) {
    const row = object(value),
      agentId = text(row.id).toLowerCase(),
      trackId = text(row.trackId).toLowerCase();
    if (!agentId || !trackId || agentId === '__proto__') continue;
    const act = object(row.actTrack),
      actTrackId = text(act.id).toLowerCase() || undefined;
    result[agentId] = {
      agentId,
      name: text(row.name, 'Agent'),
      maxLevel: Math.max(1, number(row.maxLevel, 30)),
      ...(safeImage(row.displayIcon) ? { image: safeImage(row.displayIcon) } : {}),
      ...(safeImage(row.fullPortrait) ? { fullPortrait: safeImage(row.fullPortrait) } : {}),
      ...(safeImage(row.masteryIcon) ? { masteryIcon: safeImage(row.masteryIcon) } : {}),
      ...(safeImage(row.nameArt) ? { nameArt: safeImage(row.nameArt) } : {}),
      trackId,
      ...(actTrackId ? { actTrackId } : {}),
      actStages: array(act.stages)
        .map(object)
        .map((stage) => ({ level: number(stage.level), id: text(stage.id).toLowerCase() }))
        .filter((stage) => stage.level > 0 && stage.id),
      pointsPerLevel: array(row.pointsPerLevel)
        .map((value) => number(value, -1))
        .filter((value) => value >= 0),
      levels: array(row.levels)
        .map(object)
        .map((level) => ({
          level: number(level.level),
          ...(number(level.cost, -1) >= 0 ? { cost: number(level.cost) } : {}),
          rewards: array(level.rewards).map(reward).filter(Boolean) as MasteryReward[],
        }))
        .filter((level) => level.level > 0),
      ...(number(row.totalCost, -1) >= 0 ? { totalCost: number(row.totalCost) } : {}),
    };
  }
  return result;
}
const cumulativeMp = (requirements: readonly number[], level: number) =>
  requirements.slice(0, Math.max(0, level)).reduce((sum, value) => sum + value, 0);
export function masteryProgress(
  level: number,
  points: number,
  definition?: AgentMasteryDefinition,
): { into: number; needed: number; nextLevel: number } | undefined {
  const requirements = definition?.pointsPerLevel.length
    ? definition.pointsPerLevel
    : FALLBACK_POINTS_PER_LEVEL;
  const maxLevel = definition?.maxLevel ?? 30;
  if (level < 0 || level >= maxLevel || level + 1 > requirements.length) return undefined;
  const start = cumulativeMp(requirements, level),
    end = cumulativeMp(requirements, level + 1);
  if (points < start || points >= end || end <= start) return undefined;
  return { into: points - start, needed: end - start, nextLevel: level + 1 };
}
export function agentMasteryRows(
  catalog: Catalog,
  progression?: Progression,
  collection: readonly CatalogItem[] = [],
): AgentMasteryProgress[] {
  const entries = new Map(progression?.agentMastery?.map((entry) => [entry.agentId, entry]) ?? []);
  const contracts = new Map(progression?.contracts.map((contract) => [contract.id.toLowerCase(), contract]));
  const ownedIds = new Set<string>();
  for (const item of collection)
    if (item.kind === 'agent') {
      ownedIds.add(item.id.toLowerCase());
      ownedIds.add(item.canonicalId.toLowerCase());
    }
  return Object.values(catalog.items)
    .filter((item) => item.kind === 'agent')
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((agent) => {
      const definition = catalog.agentMastery?.[agent.id.toLowerCase()];
      const entry = entries.get(agent.id.toLowerCase());
      const legacyDefinition = Object.values(catalog.contracts).find(
        (contract) =>
          contract.relationType?.toLowerCase() === 'agent' &&
          contract.relationId?.toLowerCase() === agent.id.toLowerCase(),
      );
      const legacy = legacyDefinition ? contracts.get(legacyDefinition.id.toLowerCase()) : undefined;
      const actLevel = entry?.actLevel ?? 0,
        points = entry?.points ?? 0,
        progress = masteryProgress(actLevel, points, definition);
      return {
        agent,
        ...(definition ? { definition } : {}),
        owned:
          STARTER_AGENT_IDS.has(agent.id.toLowerCase()) ||
          STARTER_AGENT_IDS.has(agent.canonicalId.toLowerCase()) ||
          ownedIds.has(agent.id.toLowerCase()) ||
          ownedIds.has(agent.canonicalId.toLowerCase()),
        actLevel,
        previousActLevel: entry?.previousActLevel ?? 0,
        lifetimeLevel: entry?.lifetimeLevel ?? 0,
        points,
        ...(progress
          ? {
              progressIntoMp: progress.into,
              progressNeededMp: progress.needed,
              nextActLevel: progress.nextLevel,
            }
          : { progressMismatch: points > 0 || actLevel > 0 }),
        ...(legacy ? { legacyLevel: legacy.level, legacyXp: legacy.xp } : {}),
      };
    });
}
