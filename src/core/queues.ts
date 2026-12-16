const QUEUES: Record<string, { name: string; rounds?: boolean }> = {
  abilitydraft: { name: 'Gauntlet: Glitched' },
  abilitydraftarena: { name: 'Gauntlet: Glitched' },
  aros_replication: { name: 'All Random One Site: Replication', rounds: true },
  botmatch: { name: 'Bot Match', rounds: true },
  competitive: { name: 'Competitive', rounds: true },
  custom: { name: 'Custom' },
  deathmatch: { name: 'Deathmatch' },
  dodgeball: { name: 'Knockout', rounds: true },
  fortcollins: { name: 'Retake', rounds: true },
  ggteam: { name: 'Escalation' },
  hurm: { name: 'Team Deathmatch' },
  newmap: { name: 'New Map', rounds: true },
  onefa: { name: 'Replication', rounds: true },
  premier: { name: 'Premier', rounds: true },
  skirmish: { name: 'Skirmish', rounds: true },
  skirmish2v2: { name: 'Skirmish: 2v2', rounds: true },
  skirmishascension1v1: { name: 'Skirmish: Ascension 1v1', rounds: true },
  skirmishascension2v2: { name: 'Skirmish: Ascension 2v2', rounds: true },
  snowball: { name: 'Snowball Fight' },
  spikerush: { name: 'Spike Rush', rounds: true },
  swiftplay: { name: 'Swiftplay', rounds: true },
  unrated: { name: 'Unrated', rounds: true },
  valaram: { name: 'All Random One Site', rounds: true },
};
const ALIASES: Record<string, string> = {
  '2v2': 'skirmish2v2',
  '2v2skirmish': 'skirmish2v2',
  allrandomonesite: 'valaram',
  aros: 'valaram',
  onesite: 'valaram',
};
export function queueKey(value: unknown): string {
  let key = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (key.startsWith('console_')) key = key.slice('console_'.length);
  return ALIASES[key] ?? key;
}
export function queueDisplayName(value: string): string {
  const key = queueKey(value);
  return (
    QUEUES[key]?.name ??
    (key && key !== 'unknown' ? key.charAt(0).toUpperCase() + key.slice(1) : 'Custom')
  );
}
export function isRoundQueue(value: unknown): boolean {
  return QUEUES[queueKey(value)]?.rounds === true;
}
export function isGauntletQueue(value: unknown): boolean {
  return ['abilitydraft', 'abilitydraftarena'].includes(queueKey(value));
}
export function isFreeForAllQueue(value: unknown): boolean {
  return queueKey(value) === 'deathmatch';
}
