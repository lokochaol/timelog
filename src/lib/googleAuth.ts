// iOS / Android: Google Sign-In SDK でログインし、アクセストークンは SDK が更新する。
import { GoogleSignin, isErrorWithCode, statusCodes } from '@react-native-google-signin/google-signin';
import { Platform } from 'react-native';
import { GOOGLE_IOS_CLIENT_ID, GOOGLE_WEB_CLIENT_ID, SCOPES, googleConfigured } from './config';
import { S } from './strings';

let configured = false;
function ensure() {
  if (configured || !googleConfigured()) return;
  GoogleSignin.configure({
    scopes: SCOPES,
    webClientId: GOOGLE_WEB_CLIENT_ID,
    iosClientId: GOOGLE_IOS_CLIENT_ID || undefined,
  });
  configured = true;
}

export function prepareSignIn(): void {
  ensure();
}

/** ログインする（ボタンから呼ぶ）。成功したらメールアドレス */
export async function signIn(): Promise<string | null> {
  ensure();
  if (!configured) throw new Error(S().errNoClientId);
  if (Platform.OS === 'android') await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  try {
    const res = await GoogleSignin.signIn();
    if (res.type !== 'success') return null;
    const granted = res.data.scopes ?? [];
    if (!SCOPES.every((s) => granted.includes(s))) {
      const more = await GoogleSignin.addScopes({ scopes: SCOPES });
      if (!more || more.type !== 'success') return null;
    }
    return res.data.user.email;
  } catch (e) {
    if (isErrorWithCode(e) && e.code === statusCodes.SIGN_IN_CANCELLED) return null;
    throw e;
  }
}

export async function signOut(): Promise<void> {
  ensure();
  if (configured) await GoogleSignin.signOut();
}

/** 画面操作なしでアクセストークンを取る。ログインが要るなら null */
export async function getToken(): Promise<string | null> {
  ensure();
  if (!configured || !GoogleSignin.hasPreviousSignIn()) return null;
  try {
    if (!GoogleSignin.getCurrentUser()) {
      const r = await GoogleSignin.signInSilently();
      if (r.type !== 'success') return null;
    }
    return (await GoogleSignin.getTokens()).accessToken;
  } catch {
    return null;
  }
}

/** 401 が返ったトークンを捨てる（次の getToken で新しいものを取る） */
export async function dropToken(token: string): Promise<void> {
  if (Platform.OS === 'android') await GoogleSignin.clearCachedAccessToken(token).catch(() => {});
}
