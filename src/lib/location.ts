import * as Location from 'expo-location';
import { Platform } from 'react-native';
import { lookupGsi, roughen } from './place';
import { getLang } from './strings';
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
 * 座標を場所の名前にする。つながらない時は throw（座標を残して後でやり直す）。
 * 日本語: 国土地理院で「渋谷区神南一丁目」。日本国外などで取れなければ端末の機能（iOS/Android）。
 * 英語: 端末の機能で「Jinnan, Shibuya」のように端末の言語で取る。Web には無いので国土地理院（日本語）。
 */
export async function placeName(c: Coords): Promise<string | null> {
  if (getLang() === 'en' && Platform.OS !== 'web') {
    const name = await fromDevice(c, 'en');
    if (name) return name;
  }
  const jp = await lookupGsi(c);
  if (jp) return jp;
  if (Platform.OS === 'web') return null;
  return fromDevice(c, getLang());
}

async function fromDevice(c: Coords, lang: 'ja' | 'en'): Promise<string | null> {
  const [a] = await Location.reverseGeocodeAsync({ latitude: c.lat, longitude: c.lon });
  if (!a) return null;
  const city = a.city ?? a.subregion;
  // 番地（street・name）は使わず、地区と市区町村だけ
  return (lang === 'en' ? [a.district, city].filter(Boolean).join(', ') : [city, a.district].filter(Boolean).join(' ')) || null;
}
