// Web: Google の OAuth（認可コード + PKCE）でログインする。
// 一時コードは Vercel のサーバー処理（/api/auth/*）でトークンに換える。
// 更新用トークンはサーバーが JavaScript から読めない Cookie に持つので、
// アクセストークン（約1時間）が切れても自動で取り直し、ログインし直す必要はない。
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as AuthSession from 'expo-auth-session';
import { GOOGLE_WEB_CLIENT_ID, SCOPES, googleConfigured } from './config';
import { OfflineError } from './sync';
import { S } from './strings';

const KEY = 'timelog/web-token';
const discovery = {
  authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
  tokenEndpoint: 'https://oauth2.googleapis.com/token',
};

type Saved = { token: string; exp: number };
let memory: Saved | null = null;
let prepared: { request: AuthSession.AuthRequest; url: string; redirectUri: string } | null = null;

// Google Cloud に登録する「承認済みのリダイレクト URI」はサイトのオリジン（例: https://timelog-henna.vercel.app）
const redirectUri = () => (typeof window !== 'undefined' ? window.location.origin : AuthSession.makeRedirectUri());

/** ポップアップがブロックされないよう、ボタンを出す時に先に URL を作っておく */
export function prepareSignIn(): void {
  if (prepared || !googleConfigured()) return;
  const uri = redirectUri();
  const request = new AuthSession.AuthRequest({
    clientId: GOOGLE_WEB_CLIENT_ID,
    scopes: ['openid', 'email', ...SCOPES],
    redirectUri: uri,
    responseType: AuthSession.ResponseType.Code,
    usePKCE: true,
    // 更新用トークンを必ずもらう
    extraParams: { access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true' },
  });
  request.makeAuthUrlAsync(discovery).then((url) => {
    prepared = { request, url, redirectUri: uri };
  });
}

async function post(path: string, body?: unknown): Promise<Response> {
  try {
    return await fetch(path, {
      method: 'POST',
      credentials: 'same-origin',
      headers: body ? { 'content-type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new OfflineError('network');
  }
}

async function remember(token: string, expiresIn: number) {
  memory = { token, exp: Date.now() + (expiresIn - 60) * 1000 };
  await AsyncStorage.setItem(KEY, JSON.stringify(memory)).catch(() => {});
}

export async function signIn(): Promise<string | null> {
  if (!googleConfigured()) throw new Error(S().errNoClientId);
  if (!prepared) {
    prepareSignIn();
    throw new Error(S().errPreparing);
  }
  const { request, url, redirectUri: uri } = prepared;
  prepared = null;
  const res = await request.promptAsync(discovery, { url });
  prepareSignIn();
  if (res.type !== 'success') return null;
  const r = await post('/api/auth/exchange', { code: res.params.code, codeVerifier: request.codeVerifier, redirectUri: uri });
  const j = (await r.json().catch(() => ({}))) as { accessToken?: string; expiresIn?: number; email?: string | null; error?: string };
  if (!r.ok || !j.accessToken) {
    throw new Error(j.error === 'not_configured' ? S().errNoSecret : S().errSignIn(String(j.error ?? r.status)));
  }
  await remember(j.accessToken, j.expiresIn ?? 3600);
  return j.email ?? 'Google';
}

export async function signOut(): Promise<void> {
  memory = null;
  await AsyncStorage.removeItem(KEY).catch(() => {});
  await post('/api/auth/logout').catch(() => {});
}

async function cached(): Promise<Saved | null> {
  if (memory) return memory;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    memory = raw ? (JSON.parse(raw) as Saved) : null;
  } catch {
    memory = null;
  }
  return memory;
}

/**
 * 画面操作なしでアクセストークンを取る。切れていればサーバーで取り直す。
 * ログインが要るなら null。通信できなければ OfflineError。
 */
export async function getToken(): Promise<string | null> {
  const c = await cached();
  if (c && c.exp > Date.now()) return c.token;
  const r = await post('/api/auth/token');
  if (r.status === 401) {
    memory = null;
    await AsyncStorage.removeItem(KEY).catch(() => {});
    return null;
  }
  if (!r.ok) throw new OfflineError(`token ${r.status}`);
  const j = (await r.json()) as { accessToken: string; expiresIn: number };
  await remember(j.accessToken, j.expiresIn);
  return j.accessToken;
}

/** 401 が返ったトークンを捨てる（次の getToken でサーバーから取り直す） */
export async function dropToken(): Promise<void> {
  memory = null;
  await AsyncStorage.removeItem(KEY).catch(() => {});
}
