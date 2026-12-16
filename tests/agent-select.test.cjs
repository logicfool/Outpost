const test = require('node:test'),
  assert = require('node:assert/strict');
const {
  ID,
  OTHER,
  SKIN,
  LEVEL,
  MATCH,
  session,
  response,
  catalog,
  code,
} = require('./helpers.cjs');
const { RiotClient } = require('../.test-build/riot.js');
const { HttpClient } = require('../.test-build/http.js');

const pregame = (selection = '', agent = '') => ({
  ID: MATCH,
  Teams: [
    {
      TeamID: 'Blue',
      Players: [player(ID, selection, agent, true), player(OTHER, 'locked', LEVEL)],
    },
    { TeamID: 'Red', Players: [] },
  ],
});
function player(subject, selection, agent, self = false) {
  return {
    Subject: subject,
    CharacterID: agent,
    CharacterSelectionState: selection,
    PregamePlayerState: 'joined',
    CompetitiveTier: 0,
    PlayerIdentity: {
      Subject: subject,
      PlayerCardID: '',
      PlayerTitleID: '',
      AccountLevel: self ? 100 : 40,
      Incognito: false,
      HideAccountLevel: false,
    },
  };
}
function agentCatalog() {
  const c = catalog();
  c.items[SKIN] = { id: SKIN, canonicalId: SKIN, name: 'Fixture Agent', kind: 'agent' };
  c.items[LEVEL] = { id: LEVEL, canonicalId: LEVEL, name: 'Other Agent', kind: 'agent' };
  return c;
}
function fixture(routes) {
  const calls = [];
  const client = new RiotClient(
    session(),
    new HttpClient(async (url, init) => {
      calls.push({ url, method: init.method ?? 'GET' });
      return routes(url, init.method ?? 'GET');
    }),
    { version: async () => 'release-fixture-1' },
    agentCatalog(),
  );
  return { client, calls };
}
function initialRoutes(action, updated = pregame()) {
  return (url, method) => {
    if (url.includes('/core-game/v1/players/')) return response({}, 404);
    if (url.includes('/pregame/v1/players/')) return response({ MatchID: MATCH });
    if (method === 'GET' && url.includes(`/pregame/v1/matches/${MATCH}`))
      return response(pregame());
    if (method === 'POST') return action ? action(url) : response(updated);
    throw Error(`unexpected ${method} ${url}`);
  };
}

test('agent selection posts only to the current pregame select endpoint and normalizes the roster', async () => {
  const { client, calls } = fixture(initialRoutes((url) => response(pregame('selected', SKIN))));
  const result = await client.selectAgent(MATCH, SKIN);
  const post = calls.find((call) => call.method === 'POST');
  assert.match(post.url, new RegExp(`/pregame/v1/matches/${MATCH}/select/${SKIN}$`));
  assert.equal(result.players.find((p) => p.self).agentId, SKIN);
  assert.equal(result.players.find((p) => p.self).selection, 'selected');
});

test('agent lock uses the lock endpoint rather than silently auto-locking a hover', async () => {
  const { client, calls } = fixture(initialRoutes((url) => response(pregame('locked', SKIN))));
  const result = await client.selectAgent(MATCH, SKIN, true);
  const post = calls.find((call) => call.method === 'POST');
  assert.match(post.url, new RegExp(`/pregame/v1/matches/${MATCH}/lock/${SKIN}$`));
  assert.equal(result.players.find((p) => p.self).selection, 'locked');
});

test('an already locked account is rejected before another agent action is sent', async () => {
  const { client, calls } = fixture(initialRoutes(null, pregame()));
  client.liveGame = async () => ({
    state: 'agent_select',
    matchId: MATCH,
    players: [
      { subject: ID, name: 'You', tag: '', self: true, teamId: 'Blue', selection: 'locked' },
    ],
  });
  await assert.rejects(client.selectAgent(MATCH, SKIN), code('AGENT_LOCKED'));
  assert.equal(calls.filter((call) => call.method === 'POST').length, 0);
});

test('pregame quit posts to the quit endpoint, accepts an empty response, and becomes idle', async () => {
  const { client, calls } = fixture(initialRoutes(() => new Response(null, { status: 204 })));
  const result = await client.quitPregame(MATCH);
  const post = calls.find((call) => call.method === 'POST');
  assert.match(post.url, new RegExp(`/pregame/v1/matches/${MATCH}/quit$`));
  assert.equal(result.state, 'idle');
});

test('foreign or non-pregame matches are rejected before a mutation request', async () => {
  const { client, calls } = fixture(initialRoutes(null, pregame()));
  client.liveGame = async () => ({ state: 'in_game', matchId: MATCH, players: [] });
  await assert.rejects(client.selectAgent(MATCH, SKIN), code('MATCH_SCOPE'));
  await assert.rejects(client.quitPregame(MATCH), code('MATCH_SCOPE'));
  assert.equal(calls.filter((call) => call.method === 'POST').length, 0);
});
