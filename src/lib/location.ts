import * as Location from 'expo-location';
import { Platform } from 'react-native';
import { lookupGsi, roughen } from './place';
import type { Coords } from './types';

export type Perm = 'granted' | 'denied' | 'undetermined';

export async function permission(): Promise<Perm> {
  try {
    const r = await Location.getForegroundPermissionsAsync();
    return r.status as Perm;
  } catch {
    return 'undetermined';
  }
}

export async function requestPermission(): Promise<Perm> {
  try {
    const r = await Location.requestForegroundPermissionsAsync();
    return r.status as Perm;
  } catch {
    return 'denied';
  }
}

/** 現在地を1回だけ、粗い精度で取る（GPS を回し続けない） */
export async function currentCoords(): Promise<Coords | null> {
  if ((await permission()) !== 'granted') return null;
  const timeout = new Promise<null>((r) => setTimeout(() => r(null), 15000));
  const get = (async () => {
    const last = Platform.OS === 'web' ? null : await Location.getLastKnownPositionAsync({ maxAge: 5 * 60 * 1000, requiredAccuracy: 1000 });
    const pos = last ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }));
    return roughen({ lat: pos.coords.latitude, lon: pos.coords.longitude });
  })().catch(() => null);
  return Promise.race([get, timeout]);
}

/**
 * 座標を「渋谷区神南一丁目」にする。日本国内は国土地理院、それ以外は端末の機能（iOS/Android）。
 * つながらない時は throw（座標を残して後でやり直す）。
 */
export async function placeName(c: Coords): Promise<string | null> {
  const jp = await lookupGsi(c);
  if (jp) return jp;
  if (Platform.OS === 'web') return null;
  const [a] = await Location.reverseGeocodeAsync({ latitude: c.lat, longitude: c.lon });
  if (!a) return null;
  return [a.city ?? a.subregion, a.district].filter(Boolean).join(' ') || null;
}
