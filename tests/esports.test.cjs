const test = require('node:test');
const assert = require('node:assert/strict');
const {
  EsportsClient,
  easternTimeToUtc,
  esportsLeague,
  filterEsportsMatches,
  parseVlrMatches,
} = require('../.test-build/esports.js');
const { HttpClient } = require('../.test-build/http.js');

const fixture = `
<div class="wf-label mod-large">Mon, January 11, 2027</div>
<div class="wf-card">
<a href="/800951/qt-dig-vs-gen-g-vct-2027-pacific-kickoff-ur1" class="wf-module-item match-item mod-color">
<div class="match-item-time">4:00 AM</div>
<div class="match-item-vs">
<div class="match-item-vs-team"><div class="match-item-vs-team-name"><div class="text-of"><span class="flag mod-jp"></span>QT DIG∞</div></div><div class="match-item-vs-team-score mod-upcoming">&ndash;</div></div>
<div class="match-item-vs-team"><div class="match-item-vs-team-name"><div class="text-of"><span class="flag mod-kr"></span>Gen.G</div></div><div class="match-item-vs-team-score mod-upcoming">&ndash;</div></div>
</div>
<div class="match-item-eta"><div class="ml"><div class="ml-status">Upcoming</div><div class="ml-eta">1w 4d</div></div></div>
<div class="match-item-event text-of"><div class="match-item-event-series text-of">Main Event&ndash;Upper Round 1</div>VCT 2027: Pacific Kickoff<div class="match-item-icon"><img src="//owcdn.net/img/event.png"></div></div>
</a>
</div>
<div class="wf-label mod-large">Sun, December 27, 2026</div>
<div class="wf-card">
<a href="/802310/fut-vs-ef-tesfed-gf" class="wf-module-item match-item mod-color">
<div class="match-item-time">6:00 AM</div>
<div class="match-item-vs">
<div class="match-item-vs-team mod-winner"><div class="match-item-vs-team-name"><div class="text-of"><span class="flag mod-tr"></span>FUT Esports</div></div><div class="match-item-vs-team-score">3</div></div>
<div class="match-item-vs-team"><div class="match-item-vs-team-name"><div class="text-of"><span class="flag mod-tr"></span>Eternal Fire</div></div><div class="match-item-vs-team-score">0</div></div>
</div>
<div class="match-item-eta"><div class="ml mod-completed"><div class="ml-status">Completed</div><div class="ml-eta mod-completed">3d 9h</div></div></div>
<div class="match-item-event text-of"><div class="match-item-event-series text-of">Main Event&ndash;Grand Final</div>TESFED Turkish Cup 2026<div class="match-item-icon"><img src="//owcdn.net/img/event.png"></div></div>
</a>
</div>`;

test('VLR cards parse teams, scores, events, status and exact Eastern timestamps', () => {
  const matches = parseVlrMatches(fixture, Date.UTC(2026, 11, 30), 10);
  assert.equal(matches.length, 2);
  assert.equal(matches[0].event, 'VCT 2027: Pacific Kickoff');
  assert.equal(matches[0].series, 'Main Event–Upper Round 1');
  assert.equal(matches[0].teams[0].name, 'QT DIG∞');
  assert.equal(matches[0].teams[1].flag, 'kr');
  assert.equal(matches[0].startAt, Date.UTC(2027, 0, 11, 9));
  assert.equal(matches[1].status, 'completed');
  assert.equal(matches[1].winner, 1);
  assert.equal(matches[1].teams[0].score, 3);
});

test('Eastern conversion honors North American daylight saving boundaries', () => {
  assert.equal(easternTimeToUtc(2026, 1, 9, 4, 0), Date.UTC(2026, 0, 9, 9));
  assert.equal(easternTimeToUtc(2026, 8, 16, 20, 20), Date.UTC(2026, 7, 17, 0, 20));
});

test('league filter recognizes VCT regions and preserves all other events only in all view', () => {
  const matches = parseVlrMatches(fixture, Date.UTC(2026, 11, 30), 10);
  assert.equal(esportsLeague('VCT 2027: Pacific Kickoff'), 'pacific');
  assert.equal(esportsLeague('VCT 2026: Game Changers Championship'), 'game-changers');
  assert.equal(filterEsportsMatches(matches, 'pacific').length, 1);
  assert.equal(filterEsportsMatches(matches, 'all').length, 2);
});

test('esports client caches VLR pages and truncates nothing under the large HTML limit', async () => {
  let calls = 0;
  const http = new HttpClient(async () => {
    calls++;
    return new Response(fixture, { status: 200, headers: { 'content-type': 'text/html' } });
  });
  const client = new EsportsClient(http);
  assert.equal((await client.schedule()).length, 2);
  assert.equal((await client.schedule()).length, 2);
  assert.equal(calls, 1);
});
