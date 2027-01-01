import { DEMO_ART } from './demoAssets';
import { DEMO_MATCH_ASSETS } from './demoMatchAssets';
import { DEMO_AGENT_INTEL } from './demoAgentIntel';
import { demoAnalysis, demoDuelStats } from './demoAnalysis';
import { DEMO_ACCESSORIES } from './demoAccessories';
import type {
  Account,
  Catalog,
  CatalogItem,
  MatchDetail,
  MatchPlayer,
  RoundOutcome,
  Section,
  Snapshot,
  StoreOffer,
} from './types';
import { CURRENCIES, ITEM_TYPES } from './normalize';
import type { MapRating } from './mapRatings';
export const DEMO_BUNDLE_ID = '00000000-0000-4000-8006-000000000001';
export const DEMO_ID = '00000000-0000-4000-8000-000000000001';
export const DEMO_ACCOUNT: Account = {
  puuid: DEMO_ID,
  gameName: 'Nightshift',
  tagLine: 'DEMO',
  region: 'ap',
  shard: 'ap',
  addedAt: 0,
  expiresAt: 0,
  demo: true,
};

const NAMES = [
  'Reaver Vandal',
  'Oni Phantom',
  'Ion Sheriff',
  'Prime Classic',
  'RGX 11z Pro Blade',
  'Sovereign Ghost',
  'Reaver Operator',
  'Spectrum Phantom',
  'Prime Vandal',
];
const RARITIES = [
  'Premium',
  'Deluxe',
  'Premium',
  'Select',
  'Exclusive',
  'Ultra',
  'Premium',
  'Exclusive',
];
const M = (n: number) => `00000000-0000-4000-8008-${String(n).padStart(12, '0')}`;
const OBJ = (n: number) => `00000000-0000-4000-8009-${String(n).padStart(12, '0')}`;
const DEMO_DAY = 86400000;
export function demoMissions(now: number): {
  missions: Record<string, import('./missionTypes').MissionDefinition>;
  objectives: Record<string, string>;
} {
  const actEnd = now + 20 * DEMO_DAY;
  const make = (
    n: number,
    title: string,
    directive: string,
    target: number,
    week: number,
    activatesAt: number,
  ): { definition: import('./missionTypes').MissionDefinition; directive: string } => ({
    definition: {
      id: M(n),
      title,
      kind: 'weekly',
      xpGrant: 34000,
      target,
      objectives: [{ id: OBJ(n), target }],
      activatesAt,
      expiresAt: actEnd,
      week,
      season: 'Demo',
      group: `Demo:${week}`,
    },
    directive,
  });
  const list = [
    make(
      1,
      'Get Headshots',
      'Get {Num} {Num}|plural(one=Headshot,other=Headshots)',
      50,
      1,
      now - 9 * DEMO_DAY,
    ),
    make(
      2,
      'Play Matches',
      'Play {Num} {Num}|plural(one=Match,other=Matches)',
      12,
      1,
      now - 9 * DEMO_DAY,
    ),
    make(
      3,
      'Use Abilities',
      'Use {Num} {Num}|plural(one=Ability,other=Abilities)',
      40,
      1,
      now - 9 * DEMO_DAY,
    ),
    make(
      4,
      'Pick Up Ultimate Orbs',
      'Pick Up {Num} Ultimate {Num}|plural(one=Orb,other=Orbs)',
      20,
      2,
      now - 2 * DEMO_DAY,
    ),
    make(
      5,
      'Get First Blood',
      'Get First Blood {Num} {Num}|plural(one=Time,other=Times)',
      8,
      2,
      now - 2 * DEMO_DAY,
    ),
    make(
      6,
      'Purchase Shields',
      'Purchase {Num} {Num}|plural(one=Shield,other=Shields)',
      25,
      2,
      now - 2 * DEMO_DAY,
    ),
    make(
      7,
      'Kill Players',
      'Kill {Num} {Num}|plural(one=Player,other=Players)',
      120,
      3,
      now + 5 * DEMO_DAY,
    ),
    make(8, 'Deal Damage', 'Deal {Num} Damage', 5000, 3, now + 5 * DEMO_DAY),
    make(
      9,
      'Plant or Defuse Spikes',
      'Plant or Defuse {Num} {Num}|plural(one=Spike,other=Spikes)',
      10,
      4,
      now + 12 * DEMO_DAY,
    ),
  ];
  return {
    missions: Object.fromEntries(list.map(({ definition }) => [definition.id, definition])),
    objectives: Object.fromEntries(
      list.map(({ definition, directive }) => [definition.objectives[0]!.id, directive]),
    ),
  };
}
export function demoCatalog(now = 0): Catalog {
  const items: Record<string, CatalogItem> = {};
  NAMES.forEach((name, index) => {
    const id = `00000000-0000-4000-8001-${String(index + 1).padStart(12, '0')}`;
    items[id] = {
      id,
      canonicalId: id,
      name,
      kind: 'skin',
      rarity: RARITIES[index],
      weapon: name.split(' ').at(-1),
      ...DEMO_ART.skins[name],
    };
  });
  AGENTS.forEach((name, index) => {
    const id = `00000000-0000-4000-8007-${String(index + 1).padStart(12, '0')}`;
    items[id] = {
      id,
      canonicalId: id,
      name,
      kind: 'agent',
      image: DEMO_ART.agents[name],
      ...DEMO_AGENT_INTEL[name],
    };
  });
  for (const item of DEMO_ACCESSORIES) items[item.id] = item;
  for (const item of [...DEMO_ART.cards, ...DEMO_ART.titles]) items[item.id] = item;
  for (const skin of Object.values(items).filter((i) => i.kind === 'skin'))
    for (const chroma of skin.chromas ?? [])
      items[chroma.id] = { ...skin, ...chroma, canonicalId: skin.id, kind: 'chroma' };
  const pointsPerLevel = [
    2000, 8500, 9300, 10500, 12000, 13800, 15800, 17900, 20100, 22500,
    ...Array.from({ length: 20 }, () => 35000),
  ];
  const agentMastery = Object.fromEntries(
    AGENTS.map((name, index) => {
      const n = index + 1,
        agentId = `00000000-0000-4000-8007-${String(n).padStart(12, '0')}`;
      return [
        agentId,
        {
          agentId,
          name,
          maxLevel: 30,
          image: DEMO_ART.agents[name],
          trackId: `00000000-0000-4000-8008-${String(n).padStart(12, '0')}`,
          actTrackId: `00000000-0000-4000-8009-${String(n).padStart(12, '0')}`,
          actStages: [4, 7, 10].map((level) => ({
            level,
            id: `00000000-0000-4000-8010-${String(n * 100 + level).padStart(12, '0')}`,
          })),
          pointsPerLevel,
          totalCost: 122500,
          levels: [5, 10, 15, 20, 25, 30].map((level, group) => ({
            level,
            cost: 18500 + group * 1000,
            rewards: Array.from({ length: 5 }, (_, rewardIndex) => {
              const item = DEMO_ACCESSORIES[(group + rewardIndex) % DEMO_ACCESSORIES.length]!;
              return {
                id: item.id,
                type:
                  item.kind === 'card' ? 'playerCard' : item.kind === 'title' ? 'playerTitle' : item.kind,
                name: item.name,
                cost: 2500 + rewardIndex * 500,
                currency: 'Kingdom Credits',
                ...(item.image ? { image: item.image } : {}),
              };
            }),
          })),
        },
      ];
    }),
  );
  return {
    items,
    bundles: {
      ...DEMO_ART.bundles,
      'demo-featured': {
        name: 'After-hours collection',
        image: DEMO_ART.bundles['2116a38e-4b71-f169-0d16-ce9289af4bfa']?.image,
        itemIds: Object.values(items)
          .filter((i) => i.kind === 'skin')
          .slice(0, 4)
          .map((i) => i.canonicalId),
        membershipSource: 'store',
      },
    },
    weapons: DEMO_MATCH_ASSETS.weapons,
    maps: { ...DEMO_ART.maps, ...DEMO_MATCH_ASSETS.maps },
    tiers: DEMO_ART.tiers,
    missions: demoMissions(now || Date.now()).missions,
    objectives: demoMissions(now || Date.now()).objectives,
    agentMastery,
    contracts: {
      'demo-pass': {
        id: 'demo-pass',
        name: 'After-hours battle pass',
        levels: Array.from({ length: 55 }, (_, i) => ({
          xp: i ? 28000 : 0,
          rewardId: i % 3 === 2 ? CURRENCIES.RP : DEMO_ACCESSORIES[i % DEMO_ACCESSORIES.length]!.id,
          rewardType: i % 3 === 2 ? 'Currency' : 'Item',
          rewardAmount: 1,
        })),
      },
      'demo-agent': {
        id: 'demo-agent',
        name: 'Jett contract',
        relationId: '00000000-0000-4000-8007-000000000001',
        relationType: 'Agent',
        levels: Array.from({ length: 10 }, (_, i) => ({
          xp: i ? 20000 : 0,
          rewardId: DEMO_ACCESSORIES[i % DEMO_ACCESSORIES.length]!.id,
          rewardType: 'Item',
          rewardAmount: 1,
        })),
      },
    },
    currentSeasonId: 'demo-v26-a5',
    seasons: {
      'demo-v26-a5': {
        name: 'V26 // ACT V',
        startsAt: (now || Date.now()) - 30 * 86400000,
        endsAt: (now || Date.now()) + 35 * 86400000,
      },
    },
    fetchedAt: 0,
  };
}

export function demoMapRatings(): MapRating[] {
  const agent = (id: string, name: string) => ({
    id,
    canonicalId: id,
    kind: 'agent' as const,
    name,
    image: DEMO_ART.agents[name],
  });
  const map = (
    n: number,
    mapId: string,
    rating: number,
    winRate: number,
    attack: number,
    defense: number,
    games: number,
    agents: ReturnType<typeof agent>[],
  ): MapRating => {
    const meta = Object.values(DEMO_ART.maps).find((value) => value.image?.includes(mapId));
    const best = {
      id: `00000000-0000-4000-80${String(30 + n)}-000000000001`,
      agent: agents[0],
      ratingBefore: Math.max(0, rating - 12),
      ratingAfter: rating,
      performance: 80 + n * 4,
      attackWinRatePct: attack,
      defenseWinRatePct: defense,
      outcome: 'Win' as const,
    };
    return {
      mapId,
      map: meta?.name ?? 'Map',
      mapImage: meta?.image,
      rating,
      performance: 62 + n * 5,
      winRatePct: winRate,
      attackWinRatePct: attack,
      defenseWinRatePct: defense,
      totalGames: games,
      topAgents: agents,
      bestMatch: best,
      recentMatches: [best],
    };
  };
  return [
    map(1, '7eaecc1b-4337-bbf6-6ab9-04b8f06b3319', 386.4, 58.5, 55.1, 61.8, 41, [
      agent('add6443a-41bd-e414-f6ad-e58d267f4e95', 'Jett'),
      agent('569fdd95-4d10-43ab-ca70-79becc718b46', 'Sage'),
    ]),
    map(2, 'd960549e-485c-e861-8d71-aa9d1aed12a2', 329.7, 53.8, 57.2, 50.6, 26, [
      agent('8e253930-4c05-31dd-1b6c-968525494517', 'Omen'),
    ]),
    map(3, '2c9d57ec-4431-9c5e-2939-8f9ef6dd5cba', 271.2, 48.3, 46.8, 49.5, 29, [
      agent('f94c3b30-42be-e959-889c-5aa313dba261', 'Raze'),
    ]),
  ];
}

export function demoParty(now: number): import('./partyTypes').Party {
  const art = demoCatalog(now);
  const card = Object.values(art.items).find((i) => i.kind === 'card');
  const mate = (n: number, name: string, tier: number, ready: boolean, owner: boolean) => ({
    subject: `00000000-0000-4000-800c-${String(n).padStart(12, '0')}`,
    name,
    tag: 'DEMO',
    self: n === 1,
    owner,
    ready,
    moderator: false,
    hidden: false,
    level: 180 + n * 24,
    card,
    tier,
    tierName: art.tiers[String(tier)]?.name ?? `Tier ${tier}`,
    tierImage: art.tiers[String(tier)]?.image,
    platform: 'PC',
    pings: [] as import('./partyTypes').PartyPing[],
  });
  return {
    id: '00000000-0000-4000-800d-000000000001',
    version: 3,
    state: 'DEFAULT',
    accessibility: 'CLOSED',
    queueId: 'competitive',
    eligibleQueues: ['competitive', 'unrated', 'swiftplay', 'spikerush', 'deathmatch'],
    ineligibleQueues: [],
    members: [
      mate(1, 'Nightshift', 21, true, true),
      mate(2, 'Corridor', 18, true, false),
      mate(3, 'Halfstep', 15, false, false),
    ],
    maxSize: 5,
    leaderId: '00000000-0000-4000-800c-000000000001',
    selfIsLeader: true,
    mucName: 'demo-party@ares-parties.ap1.pvp.net',
    invitedSubjects: [],
    requests: [],
    preferredGamePods: [],
    inQueue: false,
    observedAt: now,
  };
}
export function demoPartyFriends(now: number): import('./chatTypes').Friend[] {
  const card = Object.values(demoCatalog(now).items).find((i) => i.kind === 'card');
  const friend = (
    n: number,
    name: string,
    presence: import('./chatTypes').Friend['presence'],
    partySize = 1,
    partyId?: string,
  ) => ({
    subject: `00000000-0000-4000-800e-${String(n).padStart(12, '0')}`,
    jid: `00000000-0000-4000-800e-${String(n).padStart(12, '0')}@demo.pvp.net`,
    name,
    tag: 'DEMO',
    card,
    presence,
    presenceSource: 'valorant' as const,
    partySize,
    partyId,
    updatedAt: now,
  });
  const sharedParty = '00000000-0000-4000-800f-0000000000aa';
  return [
    friend(1, 'Lowtide', 'online', 2, sharedParty),
    friend(2, 'Brightline', 'away'),
    friend(3, 'Stairwell', 'online', 2, sharedParty),
    friend(4, 'Overpass', 'in_game'),
  ];
}
const QUEUES = ['competitive', 'competitive', 'unrated', 'swiftplay', 'competitive'];
export function makeDemo(now = Date.now()): {
  account: Account;
  snapshot: Snapshot;
  catalog: Catalog;
} {
  const catalog = demoCatalog(now),
    skins = Object.values(catalog.items).filter((i) => i.kind === 'skin');
  const ready = <T>(data: T): Section<T> => ({ status: 'ready', data, fetchedAt: now });
  const prices = [1775, 1275, 1775, 875, 4350, 2475, 1775, 2675];
  const offers: StoreOffer[] = skins.map((item, index) => ({
    id: item.id,
    item,
    prices: [{ currencyId: CURRENCIES.VP, symbol: 'VP', amount: prices[index] ?? 1775 }],
  }));
  const bundleOffers = offers.slice(0, 4).map((o, index) => ({
    ...o,
    prices: [{ currencyId: CURRENCIES.VP, symbol: 'VP', amount: [875, 700, 700, 525][index]! }],
  }));
  const bundleLines = bundleOffers.map((o) => ({
    offerId: o.id,
    itemId: o.item.id,
    canonicalItemId: o.item.canonicalId,
    name: o.item.name,
    itemTypeId: ITEM_TYPES.skin,
    quantity: 1,
    price: o.prices[0]!.amount,
  }));
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const dayEnd = startOfToday.getTime() - 60000,
    matchTimes = [dayEnd, dayEnd - 2 * 3600000, now - 26 * 3600000, now - 28 * 3600000, now - 52 * 3600000];
  const matches = ['Ascent', 'Lotus', 'Haven', 'Bind', 'Split'].map((map, index) => ({
    id: `00000000-0000-4000-8003-${String(index + 1).padStart(12, '0')}`,
    startedAt: matchTimes[index]!,
    queue: QUEUES[index]!,
    map,
    mapImage: DEMO_ART.maps[map]?.image,
    rrChange: QUEUES[index] === 'competitive' ? [22, -16, 18, 25, -13][index] : undefined,
    tierAfter: QUEUES[index] === 'competitive' ? 19 : undefined,
    rrAfter: QUEUES[index] === 'competitive' ? [67, 45, 61, 43, 18][index] : undefined,
  }));
  const act = (
    seasonId: string,
    name: string,
    tier: number,
    tierName: string,
    rr: number,
    wins: number,
    games: number,
    current = false,
  ) => ({
    peakTier: Math.min(27, tier + (current && tier ? 1 : 0)),
    peakName:
      DEMO_ART.tiers[String(Math.min(27, tier + (current && tier ? 1 : 0)))]?.name ?? tierName,
    peakImage: DEMO_ART.tiers[String(Math.min(27, tier + (current && tier ? 1 : 0)))]?.image,
    peakSmallArt: DEMO_ART.tiers[String(Math.min(27, tier + (current && tier ? 1 : 0)))]?.smallArt,
    seasonId,
    name,
    tier,
    tierName,
    image: DEMO_ART.tiers[String(tier)]?.image,
    rr,
    wins,
    games,
    current,
  });
  const competitive = [
    act('demo-v26-a5', 'V26 // ACT V', 19, 'DIAMOND 2', 67, 28, 46, true),
    act('demo-v26-a4', 'V26 // ACT IV', 20, 'DIAMOND 3', 12, 31, 58),
    act('demo-v25-a3', 'V25 // ACT III', 16, 'PLATINUM 2', 40, 22, 40),
  ];
  const unrated = [
    act('demo-v26-a5', 'V26 // ACT V', 0, 'Unrated', 0, 14, 25, true),
    act('demo-v26-a4', 'V26 // ACT IV', 0, 'Unrated', 0, 9, 19),
  ];
  const sum = (acts: typeof competitive, key: 'wins' | 'games') =>
    acts.reduce((total, a) => total + a[key], 0);
  const snapshot: Snapshot = {
    accountId: DEMO_ID,
    demo: true,
    fetchedAt: now,
    store: ready({
      daily: offers.slice(0, 4),
      dailyExpiresAt: now + 7 * 3600000 + 42 * 60000,
      clockOffsetMs: 0,
      fetchedAt: now,
      endpoint: 'demo',
      bundles: [
        {
          id: DEMO_BUNDLE_ID,
          catalogId: 'demo-featured',
          name: 'After-hours collection',
          prices: [{ currencyId: CURRENCIES.VP, symbol: 'VP', amount: 2800 }],
          expiresAt: now + 5 * 86400000,
          offers: bundleOffers,
          checkout: { lines: bundleLines, total: 2800, wholesaleOnly: true },
        },
      ],
      accessories: DEMO_ACCESSORIES.slice(0, 4).map((item) => ({
        id: item.id,
        item,
        prices: [
          { currencyId: CURRENCIES.KC, symbol: 'KC', amount: item.kind === 'buddy' ? 7500 : 4000 },
        ],
      })),
      accessoriesExpireAt: now + 2 * 86400000,
      nightMarket: {
        expiresAt: now + 8 * 86400000,
        offers: offers.slice(2, 8).map((o, index) => ({
          ...o,
          originalPrices: o.prices,
          prices: o.prices.map((p) => ({
            ...p,
            amount: Math.floor(p.amount * (1 - (25 + index * 3) / 100)),
          })),
          discountPercent: 25 + index * 3,
          seen: true,
        })),
      },
    }),
    wallet: ready([
      { currencyId: CURRENCIES.VP, symbol: 'VP', amount: 3420 },
      { currencyId: CURRENCIES.RP, symbol: 'RP', amount: 85 },
      { currencyId: CURRENCIES.KC, symbol: 'KC', amount: 6800 },
    ]),
    rank: ready({
      name: 'DIAMOND 2',
      tier: 19,
      image: DEMO_ART.tiers['19']?.image,
      rr: 67,
      wins: 28,
      games: 46,
      currentSeason: true,
      seasonId: 'demo-v26-a5',
      seasonName: 'V26 // ACT V',
      peak: {
        tier: 20,
        image: DEMO_ART.tiers['20']?.image,
        name: 'DIAMOND 3',
        seasonName: 'V26 // ACT IV',
      },
      career: [
        {
          queue: 'competitive',
          acts: competitive,
          wins: sum(competitive, 'wins'),
          games: sum(competitive, 'games'),
        },
        {
          queue: 'unrated',
          acts: unrated,
          wins: sum(unrated, 'wins'),
          games: sum(unrated, 'games'),
        },
      ],
    }),
    xp: ready({
      level: 143,
      xp: 3250,
      history: matches.map((match, index) => {
        const xpDelta = [22000, 4300, 3900, 4100, 3700][index]!,
          timePlayed = [3200, 3100, 2900, 3000, 2800][index]!,
          matchWin = index % 2 ? 0 : 800,
          missionCompletion = index === 0 ? 18000 : 0,
          roundXp = xpDelta - timePlayed - matchWin - missionCompletion;
        return {
          id: match.id,
          startedAt: match.startedAt + 40 * 60000,
          xpDelta,
          sources: [
            { id: 'time-played', amount: timePlayed },
            { id: 'match-win', amount: matchWin },
            { id: 'round-win', amount: roundXp },
            { id: 'mission-completion', amount: missionCompletion },
          ].filter((source) => source.amount > 0),
          startLevel: 142,
          startXp: 250,
          endLevel: 143,
          endXp: 3250,
          levelUps: index === 0 ? 1 : 0,
        };
      }),
    }),
    progression: ready({
      contracts: [
        {
          id: 'demo-pass',
          name: 'After-hours battle pass',
          level: 32,
          xp: 18600,
          nextLevelXp: 28000,
          nextReward: skins[5],
          currentBattlepass: true,
          totalProgression: 886600,
        },
        {
          id: 'demo-agent',
          name: 'Jett contract',
          level: 3,
          xp: 4200,
          nextLevelXp: 20000,
          nextReward: DEMO_ACCESSORIES[3],
          currentBattlepass: false,
        },
      ],
      agentMastery: [
        {
          agentId: '00000000-0000-4000-8007-000000000001',
          actLevel: 6,
          previousActLevel: 4,
          lifetimeLevel: 12,
          points: 60300,
          slots: {},
          tracks: [
            { trackId: '00000000-0000-4000-8008-000000000001', level: 12 },
          ],
        },
      ],
      missions: [
        { id: M(4), complete: false, expiresAt: now + 20 * 86400000, objectives: { [OBJ(4)]: 12 } },
        { id: M(5), complete: false, expiresAt: now + 20 * 86400000, objectives: { [OBJ(5)]: 3 } },
      ],
      weeklyRefillAt: now + 5 * 86400000,
      weeklyCheckpointAt: now - 2 * 86400000,
      npeCompleted: true,
      dailyTicket: {
        milestones: [
          { progress: 4, bonusApplied: false },
          { progress: 3, bonusApplied: true },
          { progress: 0, bonusApplied: false },
          { progress: 0, bonusApplied: false },
        ],
        refillsAt: now + 11 * 3600000,
      },
    }),
    collection: ready([
      ...skins.slice(4).map((item, index) => ({ ...item, favorite: index === 0 })),
      ...Object.values(catalog.items).filter((i) => ['buddy', 'card', 'title'].includes(i.kind)),
      ...Object.values(catalog.items)
        .filter((i) => i.kind === 'agent')
        .slice(0, 5),
    ]),
    loadout: ready({
      version: 1,
      card: DEMO_ART.cards[0],
      title: DEMO_ART.titles[0],
      guns: [
        { weapon: 'Phantom', skin: skins[7]! },
        { weapon: 'Ghost', skin: skins[5]! },
        { weapon: 'Melee', skin: skins[4]! },
      ],
    }),
    liveGame: ready({
      state: 'in_game',
      matchId: '00000000-0000-4000-8005-000000000001',
      map: 'Abyss',
      mapId: 'Abyss',
      progress: { source: 'match', observedAt: now, allyScore: 7, enemyScore: 5, roundNumber: 13 },
      mapImage: DEMO_ART.maps.Abyss?.image,
      teamMucName: 'demo-match-red@ares-coregame.ap1.pvp.net',
      allMucName: 'demo-match-all@ares-coregame.ap1.pvp.net',
      observedAt: now,
      queue: 'competitive',
      players: AGENTS.map((agent, i) => ({
        subject: i === 0 ? DEMO_ID : `00000000-0000-4000-8004-${String(i).padStart(12, '0')}`,
        self: i === 0,
        name: PLAYERS[i]!,
        tag: 'DEMO',
        teamId: i % 2 ? 'Red' : 'Blue',
        agent,
        agentImage: DEMO_ART.agents[agent],
        level: 50 + i * 3,
        card: DEMO_ART.cards[0],
        title: DEMO_ART.titles[0],
      })),
    }),
    matches: ready(matches),
  };
  return { account: DEMO_ACCOUNT, snapshot, catalog };
}
const DEMO_LEADERBOARD_IDENTITIES = new Map<string, { name: string; tag: string }>();

export function demoLeaderboard(
  options: {
    startIndex?: number;
    size?: number;
    query?: string;
  } = {},
): import('./leaderboard').Leaderboard {
  const catalog = demoCatalog(),
    start = Math.max(0, options.startIndex ?? 0),
    size = Math.max(1, Math.min(510, options.size ?? 20)),
    query = (options.query ?? '').trim().toLowerCase(),
    names = [
      'AstraNova',
      'VandalSage',
      'RadiantFox',
      'EntryKing',
      'OpDiff',
      'ClutchMuse',
      'LurkLord',
      'HeadshotHalo',
      'SiteAnchor',
      'DuelistDawn',
      'SmokeLine',
      'FlashPoint',
      'RetakeQueen',
      'EcoHunter',
      'OneTapNox',
      'Rotations',
      'PlantPilot',
      'DefuseDemon',
      'PeakPerform',
      'AimArchive',
      'CipherSonic',
      'Jettison',
      'Omenous',
      'SovaScope',
      'Breachline',
      'KilljoyJoy',
      'ReynaRising',
      'ViperPit',
      'RazeRush',
      'CypherCircuit',
    ],
    all = names.map((gameName, index) => {
      const tier = Math.max(24, 27 - Math.floor(index / 9)),
        meta = DEMO_ART.tiers[String(tier)],
        subject = `00000000-0000-4000-8100-${String(index + 1).padStart(12, '0')}`;
      DEMO_LEADERBOARD_IDENTITIES.set(subject, {
        name: gameName,
        tag: String(1000 + index * 37),
      });
      return {
        subject,
        gameName,
        tagLine: String(1000 + index * 37),
        leaderboardRank: index + 1,
        rankedRating: 835 - index * 7,
        wins: 171 - index * 3,
        competitiveTier: tier,
        tierName: meta?.name ?? 'Radiant',
        ...(meta?.image ? { tierImage: meta.image } : {}),
        card: DEMO_ART.cards[index % DEMO_ART.cards.length],
        title: DEMO_ART.titles[index % DEMO_ART.titles.length],
        banned: false,
        anonymized: false,
      };
    }),
    filtered = query ? all.filter((entry) => entry.gameName.toLowerCase().includes(query)) : all;
  return {
    seasonId: 'demo-v26-a5',
    totalPlayers: filtered.length,
    startIndex: start,
    ...(query ? { query } : {}),
    immortalStartingPage: 0,
    immortalStartingIndex: 0,
    topTierRRThreshold: 500,
    entries: filtered.slice(start, start + size),
  };
}
const AGENTS = [
  'Jett',
  'Omen',
  'Sova',
  'Killjoy',
  'Breach',
  'Reyna',
  'Viper',
  'Cypher',
  'Skye',
  'Raze',
];
const PLAYERS = [
  'Nightshift',
  'Lumen',
  'Kestrel',
  'Brix',
  'Solace',
  'Vanta',
  'Orbit',
  'Mako',
  'Quill',
  'Ferro',
];
const OUTCOMES: RoundOutcome[] = ['elimination', 'detonate', 'elimination', 'defuse', 'time'];
export function demoMatch(id: string, subject = DEMO_ID): MatchDetail {
  const match = makeDemo().snapshot.matches;
  const entry = match.status === 'ready' ? match.data.find((m) => m.id === id) : undefined;
  const index =
      match.status === 'ready'
        ? Math.max(
            0,
            match.data.findIndex((m) => m.id === id),
          )
        : 0,
    win = entry?.rrChange !== undefined ? entry.rrChange >= 0 : index % 2 === 0;
  const players: MatchPlayer[] = AGENTS.map((agent, i) => {
    const kills = 26 - i * 2 + ((i + index) % 3),
      deaths = 11 + ((i + index) % 4) * 3,
      assists = 3 + ((i + index) % 5),
      acs = 300 - i * 16;
    return {
      subject: i === 0 ? DEMO_ID : `00000000-0000-4000-8004-${String(i).padStart(12, '0')}`,
      name: PLAYERS[i]!,
      tag: i === 0 ? 'DEMO' : String(1000 + i * 137),
      teamId: i % 2 === 0 ? 'Blue' : 'Red',
      partyId:
        i === 0 || i === 2
          ? '00000000-0000-4000-8010-0000000000aa'
          : i === 1 || i === 3
            ? '00000000-0000-4000-8010-0000000000bb'
            : `00000000-0000-4000-8010-${String(0x100 + i).padStart(12, '0')}`,
      self:
        subject === (i === 0 ? DEMO_ID : `00000000-0000-4000-8004-${String(i).padStart(12, '0')}`),
      agent,
      agentImage: DEMO_ART.agents[agent],
      card: DEMO_ART.cards[0],
      title: DEMO_ART.titles[0],
      tierName: DEMO_ART.tiers[String(18 + (i % 6))]?.name,
      tierImage: DEMO_ART.tiers[String(18 + (i % 6))]?.image,
      level: 40 + i * 23,
      tier: 18 + (i % 6),
      kills,
      deaths,
      assists,
      score: acs * 21,
      acs,
      headshotPct: 16 + ((i * 7) % 15),
    };
  });
  if (!players.some((p) => p.subject === subject)) {
    const identity = DEMO_LEADERBOARD_IDENTITIES.get(subject),
      focusIndex =
        [...subject].reduce((sum, character) => sum + character.charCodeAt(0), 0) % players.length;
    players[focusIndex] = {
      ...players[focusIndex]!,
      subject,
      name: identity?.name ?? 'Demo player',
      tag: identity?.tag ?? 'DEMO',
      self: true,
    };
  }
  const target = entry?.queue === 'swiftplay' ? 5 : 13;
  const losingRounds = target === 5 ? (win ? 2 : 3) : win ? 8 : 9;
  const [blue, red] = win ? [target, losingRounds] : [losingRounds, target];
  let blueLeft = blue,
    redLeft = red;
  const rounds = Array.from({ length: blue + red }, (_, i) => {
    const last = i === blue + red - 1,
      blueWins = last
        ? win
        : blueLeft > (win ? 1 : 0) && (redLeft === (win ? 0 : 1) || (i * 7 + index) % 3 !== 0);
    if (blueWins) blueLeft--;
    else redLeft--;
    return {
      number: i + 1,
      winningTeam: blueWins ? 'Blue' : 'Red',
      outcome: OUTCOMES[(i + index) % OUTCOMES.length]!,
    };
  });
  const analysis = demoAnalysis(rounds, players, demoCatalog(), entry?.map ?? 'Ascent');
  const self = players.find((p) => p.self) ?? players[0]!,
    focus = players.some((p) => p.subject === subject) ? subject : self.subject;
  const duels = demoDuelStats(players, analysis, focus);
  const ownBlue = self.teamId === 'Blue';
  return {
    id,
    map: entry?.map ?? 'Ascent',
    mapImage: DEMO_ART.maps[entry?.map ?? 'Ascent']?.image,
    queue: entry?.queue ?? 'competitive',
    startedAt: entry?.startedAt ?? Date.now() - 3600000,
    durationMs: (38 + index * 3) * 60000 + 42000,
    agent: self.agent,
    agentImage: self.agentImage,
    kills: self.kills,
    deaths: self.deaths,
    assists: self.assists,
    acs: self.acs,
    headshotPct: self.headshotPct,
    result: win === ownBlue ? 'WIN' : 'LOSS',
    score: ownBlue ? `${blue} - ${red}` : `${red} - ${blue}`,
    teamId: self.teamId,
    teams: [
      { id: 'Blue', roundsWon: blue, won: win },
      { id: 'Red', roundsWon: red, won: !win },
    ],
    analysis,
    players: players.sort((a, b) => (b.score ?? 0) - (a.score ?? 0)),
    rounds,
    duels,
  };
}

export function demoPremier(subject = DEMO_ID): import('./premier').PremierOverview {
  const now = Date.now(),
    member = (
      id: string,
      name: string,
      tag: string,
      role: 'OWNER' | 'MEMBER',
      offset: number,
    ): import('./premier').PremierMember => ({
      subject: id,
      name,
      tag,
      role,
      joinedAt: now - offset * 86400000,
      card: DEMO_ART.cards[0],
    });
  return {
    rosterId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    eligibility: {
      accountVerified: true,
      placementsComplete: true,
      matchLimitReached: false,
      onRoster: true,
      restrictions: [],
    },
    activeSeason: {
      id: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
      name: 'Season 2026 // Act I',
      start: now - 30 * 86400000,
      end: now + 28 * 86400000,
      active: true,
      events: [
        {
          id: '88888888-8888-4888-8888-888888888888',
          type: 'LEAGUE',
          start: now + 86400000,
          end: now + 90000000,
          mapIds: [],
          pointsRequired: 0,
          windows: [
            { start: now + 86400000, end: now + 90000000 },
            { start: now + 4 * 86400000, end: now + 4 * 86400000 + 3600000 },
          ],
        },
      ],
      divisions: [
        { division: 7, name: 'Division 7', group: 'Contender', eventPreset: 'Standard' },
      ],
      championshipPointRequirement: 600,
      enrollmentStart: now - 7 * 86400000,
      enrollmentEnd: now + 5 * 86400000,
    },
    crests: [
      {
        seasonId: '99999999-9999-4999-8999-999999999999',
        rosterId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        rosterName: 'Outpost Five',
        rosterTag: 'OP5',
        conference: 'AP_SOUTH',
        division: 8,
        points: 675,
        crest: 'PLAYOFFS',
        championshipPointRequirement: 600,
        gamesByEventType: { LEAGUE: 8, TOURNAMENT: 2 },
      },
    ],
    name: 'Outpost Five',
    tag: 'OP5',
    primaryColor: '#FF4655',
    secondaryColor: '#38E8C6',
    tertiaryColor: '#111827',
    members: [
      member(subject, 'Nightshift', 'DEMO', 'OWNER', 150),
      member('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Lumen', 'DEMO', 'MEMBER', 145),
      member('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'VandalSage', 'DEMO', 'MEMBER', 120),
      member('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'Rotations', 'DEMO', 'MEMBER', 98),
      member('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'SiteAnchor', 'DEMO', 'MEMBER', 77),
    ],
    season: {
      id: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
      enrolled: true,
      conference: 'AP_SOUTH',
      division: 7,
      provisional: false,
      points: 486,
      wins: 5,
      gamesPlayed: 7,
      roundWins: 78,
      roundsPlayed: 139,
      crest: 'COMPETITOR',
      plating: 'QUALIFIED',
    },
    matches: [
      {
        id: '11111111-1111-4111-8111-111111111111',
        startedAt: now - 2 * 86400000,
        outcome: 'win',
        pointsBefore: 437,
        pointsAfter: 486,
        pointsEarned: 49,
        opponentRosterId: '22222222-2222-4222-8222-222222222222',
      },
      {
        id: '33333333-3333-4333-8333-333333333333',
        startedAt: now - 9 * 86400000,
        outcome: 'loss',
        pointsBefore: 455,
        pointsAfter: 437,
        pointsEarned: -18,
        opponentRosterId: '44444444-4444-4444-8444-444444444444',
      },
      {
        id: '55555555-5555-4555-8555-555555555555',
        startedAt: now - 16 * 86400000,
        outcome: 'win',
        pointsBefore: 409,
        pointsAfter: 455,
        pointsEarned: 46,
        opponentRosterId: '66666666-6666-4666-8666-666666666666',
      },
    ],
    tournaments: [
      {
        id: '77777777-7777-4777-8777-777777777777',
        startedAt: now - 24 * 86400000,
        placement: 3,
        pointsEarned: 120,
      },
    ],
  };
}

export function demoMailbox(subject = DEMO_ID): import('./mailbox').RiotMail[] {
  const now = Date.now();
  return [
    {
      id: 'facbd973-761f-4e5f-8ee6-c8e6e4e9d811',
      state: 'NEW',
      type: 'ACK_REQUIRED',
      tags: ['ga-reporter-feedback-notification'],
      createdAt: now - 2 * 3600000,
      product: 'valorant',
      category: 'COMMS_ABUSE_TEXT',
      offenderRiotId: 'ReportedPlayer#DEMO',
      recipientType: '',
      fields: {
        product: 'valorant',
        category: 'COMMS_ABUSE_TEXT',
        offenderRiotId: 'ReportedPlayer#DEMO',
      },
    },
    {
      id: 'facbd973-761f-4e5f-8ee6-c8e6e4e9d812',
      state: 'READ',
      type: 'MESSAGE',
      tags: ['ga-system-notification'],
      createdAt: now - 2 * 86400000,
      product: 'valorant',
      category: 'ACCOUNT_UPDATE',
      fields: {
        product: 'valorant',
        category: 'ACCOUNT_UPDATE',
      },
    },
  ];
}

export function demoEsportsSchedule(): import('./esports').EsportsMatch[] {
  const now = Date.now();
  return [
    {
      id: '900001',
      url: 'https://www.vlr.gg/',
      status: 'live',
      startAt: now - 25 * 60000,
      timeLabel: 'Live',
      event: 'VCT 2027: Pacific Kickoff',
      series: 'Main Event–Upper Round 1',
      teams: [
        { name: 'Gen.G', flag: 'kr', score: 1 },
        { name: 'ZETA DIVISION', flag: 'jp', score: 0 },
      ],
    },
    {
      id: '900002',
      url: 'https://www.vlr.gg/',
      status: 'upcoming',
      startAt: now + 5 * 3600000,
      timeLabel: 'Today',
      eta: '5h',
      event: 'VCT 2027: Americas Kickoff',
      series: 'Main Event–Upper Round 1',
      teams: [
        { name: 'LOUD', flag: 'br' },
        { name: 'Sentinels', flag: 'us' },
      ],
    },
    {
      id: '900003',
      url: 'https://www.vlr.gg/',
      status: 'upcoming',
      startAt: now + 86400000,
      timeLabel: 'Tomorrow',
      eta: '1d',
      event: 'VCT 2027: EMEA Kickoff',
      series: 'Main Event–Upper Round 2',
      teams: [
        { name: 'Fnatic', flag: 'gb' },
        { name: 'Team Heretics', flag: 'es' },
      ],
    },
  ];
}
export function demoEsportsResults(): import('./esports').EsportsMatch[] {
  const now = Date.now();
  return [
    {
      id: '900101',
      url: 'https://www.vlr.gg/',
      status: 'completed',
      startAt: now - 4 * 3600000,
      event: 'VCT 2027: China Kickoff',
      series: 'Main Event–Upper Round 1',
      teams: [
        { name: 'EDward Gaming', flag: 'cn', score: 2 },
        { name: 'Bilibili Gaming', flag: 'cn', score: 1 },
      ],
      winner: 1,
    },
    {
      id: '900102',
      url: 'https://www.vlr.gg/',
      status: 'completed',
      startAt: now - 86400000,
      event: 'VCT 2026: Game Changers Championship',
      series: 'Playoffs–Grand Final',
      teams: [
        { name: 'Shopify Rebellion GC', flag: 'us', score: 3 },
        { name: 'G2 Gozen', flag: 'eu', score: 1 },
      ],
      winner: 1,
    },
  ];
}
