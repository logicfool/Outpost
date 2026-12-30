const test = require('node:test');
const assert = require('node:assert/strict');
const {
  decodeMailboxCache,
  encodeMailboxCache,
  mailSummary,
  mailTitle,
  normalizeMailbox,
  unreadMailCount,
} = require('../.test-build/mailbox.js');
const { ID, OTHER } = require('./helpers.cjs');

test('mailbox normalization parses real report feedback defensively', () => {
  const mails = normalizeMailbox(
    [
      {
        mailId: 'facbd973-761f-4e5f-8ee6-c8e6e4e9d811',
        puuid: ID,
        message: JSON.stringify({
          product: 'valorant',
          category: 'COMMS_ABUSE_TEXT',
          recipientType: '',
          offenderRiotId: 'offender#tag',
        }),
        product: 'valorant',
        region: null,
        tags: ['ga-reporter-feedback-notification'],
        mailType: 'ACK_REQUIRED',
        state: 'NEW',
        createdAt: 1787817230000,
      },
      {
        mailId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        puuid: OTHER,
        message: '{}',
        state: 'NEW',
        createdAt: 1787817230001,
      },
    ],
    ID,
  );
  assert.equal(mails.length, 1);
  assert.equal(mailTitle(mails[0]), 'Report feedback');
  assert.match(mailSummary(mails[0]), /offender#tag/);
  assert.equal(unreadMailCount(mails), 1);
});

test('mailbox cache survives invalid JSON and preserves unread state', () => {
  const mails = normalizeMailbox(
    [
      {
        mailId: 'facbd973-761f-4e5f-8ee6-c8e6e4e9d811',
        puuid: ID,
        message: 'not-json',
        state: 'NEW',
        mailType: 'MESSAGE',
        createdAt: 1787817230000,
      },
    ],
    ID,
  );
  const decoded = decodeMailboxCache(encodeMailboxCache(mails, 1000));
  assert.equal(decoded.fetchedAt, 1000);
  assert.equal(decoded.mails[0].fields.message, 'not-json');
  assert.equal(decodeMailboxCache('{bad'), undefined);
});

test('mailbox uses the region SGP cluster and bearer-authenticated Riot path', async () => {
  const { RiotClient } = require('../.test-build/riot.js');
  const { HttpClient } = require('../.test-build/http.js');
  const { session, response, catalog } = require('./helpers.cjs');
  const calls = [];
  const client = new RiotClient(
    session(),
    new HttpClient(async (url) => {
      calls.push(url);
      return response([]);
    }),
    { version: async () => 'release-fixture' },
    catalog(),
  );
  assert.deepEqual(await client.mailbox(true), []);
  assert.equal(calls.length, 1);
  const url = new URL(calls[0]);
  assert.equal(url.host, 'apse1.pp.sgp.pvp.net');
  assert.equal(url.pathname, `/mailbox/v1/${ID}/product/valorant`);
  assert.equal(url.searchParams.get('count'), '50');
  assert.deepEqual(url.searchParams.getAll('includedStates'), ['NEW', 'READ', 'ACKNOWLEDGED']);
});
