import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COOKIE, exchange, logout, refresh } from '../server/google';

const env = { clientId: 'cid.apps.googleusercontent.com', clientSecret: 'shh' };
const ORIGIN = 'https://timelog-henna.vercel.app';
const req = (path: string, init: { body?: unknown; cookie?: string; origin?: string | null } = {}) =>
  new Request(ORIGIN + path, {
    method: 'POST',
    headers: {
      ...(init.origin === null ? {} : { origin: init.origin ?? ORIGIN }),
      ...(init.cookie ? { cookie: init.cookie } : {}),
      'content-type': 'application/json',
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });

function fakeGoogle(reply: (form: URLSearchParams) => { status: number; body: unknown }) {
  const seen: URLSearchParams[] = [];
  const f = (async (_url: string | URL | Request, init?: RequestInit) => {
    const form = new URLSearchParams(String(init?.body ?? ''));
    seen.push(form);
    const r = reply(form);
    return new Response(JSON.stringify(r.body), { status: r.status });
  }) as typeof fetch;
  return { f, seen };
}

const idToken = (email: string) => `x.${Buffer.from(JSON.stringify({ email })).toString('base64url')}.y`;

test('コードを交換し、更新用トークンを HttpOnly Cookie に入れる（シークレットは返さない）', async () => {
  const g = fakeGoogle(() => ({ status: 200, body: { access_token: 'at1', expires_in: 3599, refresh_token: 'rt/1', id_token: idToken('me@example.com') } }));
  const res = await exchange(req('/api/auth/exchange', { body: { code: 'c', codeVerifier: 'v', redirectUri: ORIGIN } }), env, g.f);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.deepEqual(body, { accessToken: 'at1', expiresIn: 3599, email: 'me@example.com', persistent: true });
  assert.ok(!JSON.stringify(body).includes('rt/1'));
  const cookie = res.headers.get('set-cookie')!;
  assert.match(cookie, new RegExp(`^${COOKIE}=rt%2F1;`));
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Secure/);
  assert.match(cookie, /SameSite=Strict/);
  assert.equal(g.seen[0].get('client_secret'), 'shh');
  assert.equal(g.seen[0].get('code_verifier'), 'v');
});

test('Cookie の更新用トークンで新しいアクセストークンを出す', async () => {
  const g = fakeGoogle(() => ({ status: 200, body: { access_token: 'at2', expires_in: 3599 } }));
  const res = await refresh(req('/api/auth/token', { cookie: `other=1; ${COOKIE}=rt%2F1` }), env, g.f);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { accessToken: 'at2', expiresIn: 3599 });
  assert.equal(g.seen[0].get('refresh_token'), 'rt/1');
  assert.equal(g.seen[0].get('grant_type'), 'refresh_token');
});

test('Cookie が無い・取り消された時は 401（取り消しなら Cookie も消す）', async () => {
  const none = await refresh(req('/api/auth/token'), env, fakeGoogle(() => ({ status: 200, body: {} })).f);
  assert.equal(none.status, 401);
  const revoked = await refresh(req('/api/auth/token', { cookie: `${COOKIE}=x` }), env, fakeGoogle(() => ({ status: 400, body: { error: 'invalid_grant' } })).f);
  assert.equal(revoked.status, 401);
  assert.match(revoked.headers.get('set-cookie')!, /Max-Age=0/);
});

test('別サイトからの呼び出しと、シークレット未設定は断る', async () => {
  const g = fakeGoogle(() => ({ status: 200, body: { access_token: 'x' } }));
  assert.equal((await refresh(req('/api/auth/token', { origin: 'https://evil.example', cookie: `${COOKIE}=x` }), env, g.f)).status, 403);
  assert.equal((await refresh(req('/api/auth/token', { origin: null, cookie: `${COOKIE}=x` }), env, g.f)).status, 403);
  const nc = await exchange(req('/api/auth/exchange', { body: { code: 'c', codeVerifier: 'v', redirectUri: ORIGIN } }), { clientId: 'x' }, g.f);
  assert.equal(nc.status, 500);
  assert.deepEqual(await nc.json(), { error: 'not_configured' });
  assert.equal(g.seen.length, 0);
});

test('ログアウトで Google 側も取り消して Cookie を消す', async () => {
  const urls: string[] = [];
  const f = (async (u: string | URL | Request) => (urls.push(String(u)), new Response('{}'))) as typeof fetch;
  const res = await logout(req('/api/auth/logout', { cookie: `${COOKIE}=rt%2F1` }), env, f);
  assert.equal(res.status, 200);
  assert.match(urls[0], /revoke\?token=rt%2F1$/);
  assert.match(res.headers.get('set-cookie')!, /Max-Age=0/);
});
