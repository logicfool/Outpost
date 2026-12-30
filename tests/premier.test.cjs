const test = require('node:test');
const assert = require('node:assert/strict');
const { RiotClient } = require('../.test-build/riot.js'),
  { HttpClient } = require('../.test-build/http.js'),
  { ID, session, response, catalog } = require('./helpers.cjs');
const {
  normalizePremierPlayer,
  normalizePremierRoster,
  premierWinRate,
} = require('../.test-build/premier.js');

const PUUID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ROSTER = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

test('premier player normalization validates the subject and roster id', () => {
  assert.equal(normalizePremierPlayer({ puuid: PUUID, rosterId: ROSTER }, PUUID), ROSTER);
  assert.equal(normalizePremierPlayer({ puuid: ROSTER, rosterId: ROSTER }, PUUID), undefined);
  assert.equal(normalizePremierPlayer({ puuid: PUUID, rosterId: '' }, PUUID), undefined);
});

test('premier roster normalization exposes season, members, matches, and tournaments', () => {
  const roster = normalizePremierRoster({
    rosterId: ROSTER,
    name: 'Outpost Five',
    tag: 'OP5',
    customization: {
      icon: 'icon-id',
      primaryColor: '(R=1.000000,G=0.275000,B=0.333000,A=1.000000)',
    },
    members: [
      { puuid: PUUID, role: 'OWNER', createdAt: 1766000000 },
      { puuid: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', role: 'MEMBER' },
    ],
    season: {
      id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      isEnrolled: true,
      conference: 'AP_SOUTH',
      division: 7,
      isProvisionalDivision: false,
      points: 486,
      wins: 5,
      gamesPlayed: 7,
      seasonMatchRoundWins: 78,
      seasonMatchRoundsPlayed: 139,
      matches: {
        one: {
          matchId: '11111111-1111-4111-8111-111111111111',
          startTime: 1766500000000,
          outcome: 'win',
          pointDeltas: { before: 437, after: 486, earned: 49 },
          opponentRosterID: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
        },
      },
      tournaments: {
        one: {
          tournamentId: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
          startTime: 1765400000000,
          placement: 3,
          pointDeltas: { earned: 120 },
        },
      },
    },
  });
  assert.equal(roster.name, 'Outpost Five');
  assert.equal(roster.primaryColor, '#FF4655');
  assert.equal(roster.members[0].role, 'OWNER');
  assert.equal(roster.members[0].joinedAt, 1766000000000);
  assert.equal(roster.season.conference, 'AP_SOUTH');
  assert.equal(roster.matches[0].pointsEarned, 49);
  assert.equal(roster.tournaments[0].placement, 3);
  assert.equal(premierWinRate(roster.season), 71.4);
});

test('premier history normalization reads Riot league and tournament match history', () => {
  const {
    normalizePremierMatchHistory,
  } = require('../.test-build/premier.js');
  const history = normalizePremierMatchHistory({
    leagueMatchHistory: [
      {
        matchId: '11111111-1111-4111-8111-111111111111',
        leaguePointsBefore: 437,
        leaguePointsAfter: 486,
        leaguePointsEarned: 49,
        startTime: 1766500000,
      },
    ],
    tournamentMatchHistory: [
      {
        tournamentId: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
        finalPlacement: 3,
        leaguePointsEarned: 120,
        startTime: 1765400000,
      },
    ],
  });
  assert.equal(history.matches[0].pointsEarned, 49);
  assert.equal(history.matches[0].startedAt, 1766500000000);
  assert.equal(history.tournaments[0].placement, 3);
});

test('premier eligibility, active season and crest normalization expose missing parity data', () => {
  const {
    normalizePremierCrests,
    normalizePremierEligibility,
    normalizePremierSeasonMeta,
  } = require('../.test-build/premier.js');
  assert.deepEqual(
    normalizePremierEligibility({
      accountVerificationStatus: true,
      rankedPlacementCompletionStatus: false,
      matchLimitReached: false,
      isOnProvidedRoster: true,
      playerRestrictions: { SMS_REQUIRED: true },
    }),
    {
      accountVerified: true,
      placementsComplete: false,
      matchLimitReached: false,
      onRoster: true,
      restrictions: ['SMS_REQUIRED'],
    },
  );
  const season = normalizePremierSeasonMeta({
    ID: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    Name: 'Season 2026 // Act I',
    IsActive: true,
    StartTime: '2026-01-01T00:00:00Z',
    EndTime: '2026-02-01T00:00:00Z',
    Events: [
      {
        ID: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
        Type: 'LEAGUE',
        StartDateTime: '2026-01-10T00:00:00Z',
        EndDateTime: '2026-01-11T00:00:00Z',
        SchedulePerConference: {
          AP_SOUTH: [{ StartTime: '2026-01-10T19:00:00+05:30', EndTime: '2026-01-10T20:00:00+05:30' }],
        },
        MapPoolMapIDs: ['map'],
        PointsRequiredToParticipate: 0,
      },
    ],
    Divisions: [{ Division: 7, DivisionName: 'Division 7', DivisionGroup: 'Contender' }],
    ChampionshipPointRequirement: 600,
    EnrollmentPhaseEndDateTime: '2026-01-05T00:00:00Z',
  }, 'AP_SOUTH');
  assert.equal(season.events[0].windows.length, 1);
  assert.equal(season.divisions[0].name, 'Division 7');
  const crests = normalizePremierCrests({
    seasons: {
      one: {
        seasonId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
        rosterName: 'Outpost Five',
        rosterTag: 'OP5',
        conference: 'AP_SOUTH',
        division: 8,
        points: 675,
        crest: 'PLAYOFFS',
        championshipPointRequirement: 600,
        gamesPlayedByEventType: { LEAGUE: 8 },
      },
    },
  });
  assert.equal(crests[0].crest, 'PLAYOFFS');
  assert.equal(crests[0].gamesByEventType.LEAGUE, 8);
});


test('premier overview reads roster, eligibility, active season, crests and match history endpoints', async () => {
  const calls = [],
    client = new RiotClient(
      session(),
      new HttpClient(async (url, init) => {
        const path = new URL(url).pathname;
        calls.push({ path, method: init.method ?? 'GET' });
        if (path === `/premier/v2/players/${ID}`)
          return response({ puuid: ID, rosterId: ROSTER });
        if (path === `/premier/v2/rosters/${ROSTER}/publicInfo`)
          return response({
            rosterId: ROSTER,
            name: 'Outpost Five',
            tag: 'OP5',
            customization: {},
            members: [{ puuid: ID, role: 'OWNER', createdAt: 1766000000 }],
            season: {
              id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
              isEnrolled: true,
              conference: 'AP_SOUTH',
              division: 7,
              points: 486,
              wins: 5,
              gamesPlayed: 7,
            },
          });
        if (path === '/premier/v1/player/eligibility')
          return response({
            accountVerificationStatus: true,
            rankedPlacementCompletionStatus: true,
            matchLimitReached: false,
            isOnProvidedRoster: true,
          });
        if (path === '/premier/v1/affinities/ap/premier-seasons/active')
          return response({ ID: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', IsActive: true });
        if (path === `/premier/v2/players/${ID}/crests`) return response({ seasons: {} });
        if (path === `/premier/v1/rosters/${ROSTER}/matchhistory`)
          return response({ leagueMatchHistory: [], tournamentMatchHistory: [] });
        if (path.includes('/name-service/')) return response([]);
        return response({}, 404);
      }),
      { version: async () => 'release-fixture' },
      catalog(),
    );
  const overview = await client.premierOverview(true);
  assert.equal(overview.name, 'Outpost Five');
  assert.equal(overview.eligibility.accountVerified, true);
  assert.equal(overview.activeSeason.id, 'dddddddd-dddd-4ddd-8ddd-dddddddddddd');
  assert.deepEqual(
    calls.map((call) => call.path),
    [
      `/premier/v2/players/${ID}`,
      `/premier/v2/rosters/${ROSTER}/publicInfo`,
      '/premier/v1/player/eligibility',
      '/premier/v1/affinities/ap/premier-seasons/active',
      `/premier/v2/players/${ID}/crests`,
      `/premier/v1/rosters/${ROSTER}/matchhistory`,
    ],
  );
});
