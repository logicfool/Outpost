const test = require('node:test');
const assert = require('node:assert/strict');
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
