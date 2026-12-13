// Web 版ログインのサーバー側（Vercel Functions から使う）。
// クライアント シークレットはここだけで使い、ブラウザには出さない。
// 更新用トークン（refresh token）は JavaScript から読めない Cookie に入れる。

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
export const COOKIE = 'tl_rt';
const MAX_AGE = 60 * 60 * 24 * 180; // 180日

export type Env = { clientId?: string; clientSecret?: string };
type Fetch = typeof fetch;

export function readEnv(): Env {
  return { clientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET };
}

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers },
  });

function setCookie(value: string, maxAge: number): string {
  return `${COOKIE}=${value}; Path=/api/auth; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}

export function readCookie(req: Request): string | null {
  const raw = req.headers.get('cookie') ?? '';
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === COOKIE) return decodeURIComponent(v.join('='));
  }
  return null;
}

/** 別のサイトから呼ばれていないか（同じオリジンからの POST だけ受ける） */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return false;
  return origin === new URL(req.url).origin;
}

function emailFromIdToken(idToken?: string): string | null {
  if (!idToken) return null;
  try {
    const b64 = idToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(b64.padEnd(Math.ceil(b64.length / 4) * 4, '=')), (c) => c.charCodeAt(0));
    const payload = JSON.parse(new TextDecoder().decode(bytes)) as { email?: string };
    return payload.email ?? null;
  } catch {
    return null;
  }
}

function guard(req: Request, env: Env): Response | null {
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' });
  if (!sameOrigin(req)) return json(403, { error: 'forbidden' });
  if (!env.clientId || !env.clientSecret) return json(500, { error: 'not_configured' });
  return null;
}

type TokenResponse = { access_token?: string; expires_in?: number; refresh_token?: string; id_token?: string; error?: string };

/** ログイン直後: 一時コードをトークンに換え、更新用トークンを Cookie に入れる */
export async function exchange(req: Request, env: Env = readEnv(), fetchFn: Fetch = fetch): Promise<Response> {
  const bad = guard(req, env);
  if (bad) return bad;
  let body: { code?: string; codeVerifier?: string; redirectUri?: string };
  try {
    body = await req.json();
  } catch {
    return json(400, { error: 'bad_request' });
  }
  if (!body.code || !body.codeVerifier || !body.redirectUri) return json(400, { error: 'bad_request' });
  const res = await fetchFn(TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.clientId!,
      client_secret: env.clientSecret!,
      code: body.code,
      code_verifier: body.codeVerifier,
      redirect_uri: body.redirectUri,
      grant_type: 'authorization_code',
    }),
  });
  const t = (await res.json()) as TokenResponse;
  if (!res.ok || !t.access_token) return json(400, { error: t.error ?? 'exchange_failed' });
  const headers: Record<string, string> = {};
  if (t.refresh_token) headers['set-cookie'] = setCookie(encodeURIComponent(t.refresh_token), MAX_AGE);
  return json(200, { accessToken: t.access_token, expiresIn: t.expires_in ?? 3600, email: emailFromIdToken(t.id_token), persistent: !!t.refresh_token }, headers);
}

/** 新しいアクセストークンを出す。更新用トークンが無い・取り消されたら 401 */
export async function refresh(req: Request, env: Env = readEnv(), fetchFn: Fetch = fetch): Promise<Response> {
  const bad = guard(req, env);
  if (bad) return bad;
  const rt = readCookie(req);
  if (!rt) return json(401, { error: 'no_session' });
  const res = await fetchFn(TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env.clientId!, client_secret: env.clientSecret!, refresh_token: rt, grant_type: 'refresh_token' }),
  });
  const t = (await res.json()) as TokenResponse;
  if (!res.ok || !t.access_token) {
    // invalid_grant = 取り消し・期限切れ。Cookie を消してログインし直してもらう
    if (t.error === 'invalid_grant') return json(401, { error: 'invalid_grant' }, { 'set-cookie': setCookie('', 0) });
    return json(502, { error: t.error ?? 'refresh_failed' });
  }
  return json(200, { accessToken: t.access_token, expiresIn: t.expires_in ?? 3600 });
}

/** ログアウト: Google 側でも取り消して Cookie を消す */
export async function logout(req: Request, env: Env = readEnv(), fetchFn: Fetch = fetch): Promise<Response> {
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' });
  if (!sameOrigin(req)) return json(403, { error: 'forbidden' });
  const rt = readCookie(req);
  if (rt) await fetchFn(`${REVOKE_URL}?token=${encodeURIComponent(rt)}`, { method: 'POST' }).catch(() => {});
  return json(200, { ok: true }, { 'set-cookie': setCookie('', 0) });
}
