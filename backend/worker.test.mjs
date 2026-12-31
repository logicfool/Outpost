import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.js';

class MemoryKV {
  constructor() {
    this.map = new Map();
  }
  async get(key, type) {
    const value = this.map.get(key);
    if (value === undefined) return null;
    if (type === 'text') return value;
    return JSON.parse(value);
  }
  async put(key, value) {
    this.map.set(key, value);
  }
  async delete(key) {
    this.map.delete(key);
  }
}
const env = () => ({ OUTPOST_KV: new MemoryKV() });
const call = (env, path, init = {}) => worker.fetch(new Request(`https://cloud.example${path}`, init), env);
const token = 'abcdefghijklmnopqrstuvwxyz123456';
const readToken = '123456abcdefghijklmnopqrstuvwxyz';
const backupId = 'backup-id-012345678901234567890123456789';
const payload = { format: 'outpost-cloud-backup', version: 1, readToken, payload: 'encrypted-payload' };

test('health check', async () => {
  const response = await call(env(), '/health');
  assert.equal(response.status, 200);
  assert.equal((await response.json()).service, 'outpost-cloud');
});

test('backup requires auth, writes, reads, rejects wrong token, and deletes', async () => {
  const kv = env();
  assert.equal((await call(kv, `/v1/backups/${backupId}`)).status, 401);
  const put = await call(kv, `/v1/backups/${backupId}`, {
    method: 'PUT',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  assert.equal(put.status, 200);
  const first = await put.json();
  assert.equal(first.ok, true);
  assert.equal((await call(kv, `/v1/backups/${backupId}`, { headers: { authorization: `Bearer ${token}` } })).status, 403);
  const get = await call(kv, `/v1/backups/${backupId}`, { headers: { authorization: `Bearer ${readToken}` } });
  assert.equal(get.status, 200);
  assert.equal((await get.json()).payload, 'encrypted-payload');
  const conflict = await call(kv, `/v1/backups/${backupId}`, {
    method: 'PUT',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ ...payload, baseRevision: 'stale' }),
  });
  assert.equal(conflict.status, 409);
  const update = await call(kv, `/v1/backups/${backupId}`, {
    method: 'PUT',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ ...payload, baseRevision: first.revision, payload: 'next' }),
  });
  assert.equal(update.status, 200);
  const wrongDelete = await call(kv, `/v1/backups/${backupId}`, { method: 'DELETE', headers: { authorization: `Bearer ${readToken}` } });
  assert.equal(wrongDelete.status, 403);
  const del = await call(kv, `/v1/backups/${backupId}`, { method: 'DELETE', headers: { authorization: `Bearer ${token}` } });
  assert.equal(del.status, 200);
  assert.equal((await call(kv, `/v1/backups/${backupId}`, { headers: { authorization: `Bearer ${readToken}` } })).status, 404);
  const automaticRecreate = await call(kv, `/v1/backups/${backupId}`, {
    method: 'PUT',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  assert.equal(automaticRecreate.status, 409);
  const explicitRecreate = await call(kv, `/v1/backups/${backupId}`, {
    method: 'PUT',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ ...payload, recreate: true }),
  });
  assert.equal(explicitRecreate.status, 200);
});

test('public profiles are owner-write/public-read and render escaped link-preview HTML', async () => {
  const kv = env();
  const secret = 'owner-secret-012345678901234567890123456789';
  const data = {
    format: 'outpost-public-profile',
    version: 1,
    identity: { gameName: 'Night <script>', tagLine: 'DEMO' },
    rank: { name: 'Diamond 2', rr: 67, image: 'https://media.valorant-api.com/example.png' },
    stats: { winRate: '61%', peak: 'Diamond 3' },
    matches: [{ map: 'Abyss <img>', agent: 'Jett', result: 'WIN', score: '13-8', kda: '21/9/4' }],
    collection: { equipped: [{ weapon: 'Vandal', skin: 'Prime <b>Vandal</b>' }] },
    premier: { team: 'Outpost <script>', division: '5', conference: 'EU Central', points: 620, record: '7W · 2L' },
  };
  const create = await call(kv, '/v1/public-profiles', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ secret, data }),
  });
  assert.equal(create.status, 201);
  const created = await create.json();
  assert.match(created.path, /^\/p\//);
  const get = await call(kv, `/v1/public-profiles/${created.id}`);
  assert.equal(get.status, 200);
  assert.equal((await get.json()).data.identity.gameName, 'Night <script>');
  const wrong = await call(kv, `/v1/public-profiles/${created.id}`, {
    method: 'PUT',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ data }),
  });
  assert.equal(wrong.status, 403);
  const page = await call(kv, `/p/${created.id}`);
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /og:title/);
  assert.match(html, /Night &lt;script&gt;/);
  assert.doesNotMatch(html, /<script>Night/);
  assert.match(html, /Abyss &lt;img&gt;/);
  assert.match(html, /Prime &lt;b&gt;Vandal&lt;\/b&gt;/);
  assert.match(html, /Outpost &lt;script&gt;/);
  assert.doesNotMatch(html, /<b>Vandal<\/b>/);
  const del = await call(kv, `/v1/public-profiles/${created.id}`, { method: 'DELETE', headers: { authorization: `Bearer ${secret}` } });
  assert.equal(del.status, 200);
  assert.equal((await call(kv, `/p/${created.id}`)).status, 404);
  const squat = await call(kv, '/v1/public-profiles', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ secret: token, data, id: created.id }),
  });
  assert.equal(squat.status, 409);
  const recreate = await call(kv, '/v1/public-profiles', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ secret, data, id: created.id }),
  });
  assert.equal(recreate.status, 200);
  assert.equal((await call(kv, `/p/${created.id}`)).status, 200);

  const deterministic = await call(kv, '/v1/public-profiles', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ secret, data, id: 'deterministic-profile-01' }),
  });
  assert.equal(deterministic.status, 200);
  const repeat = await call(kv, '/v1/public-profiles', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ secret, data, id: 'deterministic-profile-01' }),
  });
  assert.equal(repeat.status, 200);
  const conflict = await call(kv, '/v1/public-profiles', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ secret: token, data, id: 'deterministic-profile-01' }),
  });
  assert.equal(conflict.status, 409);
});
