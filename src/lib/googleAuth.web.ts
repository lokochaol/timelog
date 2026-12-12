// Web: Google の OAuth（トークン方式）でログインする。
// ブラウザだけで完結させるため更新用トークンは無く、約1時間で切れる。
// 切れたら記録は送信待ちに残り、もう一度ログインすると送られる。
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as AuthSession from 'expo-auth-session';
import { GOOGLE_WEB_CLIENT_ID, SCOPES, googleConfigured } from './config';

const KEY = 'timelog/web-token';
const discovery = {
  authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
  tokenEndpoint: 'https://oauth2.googleapis.com/token',
  revocationEndpoint: 'https://oauth2.googleapis.com/revoke',
};

type Saved = { token: string; exp: number };
let prepared: { request: AuthSession.AuthRequest; url: string } | null = null;

/** ポップアップがブロックされないよう、ボタンを出す時に先に URL を作っておく */
export function prepareSignIn(): void {
  if (prepared || !googleConfigured()) return;
  const request = new AuthSession.AuthRequest({
    clientId: GOOGLE_WEB_CLIENT_ID,
    scopes: ['email', ...SCOPES],
    // Google Cloud に登録する「承認済みのリダイレクト URI」はサイトのオリジン（例: https://timelog.vercel.app）
    redirectUri: typeof window !== 'undefined' ? window.location.origin : AuthSession.makeRedirectUri(),
    responseType: AuthSession.ResponseType.Token,
    usePKCE: false,
    extraParams: { include_granted_scopes: 'true' },
  });
  request.makeAuthUrlAsync(discovery).then((url) => {
    prepared = { request, url };
  });
}

export async function signIn(): Promise<string | null> {
  if (!googleConfigured()) throw new Error('Google のクライアント ID が未設定です');
  if (!prepared) {
    prepareSignIn();
    throw new Error('準備中です。もう一度押してください');
  }
  const { request, url } = prepared;
  prepared = null;
  const res = await request.promptAsync(discovery, { url });
  prepareSignIn();
  if (res.type !== 'success') return null;
  const token = res.params.access_token;
  const exp = Date.now() + (Number(res.params.expires_in ?? 3600) - 60) * 1000;
  await AsyncStorage.setItem(KEY, JSON.stringify({ token, exp } satisfies Saved));
  try {
    const r = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: `Bearer ${token}` } });
    const j = (await r.json()) as { email?: string };
    return j.email ?? 'Google';
  } catch {
    return 'Google';
  }
}

export async function signOut(): Promise<void> {
  const saved = await read();
  await AsyncStorage.removeItem(KEY);
  if (saved) fetch(`${discovery.revocationEndpoint}?token=${saved.token}`, { method: 'POST' }).catch(() => {});
}

async function read(): Promise<Saved | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Saved) : null;
  } catch {
    return null;
  }
}

export async function getToken(): Promise<string | null> {
  const saved = await read();
  return saved && saved.exp > Date.now() ? saved.token : null;
}

export async function dropToken(): Promise<void> {
  await AsyncStorage.removeItem(KEY);
}
