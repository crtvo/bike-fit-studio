// Device sync for transfer.html. Stores builds that were already encrypted in the browser and hands
// back whatever changed since a device last asked. It never sees the sync code or a readable build.
//
// The room id is derived from the 100-bit sync code, so knowing it is the permission. The Origin check
// only stops other websites. Creating rooms is open to anyone, so the caps below bound what a stranger
// could store: 25 rooms x 300 items x 64 KB stays under the free plan's 500 MB database.

const MAX_ROOMS = 25;
const MAX_ITEMS = 300;
const MAX_ITEM_CHARS = 64_000;
const MAX_CHANGES = 20; // The free plan allows 50 database queries per request.
const PAGE = 50;
const MAX_BODY_BYTES = 1_500_000;
const HEX = /^[0-9a-f]{64}$/;

function isAllowedOrigin(origin, env) {
  return origin === env.ALLOWED_ORIGIN || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}

async function sha256(text) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Reads the body but gives up as soon as it passes the limit, whatever Content-Length says.
async function readLimited(request) {
  if (Number(request.headers.get('Content-Length')) > MAX_BODY_BYTES) return null;
  if (!request.body) return '';
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}

const isRev = (n) => Number.isSafeInteger(n) && n >= 0;
const isChange = (c) => c && HEX.test(c.id) && isRev(c.base) && typeof c.data === 'string' && c.data.length > 0 && c.data.length <= MAX_ITEM_CHARS;

async function createRoom(room, env, reply) {
  const { results } = await env.DB.prepare(
    `INSERT INTO rooms (room) SELECT ?1 WHERE (SELECT COUNT(*) FROM rooms) < ${MAX_ROOMS} ON CONFLICT DO NOTHING RETURNING room`
  ).bind(room).all();
  if (results.length) return reply(200, { ok: true });
  return reply(409, { ok: false, code: 'ROOMS_FULL', error: 'No more sync codes can be made right now.' });
}

async function sync(room, body, env, reply) {
  const changes = body.changes === undefined ? [] : body.changes;
  if (!isRev(body.since) || !Array.isArray(changes) || changes.length > MAX_CHANGES || !changes.every(isChange)) {
    return reply(400, { ok: false, code: 'BAD_REQUEST', error: 'That sync request was not valid.' });
  }

  // One transaction. A change is stored only if the item is new or still at the version the device
  // last saw (base); otherwise the device gets the newer version below and sorts it out.
  const write = env.DB.prepare(
    `INSERT INTO items (room, id, rev, data)
     SELECT ?1, ?2, (SELECT COALESCE(MAX(rev), 0) + 1 FROM items WHERE room = ?1), ?4
     WHERE EXISTS (SELECT 1 FROM rooms WHERE room = ?1)
       AND (EXISTS (SELECT 1 FROM items WHERE room = ?1 AND id = ?2)
            OR (SELECT COUNT(*) FROM items WHERE room = ?1) < ${MAX_ITEMS})
     ON CONFLICT (room, id) DO UPDATE SET rev = excluded.rev, data = excluded.data WHERE items.rev = ?3
     RETURNING id, rev`
  );
  const results = await env.DB.batch([
    env.DB.prepare('SELECT 1 FROM rooms WHERE room = ?').bind(room),
    ...changes.map((c) => write.bind(room, c.id, c.base, c.data)),
    env.DB.prepare(`SELECT id, rev, data FROM items WHERE room = ? AND rev > ? ORDER BY rev LIMIT ${PAGE + 1}`).bind(room, body.since),
    env.DB.prepare('SELECT COUNT(*) AS n FROM items WHERE room = ?').bind(room),
  ]);
  if (!results[0].results.length) return reply(404, { ok: false, code: 'NO_ROOM', error: 'That sync code is not known.' });

  const items = results[changes.length + 1].results;
  const more = items.length > PAGE;
  if (more) items.pop();
  return reply(200, {
    ok: true,
    accepted: results.slice(1, changes.length + 1).flatMap((r) => r.results),
    items,
    since: items.length ? items[items.length - 1].rev : body.since,
    more,
    full: results[changes.length + 2].results[0].n >= MAX_ITEMS,
  });
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    const origin = request.headers.get('Origin') || '';
    const allowed = isAllowedOrigin(origin, env);

    const headers = { 'Cache-Control': 'no-store', Vary: 'Origin' };
    if (allowed) headers['Access-Control-Allow-Origin'] = origin;
    const reply = (status, data) => Response.json(data, { status, headers });
    const fail = (status, code, error) => reply(status, { ok: false, code, error });

    if (request.method === 'OPTIONS') {
      if (!allowed) return new Response(null, { status: 403, headers });
      return new Response(null, {
        status: 204,
        headers: {
          ...headers,
          'Access-Control-Allow-Methods': 'POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
          'Access-Control-Max-Age': '86400',
        },
      });
    }
    if (pathname === '/health' && request.method === 'GET') return reply(200, { ok: true, service: 'bikefit-sync', version: '1.0' });
    if (!['/api/create', '/api/sync'].includes(pathname) || request.method !== 'POST') return fail(404, 'NOT_FOUND', 'Not found');
    if (!allowed) return fail(403, 'FORBIDDEN_ORIGIN', 'Forbidden origin');

    const creating = pathname === '/api/create';
    const key = request.headers.get('CF-Connecting-IP') || 'unknown';
    if (!(await (creating ? env.CREATE_LIMIT : env.IP_LIMIT).limit({ key })).success) return fail(429, 'RATE_LIMITED', 'Too many tries. Wait a minute.');

    const text = await readLimited(request);
    if (text === null) return fail(413, 'TOO_LARGE', 'Too much to sync at once.');
    let body;
    try { body = JSON.parse(text); } catch { body = null; }
    if (!body || !HEX.test(body.room)) return fail(400, 'BAD_REQUEST', 'That sync request was not valid.');

    try {
      const room = await sha256(body.room);
      return creating ? await createRoom(room, env, reply) : await sync(room, body, env, reply);
    } catch (e) {
      console.error('Sync failed', e && e.message);
      return fail(503, 'STORAGE', 'The sync service is busy. Your builds are safe on this device.');
    }
  },
};
