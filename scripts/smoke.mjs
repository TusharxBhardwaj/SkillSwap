/**
 * Post-deploy / local smoke verification script.
 * Usage:
 *   API_URL=http://127.0.0.1:4000 npm run smoke
 *   API_URL=https://skillswap-api.onrender.com WEB_URL=https://skillswap.vercel.app npm run smoke
 */

const API_URL = (process.env.API_URL || 'http://127.0.0.1:4000').replace(/\/+$/, '');
const WEB_URL = (process.env.WEB_URL || '').replace(/\/+$/, '');
const ALLOW_DB_UNAVAILABLE = process.env.SMOKE_ALLOW_DB_UNAVAILABLE === 'true';

async function checkEndpoint(name, url, validate) {
  const started = performance.now();
  const res = await fetch(url, { redirect: 'manual' });
  const elapsedMs = Math.round(performance.now() - started);
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // non-JSON response (e.g. HTML)
  }
  const ok = validate(res, json, text);
  if (!ok) {
    throw new Error(
      `[FAIL] ${name} (${url}) -> HTTP ${res.status} (${elapsedMs}ms): ${text.slice(0, 200)}`,
    );
  }
  console.log(`[PASS] ${name} -> HTTP ${res.status} (${elapsedMs}ms)`);
}

async function main() {
  console.log(`Running SkillSwap smoke checks against API_URL=${API_URL}`);

  await checkEndpoint('GET /health', `${API_URL}/health`, (res, json) => {
    return res.status === 200 && json?.status === 'ok' && Boolean(res.headers.get('x-request-id'));
  });

  await checkEndpoint('GET /health/ready', `${API_URL}/health/ready`, (res, json) => {
    if (res.status === 200 && json?.status === 'ready' && json?.database === 'up') return true;
    if (ALLOW_DB_UNAVAILABLE && res.status === 503) {
      console.warn('  -> Allowed 503 DB_UNAVAILABLE via SMOKE_ALLOW_DB_UNAVAILABLE=true');
      return true;
    }
    return false;
  });

  await checkEndpoint('GET /api/v1/auth/me (unauthenticated)', `${API_URL}/api/v1/auth/me`, (res) => {
    return res.status === 401;
  });

  await checkEndpoint(
    'GET /api/v1/admin/overview (unauthenticated)',
    `${API_URL}/api/v1/admin/overview`,
    (res) => res.status === 401,
  );

  if (WEB_URL) {
    await checkEndpoint('GET WEB_URL /', `${WEB_URL}/`, (res, _json, text) => {
      return res.status === 200 && text.toLowerCase().includes('<html');
    });
  }

  console.log('All smoke checks passed.');
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
