const test = require('node:test');
const assert = require('node:assert/strict');
const { ID, MATCH, catalog, code } = require('./helpers.cjs');
const {
  groupMessageXml,
  joinGroupXml,
  leaveGroupXml,
  normalizeGroupRooms,
  splitMucJid,
  validMucRoom,
} = require('../.test-build/groupChat.js');
const { normalizeLive } = require('../.test-build/live.js');
const { normalizeParty } = require('../.test-build/party.js');

const MATCH_ROOM = '55555555-5555-4555-8555-555555555555-red@ares-coregame.ap1.pvp.net';
const PARTY_ROOM = '66666666-6666-4666-8666-666666666666@ares-parties.ap1.pvp.net';

test('match MUC join uses Riot match-token authentication and disables history', () => {
  assert.equal(
    joinGroupXml({ room: MATCH_ROOM, kind: 'match', token: 'match-token<&' }, ID),
    `<presence to="${MATCH_ROOM}/${ID}"><x xmlns="http://jabber.org/protocol/muc"><history maxstanzas="0"/></x><token xmlns="urn:riotgames:match:token">match-token&lt;&amp;</token></presence>`,
  );
});

test('party MUC join uses the party token as the room password', () => {
  assert.equal(
    joinGroupXml({ room: PARTY_ROOM, kind: 'party', token: 'party-token' }, ID),
    `<presence to="${PARTY_ROOM}/${ID}"><x xmlns="http://jabber.org/protocol/muc"><password>party-token</password></x></presence>`,
  );
  assert.equal(
    leaveGroupXml(PARTY_ROOM, ID),
    `<presence to="${PARTY_ROOM}/${ID}" type="unavailable"/>`,
  );
});

test('group message XML targets the bare room as groupchat and escapes content', () => {
  assert.equal(
    groupMessageXml('id<&', MATCH_ROOM, 'rush B <now> & gl'),
    `<message id="id&lt;&amp;" to="${MATCH_ROOM}" type="groupchat"><body>rush B &lt;now&gt; &amp; gl</body></message>`,
  );
});

test('MUC rooms are validated, normalized and deduplicated without accepting injection', () => {
  assert.equal(validMucRoom(MATCH_ROOM), MATCH_ROOM);
  assert.deepEqual(splitMucJid(`${MATCH_ROOM}/${ID}`), { room: MATCH_ROOM, nick: ID });
  assert.deepEqual(
    normalizeGroupRooms([
      { room: MATCH_ROOM, kind: 'match', token: 'one' },
      { room: MATCH_ROOM.toUpperCase(), kind: 'match', token: 'two' },
    ]),
    [{ room: MATCH_ROOM.toUpperCase(), kind: 'match', token: 'two' }],
  );
  for (const bad of ['not-a-jid', `${MATCH_ROOM}/resource`, `x@evil.example`, `x y@ares-coregame.ap1.pvp.net`])
    assert.throws(() => validMucRoom(bad), code('MUC_ROOM_INVALID'));
});

test('live match normalization retains team and all-player MUC room names only', () => {
  const game = normalizeLive(
    {
      MatchID: MATCH,
      MapID: 'Abyss',
      TeamMUCName: MATCH_ROOM,
      AllMUCName: '55555555-5555-4555-8555-555555555555-all@ares-coregame.ap1.pvp.net',
      TeamMatchToken: 'secret-token-that-must-not-enter-live-state',
      Players: [{ Subject: ID, TeamID: 'Blue', PlayerIdentity: { Subject: ID } }],
    },
    'in_game',
    MATCH,
    ID,
    catalog(),
  );
  assert.equal(game.teamMucName, MATCH_ROOM);
  assert.equal(game.allMucName, '55555555-5555-4555-8555-555555555555-all@ares-coregame.ap1.pvp.net');
  assert.equal('matchToken' in game, false);
  assert.equal(JSON.stringify(game).includes('secret-token'), false);
});

test('agent-select and party normalization retain their MUC room names', () => {
  const pregame = normalizeLive(
    {
      ID: MATCH,
      MapID: 'Abyss',
      MUCName: MATCH_ROOM,
      Players: [{ Subject: ID, TeamID: 'Blue', PlayerIdentity: { Subject: ID } }],
    },
    'agent_select',
    MATCH,
    ID,
    catalog(),
  );
  assert.equal(pregame.teamMucName, MATCH_ROOM);
  const party = normalizeParty(
    {
      ID: '66666666-6666-4666-8666-666666666666',
      MUCName: PARTY_ROOM,
      Members: [
        {
          Subject: ID,
          IsOwner: true,
          PlayerIdentity: { Subject: ID },
        },
      ],
    },
    '66666666-6666-4666-8666-666666666666',
    ID,
    catalog(),
  );
  assert.equal(party.mucName, PARTY_ROOM);
});
