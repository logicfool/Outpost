const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8' };
const TEXT_ENCODER = new TextEncoder();
const MAX_BACKUP_BYTES = 2 * 1024 * 1024;
const MAX_PROFILE_BYTES = 64 * 1024;
const ID_PATTERN = /^[A-Za-z0-9_-]{16,128}$/;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{24,160}$/;

function json(value, status = 200, extra = {}) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { ...JSON_HEADERS, ...extra },
  });
}
function error(status, code, message) {
  return json({ ok: false, error: { code, message } }, status);
}
function bytes(text) {
  return TEXT_ENCODER.encode(text).byteLength;
}
function randomId(length = 12) {
  const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const values = crypto.getRandomValues(new Uint8Array(length));
  return [...values].map((value) => alphabet[value % alphabet.length]).join('');
}
async function sha256(text) {
  const digest = await crypto.subtle.digest('SHA-256', TEXT_ENCODER.encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}
function timingSafeEqual(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string' || left.length !== right.length) return false;
  let mismatch = 0;
  for (let index = 0; index < left.length; index++) mismatch |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return mismatch === 0;
}
function bearer(request) {
  const header = request.headers.get('authorization') || '';
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match?.[1] && TOKEN_PATTERN.test(match[1]) ? match[1] : undefined;
}
async function record(env, key) {
  const value = await env.OUTPOST_KV.get(key, 'text');
  if (!value) return undefined;
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
}
async function bodyText(request, limit) {
  const length = Number(request.headers.get('content-length') || 0);
  if (length > limit) throw Object.assign(new Error('too large'), { status: 413 });
  const text = await request.text();
  if (bytes(text) > limit) throw Object.assign(new Error('too large'), { status: 413 });
  return text;
}
function parseJson(text) {
  try {
    const value = JSON.parse(text);
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('not object');
    return value;
  } catch {
    throw Object.assign(new Error('invalid json'), { status: 400 });
  }
}

async function rateLimited(request, env, scope, limit, windowSeconds) {
  const ip = request.headers.get('cf-connecting-ip');
  if (!ip) return false;
  const bucket = Math.floor(Date.now() / (windowSeconds * 1000));
  const key = `rate:${scope}:${ip}:${bucket}`;
  const count = Number((await env.OUTPOST_KV.get(key, 'text')) || 0);
  if (count >= limit) return true;
  await env.OUTPOST_KV.put(key, String(count + 1), { expirationTtl: windowSeconds + 120 });
  return false;
}

function keyFor(kind, id) {
  return `${kind}:${id}`;
}
function validId(id) {
  return typeof id === 'string' && ID_PATTERN.test(id);
}
function publicData(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return;
  const text = JSON.stringify(input);
  if (bytes(text) > MAX_PROFILE_BYTES) return;
  if (input.format !== 'outpost-public-profile' || input.version !== 1) return;
  if (typeof input.owner === 'object' && input.owner !== null) return;
  return input;
}
function htmlEscape(value) {
  return String(value ?? '').replace(/[&<>'"]/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    "'": '&#39;',
    '"': '&quot;',
  })[character]);
}
function safeHttpImage(value) {
  return typeof value === 'string' && /^https:\/\//i.test(value) && value.length < 1000 ? value : '';
}
function oneLine(value, max = 120) {
  return typeof value === 'string' ? value.replace(/[\r\n\t]+/g, ' ').slice(0, max) : '';
}
function profileView(data) {
  const identity = data.identity && typeof data.identity === 'object' ? data.identity : {};
  const rank = data.rank && typeof data.rank === 'object' ? data.rank : {};
  const name = oneLine(identity.gameName, 60) || 'VALORANT player';
  const tag = oneLine(identity.tagLine, 20);
  const title = tag ? `${name} #${tag}` : name;
  const rankName = oneLine(rank.name, 40);
  const rr = Number.isFinite(rank.rr) ? ` · ${Math.max(0, Math.round(rank.rr))} RR` : '';
  const summary = rankName ? `${rankName}${rr}` : 'Public VALORANT profile';
  return {
    title,
    summary,
    image: safeHttpImage(rank.image),
    rankName,
    rr,
  };
}
function profilePage(id, data, origin) {
  const view = profileView(data);
  const canonical = `${origin}/p/${id}`;
  const description = `${view.summary} — shared through Outpost`;
  const image = view.image ? `<meta property="og:image" content="${htmlEscape(view.image)}">` : '';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${htmlEscape(view.title)} · Outpost</title>
<meta name="description" content="${htmlEscape(description)}">
<meta property="og:type" content="profile">
<meta property="og:title" content="${htmlEscape(view.title)}">
<meta property="og:description" content="${htmlEscape(description)}">
<meta property="og:url" content="${htmlEscape(canonical)}">
${image}
<style>
:root{color-scheme:dark;--bg:#070b14;--panel:#111827;--line:#263244;--text:#f8fafc;--muted:#9ca3af;--red:#ff4655}*{box-sizing:border-box}body{margin:0;min-height:100vh;background:var(--bg);color:var(--text);font-family:Inter,ui-sans-serif,system-ui,-apple-system,sans-serif;display:grid;place-items:center;padding:24px}main{width:min(560px,100%);background:linear-gradient(180deg,rgba(255,70,85,.12),transparent 38%),var(--panel);border:1px solid var(--line);border-radius:24px;padding:28px;box-shadow:0 24px 80px rgba(0,0,0,.35)}.eyebrow{color:var(--red);font-size:12px;font-weight:800;letter-spacing:.14em;text-transform:uppercase}h1{margin:12px 0 4px;font-size:clamp(30px,8vw,48px);line-height:1.02}.tag{color:var(--muted);font-size:20px}.rank{display:flex;align-items:center;gap:16px;margin:28px 0;padding:18px;border:1px solid var(--line);border-radius:16px;background:rgba(255,255,255,.04)}.rank img{width:64px;height:64px;object-fit:contain}.rank strong{display:block;font-size:24px}.rank span,.muted{color:var(--muted)}dl{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:24px 0}div.stat{padding:12px;border-radius:12px;background:rgba(255,255,255,.045)}dt{color:var(--muted);font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase}dd{margin:4px 0 0;font-size:19px;font-weight:800}footer{margin-top:28px;color:var(--muted);font-size:13px}a{color:#fff}.section{margin-top:22px}.section h2{font-size:15px;margin:0 0 10px}.rows{display:grid;gap:8px}.row{display:flex;justify-content:space-between;gap:12px;padding:10px 12px;border-radius:10px;background:rgba(255,255,255,.04);font-size:13px}.row span:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.row span:last-child{color:var(--muted);text-align:right;flex-shrink:0}@media(max-width:430px){main{padding:20px}dl{grid-template-columns:1fr 1fr}.rank img{width:52px;height:52px}}
</style>
</head>
<body><main>
<div class="eyebrow">Outpost public profile</div>
<h1>${htmlEscape(view.title)}</h1>
<div class="rank">${view.image ? `<img alt="" src="${htmlEscape(view.image)}">` : ''}<div><strong>${htmlEscape(view.rankName || 'VALORANT profile')}</strong><span>${htmlEscape(view.rr ? view.rr.trim() : 'Competitive profile')}</span></div></div>
${renderProfileSections(data)}
${detailSections(data)}
<footer>Shared through Outpost. Data visibility is controlled by the player.</footer>
</main></body></html>`;
}
function renderProfileSections(data) {
  const sections = [];
  const stats = data.stats && typeof data.stats === 'object' ? data.stats : {};
  const stat = (label, value) => {
    if (value === null || value === undefined || value === '') return;
    sections.push(`<div class="stat"><dt>${htmlEscape(label)}</dt><dd>${htmlEscape(value)}</dd></div>`);
  };
  stat('Win rate', stats.winRate);
  stat('Season record', stats.seasonRecord);
  stat('Peak', stats.peak);
  stat('Level', stats.level);
  stat('Matches', stats.matches);
  stat('Collection', stats.collection);
  if (!sections.length) return '<p class="muted">The player has not published additional stats.</p>';
  return `<dl>${sections.join('')}</dl>`;
}

function detailSections(data) {
  const html = [];
  const row = (left, right) => `<div class="row"><span>${htmlEscape(left)}</span><span>${htmlEscape(right)}</span></div>`;
  if (Array.isArray(data.matches) && data.matches.length) {
    const rows = data.matches.slice(0, 5).map((match) => {
      const result = oneLine(match?.result, 12) || 'UNKNOWN';
      const score = oneLine(match?.score, 20);
      const label = [oneLine(match?.map, 40), oneLine(match?.agent, 40)].filter(Boolean).join(' · ') || 'Match';
      const detail = [result, score, oneLine(match?.kda, 20)].filter(Boolean).join(' · ');
      return row(label, detail);
    });
    html.push(`<section class="section"><h2>Recent matches</h2><div class="rows">${rows.join('')}</div></section>`);
  }
  const owned = data.collection && Array.isArray(data.collection.owned) ? data.collection.owned : [];
  if (owned.length) {
    const rows = owned.slice(0, 24).map((item) => row(oneLine(item?.skin, 70) || 'Skin', [oneLine(item?.weapon, 40), oneLine(item?.value, 30)].filter(Boolean).join(' · ')));
    html.push(`<section class="section"><h2>Collection</h2><div class="rows">${rows.join('')}</div></section>`);
  }
  const equipped = data.collection && Array.isArray(data.collection.equipped) ? data.collection.equipped : [];
  if (equipped.length) {
    const rows = equipped.slice(0, 14).map((item) => row(oneLine(item?.weapon, 40) || 'Weapon', oneLine(item?.skin, 70)));
    html.push(`<section class="section"><h2>Equipped loadout</h2><div class="rows">${rows.join('')}</div></section>`);
  }
  if (data.premier && typeof data.premier === 'object') {
    const premier = data.premier;
    const rows = [
      premier.team ? row('Team', oneLine(premier.team, 80)) : '',
      premier.division ? row('Division', oneLine(premier.division, 20)) : '',
      premier.conference ? row('Conference', oneLine(premier.conference, 60)) : '',
      Number.isFinite(premier.points) ? row('Points', String(Math.max(0, Math.round(premier.points)))) : '',
      premier.record ? row('Record', oneLine(premier.record, 30)) : '',
    ].filter(Boolean);
    if (rows.length) html.push(`<section class="section"><h2>Premier</h2><div class="rows">${rows.join('')}</div></section>`);
  }
  return html.join('');
}

async function readJsonBody(request, limit) {
  return parseJson(await bodyText(request, limit));
}
async function backupRoutes(request, env, id) {
  if (!validId(id)) return error(400, 'BAD_ID', 'Invalid backup identifier.');
  const token = bearer(request);
  if (!token) return error(401, 'AUTH_REQUIRED', 'A backup access token is required.');
  const tokenHash = await sha256(token);
  const key = keyFor('backup', id);
  const existing = await record(env, key);
  if (request.method === 'GET') {
    if (!existing || existing.deleted) return error(404, 'NOT_FOUND', 'Backup not found.');
    if (!timingSafeEqual(existing.readTokenHash, tokenHash)) return error(403, 'FORBIDDEN', 'The backup token is invalid.');
    return json({
      ok: true,
      id,
      revision: existing.revision,
      updatedAt: existing.updatedAt,
      payload: existing.payload,
    });
  }
  if (request.method === 'DELETE') {
    if (!existing || existing.deleted) return error(404, 'NOT_FOUND', 'Backup not found.');
    if (!timingSafeEqual(existing.writeTokenHash, tokenHash)) return error(403, 'FORBIDDEN', 'The backup token is invalid.');
    await env.OUTPOST_KV.put(
      key,
      JSON.stringify({ deleted: true, deletedAt: Date.now(), writeTokenHash: existing.writeTokenHash }),
    );
    return json({ ok: true, deleted: true });
  }
  if (request.method !== 'PUT') return error(405, 'METHOD', 'Unsupported backup method.');
  if (await rateLimited(request, env, 'backup-write', 120, 3600))
    return error(429, 'RATE_LIMITED', 'Too many backup writes. Try again later.');
  if (existing && !timingSafeEqual(existing.writeTokenHash, tokenHash))
    return error(403, 'FORBIDDEN', 'The backup token is invalid.');
  const body = await readJsonBody(request, MAX_BACKUP_BYTES + 8192);
  if (body.format !== 'outpost-cloud-backup' || body.version !== 1)
    return error(400, 'FORMAT', 'Unsupported encrypted backup format.');
  if (typeof body.readToken !== 'string' || !TOKEN_PATTERN.test(body.readToken))
    return error(400, 'READ_TOKEN', 'A valid read token is required.');
  if (typeof body.payload !== 'string' || !body.payload.length || bytes(body.payload) > MAX_BACKUP_BYTES)
    return error(400, 'PAYLOAD', 'Encrypted backup payload is missing or too large.');
  if (existing?.deleted && body.recreate !== true)
    return error(409, 'DELETED', 'This cloud backup was deleted. Use an explicit sync to recreate it.');
  const revision = crypto.randomUUID();
  const baseRevision = typeof body.baseRevision === 'string' ? body.baseRevision : undefined;
  if (existing && !existing.deleted && baseRevision && existing.revision !== baseRevision)
    return error(409, 'REVISION', 'The cloud backup changed on another device. Download and merge it first.');
  const updatedAt = Date.now();
  await env.OUTPOST_KV.put(
    key,
    JSON.stringify({
      revision,
      updatedAt,
      writeTokenHash: tokenHash,
      readTokenHash: await sha256(body.readToken),
      payload: body.payload,
    }),
  );
  return json({ ok: true, id, revision, updatedAt });
}
async function profileRoutes(request, env, path, url) {
  const apiMatch = /^\/v1\/public-profiles(?:\/([A-Za-z0-9_-]{8,32}))?\/?$/.exec(path);
  const pageMatch = /^\/p\/([A-Za-z0-9_-]{8,32})\/?$/.exec(path);
  if (pageMatch) {
    const [, id] = pageMatch;
    const existing = await record(env, keyFor('profile', id));
    if (!existing || existing.deleted) return error(404, 'NOT_FOUND', 'Public profile not found.');
    return new Response(profilePage(id, existing.data, url.origin), {
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'public, max-age=60',
      },
    });
  }
  if (!apiMatch) return;
  const [, id] = apiMatch;
  if (request.method === 'POST' && !id) {
    const body = await readJsonBody(request, MAX_PROFILE_BYTES + 4096);
    const data = publicData(body.data);
    if (!data) return error(400, 'PROFILE', 'Invalid public profile payload.');
    if (typeof body.secret !== 'string' || !TOKEN_PATTERN.test(body.secret))
      return error(400, 'SECRET', 'A valid owner secret is required.');
    const requestedId = typeof body.id === 'string' && /^[A-Za-z0-9_-]{8,32}$/.test(body.id) ? body.id : undefined;
    if (body.id !== undefined && !requestedId) return error(400, 'BAD_ID', 'Invalid public profile identifier.');
    const secretHash = await sha256(body.secret);
    if (requestedId) {
      const existing = await record(env, keyFor('profile', requestedId));
      if (existing) {
        if (!timingSafeEqual(existing.secretHash, secretHash))
          return error(409, 'CONFLICT', 'A public profile already uses this identifier.');
        if (await rateLimited(request, env, 'profile-write', 60, 3600))
          return error(429, 'RATE_LIMITED', 'Too many public profile updates. Try again later.');
        const updatedAt = Date.now();
        await env.OUTPOST_KV.put(
          keyFor('profile', requestedId),
          JSON.stringify({ updatedAt, secretHash, data }),
        );
        return json({ ok: true, id: requestedId, path: `/p/${requestedId}`, updatedAt });
      }
    }
    if (await rateLimited(request, env, 'profile-create', 10, 3600))
      return error(429, 'RATE_LIMITED', 'Too many public profiles created. Try again later.');
    let publicId = requestedId ?? randomId();
    if (!requestedId)
      for (let attempt = 0; attempt < 5 && (await record(env, keyFor('profile', publicId))); attempt++)
        publicId = randomId();
    const updatedAt = Date.now();
    await env.OUTPOST_KV.put(
      keyFor('profile', publicId),
      JSON.stringify({ updatedAt, secretHash, data }),
    );
    return json({ ok: true, id: publicId, path: `/p/${publicId}`, updatedAt }, requestedId ? 200 : 201);
  }
  if (!id) return error(400, 'BAD_ID', 'A public profile id is required.');
  const key = keyFor('profile', id);
  const existing = await record(env, key);
  if (request.method === 'GET') {
    if (!existing || existing.deleted) return error(404, 'NOT_FOUND', 'Public profile not found.');
    return json({ ok: true, id, updatedAt: existing.updatedAt, data: existing.data });
  }
  const token = bearer(request);
  if (!token) return error(401, 'AUTH_REQUIRED', 'The public profile owner secret is required.');
  if (!existing) return error(404, 'NOT_FOUND', 'Public profile not found.');
  if (!timingSafeEqual(existing.secretHash, await sha256(token)))
    return error(403, 'FORBIDDEN', 'The public profile owner secret is invalid.');
  if (request.method === 'DELETE') {
    await env.OUTPOST_KV.put(
      key,
      JSON.stringify({ deleted: true, deletedAt: Date.now(), secretHash: existing.secretHash }),
    );
    return json({ ok: true, deleted: true });
  }
  if (request.method !== 'PUT') return error(405, 'METHOD', 'Unsupported public profile method.');
  if (await rateLimited(request, env, 'profile-write', 60, 3600))
    return error(429, 'RATE_LIMITED', 'Too many public profile updates. Try again later.');
  const body = await readJsonBody(request, MAX_PROFILE_BYTES + 4096);
  const data = publicData(body.data);
  if (!data) return error(400, 'PROFILE', 'Invalid public profile payload.');
  const updatedAt = Date.now();
  await env.OUTPOST_KV.put(key, JSON.stringify({ updatedAt, secretHash: existing.secretHash, data }));
  return json({ ok: true, id, updatedAt });
}
function cors(response) {
  const headers = new Headers(response.headers);
  headers.set('access-control-allow-origin', '*');
  headers.set('access-control-allow-methods', 'GET,PUT,POST,DELETE,OPTIONS');
  headers.set('access-control-allow-headers', 'authorization,content-type');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
async function route(request, env) {
  const url = new URL(request.url);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204 });
  if (url.pathname === '/health') return json({ ok: true, service: 'outpost-cloud', version: 1 });
  if (!env.OUTPOST_KV) return error(500, 'CONFIG', 'The OUTPOST_KV binding is missing.');
  if (/^\/v1\/backups\//.test(url.pathname)) {
    const id = decodeURIComponent(url.pathname.slice('/v1/backups/'.length).replace(/\/+$/, ''));
    return backupRoutes(request, env, id);
  }
  const profiles = await profileRoutes(request, env, url.pathname, url);
  if (profiles) return profiles;
  return error(404, 'NOT_FOUND', 'Route not found.');
}
export default {
  async fetch(request, env) {
    try {
      return cors(await route(request, env));
    } catch (cause) {
      if (cause?.status === 413) return cors(error(413, 'TOO_LARGE', 'The request body is too large.'));
      if (cause?.status === 400) return cors(error(400, 'BAD_JSON', 'The request body is not valid JSON.'));
      return cors(error(500, 'INTERNAL', 'The cloud service could not complete the request.'));
    }
  },
};
