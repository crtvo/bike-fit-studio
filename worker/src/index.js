// Shared AI importer for transfer.html: sends one geometry-chart image to Gemini and
// returns the frame sizes as JSON. The Gemini key never leaves Cloudflare.
//
// The Origin check only stops other websites, because scripts can fake that header.
// The passcode and rate limits protect the quota. Keep billing off on the key's Google
// project so the worst case is a used-up free quota.

const MODELS = ['gemini-3.5-flash-lite', 'gemini-3.6-flash', 'gemini-3.8-flash'];
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
// Parsing the body must fit in the free plan's 10 ms of CPU.
const MAX_BODY_BYTES = 1_500_000;
const FALLBACK = 'Use Smart Paste, or tab A with your own AI chat.';

const PROMPT = `Extract every frame size from this bicycle geometry chart as strict JSON:
{"name":"Brand Model","sizes":[{"size":"label","stack":0,"reach":0,"headTubeAngle":0,"seatTubeAngle":0,"bottomBracketDrop":0,"chainStayLength":0,"forkRake":0,"headTubeLength":0}]}
Lengths in millimetres (convert centimetres), angles in degrees, bottomBracketDrop as a positive number.
Use the effective seat tube angle if both effective and actual are listed.
Use null for any value that is missing or unreadable. Never guess, estimate or calculate a value.
If the image is not a bicycle geometry chart, return {"name":null,"sizes":[]}.`;

function isAllowedOrigin(origin, env) {
  return origin === env.ALLOWED_ORIGIN || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}

async function sameSecret(given, expected) {
  const enc = new TextEncoder();
  // Hashing first gives equal lengths, so timing reveals nothing about the passcode.
  const [a, b] = await Promise.all([given, expected].map(async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)))));
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

function decodeHeader(value) {
  try { return decodeURIComponent(value || ''); } catch { return ''; }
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

async function extractImage(request, env, reply) {
  const fail = (status, code, error) => reply(status, { ok: false, code, error });

  // Fail closed: without both secrets the endpoint stays shut.
  if (!env.GEMINI_API_KEY || !env.FRIEND_PASSCODE) return fail(503, 'NOT_CONFIGURED', `The shared importer is not set up yet. ${FALLBACK}`);

  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  if (!(await env.IP_LIMIT.limit({ key: ip })).success) return fail(429, 'RATE_LIMITED', 'Too many tries. Wait a minute and try again.');
  if (!(await sameSecret(decodeHeader(request.headers.get('X-Fit-Passcode')), env.FRIEND_PASSCODE))) return fail(401, 'BAD_PASSCODE', 'That passcode is not right.');
  if (!(await env.TOTAL_LIMIT.limit({ key: 'all' })).success) return fail(429, 'RATE_LIMITED', 'The shared importer is busy. Wait a minute and try again.');

  const text = await readLimited(request);
  if (text === null) return fail(413, 'TOO_LARGE', 'That image is too large. Crop it to the geometry table and try again.');

  let body;
  try { body = JSON.parse(text); } catch { body = null; }
  if (!body || typeof body.imageBase64 !== 'string' || !body.imageBase64 || !IMAGE_TYPES.includes(body.mimeType)) {
    return fail(400, 'BAD_REQUEST', 'Send a JPEG, PNG or WebP image.');
  }
  const model = body.model === undefined ? MODELS[0] : body.model;
  if (!MODELS.includes(model)) return fail(400, 'BAD_MODEL', 'That Gemini model is not available here.');

  let resp;
  let result;
  try {
    resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
      body: JSON.stringify({
        contents: [{ parts: [{ text: PROMPT }, { inline_data: { mime_type: body.mimeType, data: body.imageBase64 } }] }],
        generationConfig: { responseMimeType: 'application/json' },
      }),
      signal: AbortSignal.timeout(50_000),
    });
    result = await resp.json();
  } catch {
    return fail(502, 'UPSTREAM', `Gemini did not answer. Try again, or: ${FALLBACK}`);
  }

  if (!resp.ok) {
    const message = String(result?.error?.message || '');
    console.error('Gemini error', resp.status, result?.error?.status);
    if (resp.status === 429) return fail(429, 'QUOTA', `The free Gemini quota is used up for now. ${FALLBACK}`);
    if (/location/i.test(message)) return fail(502, 'REGION', `Gemini is not available from this region. ${FALLBACK}`);
    return fail(502, 'UPSTREAM', `Gemini could not process this image (HTTP ${resp.status}). ${FALLBACK}`);
  }

  try {
    const parts = result.candidates[0].content.parts;
    const data = JSON.parse(parts.filter((p) => p.text && !p.thought).map((p) => p.text).join(''));
    if (!Array.isArray(data.sizes)) throw new Error('no sizes');
    if (!data.sizes.length) return fail(422, 'NO_GEOMETRY', `No geometry table was found in that image. ${FALLBACK}`);
    return reply(200, { ok: true, model, data });
  } catch {
    return fail(502, 'BAD_OUTPUT', `Gemini's answer could not be read. Try again, or: ${FALLBACK}`);
  }
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    const origin = request.headers.get('Origin') || '';
    const allowed = isAllowedOrigin(origin, env);

    const headers = { 'Cache-Control': 'no-store', Vary: 'Origin' };
    if (allowed) headers['Access-Control-Allow-Origin'] = origin;
    const reply = (status, data) => Response.json(data, { status, headers });

    if (request.method === 'OPTIONS') {
      if (!allowed) return new Response(null, { status: 403, headers });
      return new Response(null, {
        status: 204,
        headers: {
          ...headers,
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, X-Fit-Passcode',
          'Access-Control-Max-Age': '86400',
        },
      });
    }

    if (pathname === '/health' && request.method === 'GET') {
      return reply(200, {
        ok: true,
        service: 'bikefit-ai-proxy',
        version: '2.0',
        hasGeminiKey: Boolean(env.GEMINI_API_KEY),
        hasPasscode: Boolean(env.FRIEND_PASSCODE),
      });
    }
    if (pathname === '/api/extract-image' && request.method === 'POST') {
      if (!allowed) return reply(403, { ok: false, code: 'FORBIDDEN_ORIGIN', error: 'Forbidden origin' });
      return extractImage(request, env, reply);
    }
    return reply(404, { ok: false, code: 'NOT_FOUND', error: 'Not found' });
  },
};
