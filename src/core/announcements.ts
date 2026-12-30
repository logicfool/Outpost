export interface AppAnnouncement {
  id: string;
  title: string;
  body: string;
  at: number;
}
/** Release announcements bundled with the installed app; updating them ships with the release they describe. */
export const APP_ANNOUNCEMENTS: AppAnnouncement[] = [
  {
    id: '2026-12-mail-premier-party',
    title: 'Riot mail, Premier and Party upgrades',
    body: 'Read Riot report feedback in Outpost, inspect Premier eligibility and crests, use safer party controls, and track full Agent Mastery reward tracks.',
    at: Date.UTC(2026, 11, 30),
  },
  {
    id: '2026-12-live-rank-console',
    title: 'Deeper live matches and console support',
    body: 'Live player inspection, final scoreboards, true peak RR, rank-up projections, PC, PlayStation and Xbox match data are now supported.',
    at: Date.UTC(2026, 11, 29),
  },
  {
    id: '2026-12-collection-mastery',
    title: 'Collection and mastery intelligence',
    body: 'Collection value, wishlist intelligence, bundle progress, shop statistics, medals and richer match progression are available throughout Outpost.',
    at: Date.UTC(2026, 11, 28),
  },
];
export function unseenAnnouncements(seenIds: readonly string[]): AppAnnouncement[] {
  const seen = new Set(seenIds);
  return APP_ANNOUNCEMENTS.filter((item) => !seen.has(item.id));
}
