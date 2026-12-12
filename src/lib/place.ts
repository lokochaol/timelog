import muni from './muni.json';
import type { Coords } from './types';

const table = muni as Record<string, string>;

/** 座標は約100m単位まで丸めてから使う（番地まで特定しない） */
export function roughen(c: Coords): Coords {
  return { lat: Math.round(c.lat * 1000) / 1000, lon: Math.round(c.lon * 1000) / 1000 };
}

/** 国土地理院の逆ジオコーダの結果を「渋谷区神南一丁目」にする */
export function placeFromGsi(json: unknown): string | null {
  const r = (json as { results?: { muniCd?: string; lv01Nm?: string } } | null)?.results;
  if (!r?.muniCd) return null;
  const city = table[String(r.muniCd).padStart(5, '0')];
  if (!city) return null;
  const town = r.lv01Nm && r.lv01Nm !== '−' && r.lv01Nm !== '-' ? r.lv01Nm : '';
  return city + town;
}

export async function lookupGsi(c: Coords, fetchFn: typeof fetch = fetch): Promise<string | null> {
  const url = `https://mreversegeocoder.gsi.go.jp/reverse-geocoder/LonLatToAddress?lat=${c.lat}&lon=${c.lon}`;
  const res = await fetchFn(url);
  if (!res.ok) throw new Error(`gsi ${res.status}`);
  return placeFromGsi(await res.json());
}
