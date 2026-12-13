// 端末（ブラウザ）の設定を読んで、画面の言語と日付・時刻の書き方を決める。
// アプリの起動時に1回だけ読む（_layout.tsx の最初で import する）。
//   言語 … 端末の「言語」（日本語なら日本語、それ以外は英語）
//   日付 … 端末の「地域」（12.03 か 03.12 か）
//   時刻 … 端末の 12時間/24時間 の設定
import { getCalendars, getLocales } from 'expo-localization';
import { setFormat } from './format';
import { pickLang, setLang } from './strings';

let code: string | null = null;
let tag: string | undefined;
let region: string | null = null;
try {
  const l = getLocales()[0];
  code = l?.languageCode ?? null;
  tag = l?.languageTag;
  region = l?.regionCode ?? null;
} catch {
  code = null;
}
setLang(pickLang(code));

// 地域の書き方を Intl で調べる。言語は英語にして、地域だけを効かせる（en-JP, en-GB, en-US …）
const fmtLocale = region ? `en-${region}` : tag;

function dayFirst(): boolean | undefined {
  try {
    const parts = new Intl.DateTimeFormat(fmtLocale, { month: 'numeric', day: 'numeric' }).formatToParts(new Date(2026, 11, 3));
    const types = parts.map((p) => p.type).filter((x) => x === 'day' || x === 'month');
    return types[0] === 'day';
  } catch {
    return undefined;
  }
}

function h24(): boolean | undefined {
  try {
    const v = getCalendars()[0]?.uses24hourClock;
    if (typeof v === 'boolean') return v;
  } catch {
    // 読めなければ地域の標準を使う
  }
  try {
    const hc = new Intl.DateTimeFormat(fmtLocale, { hour: 'numeric' }).resolvedOptions().hourCycle;
    if (hc) return hc === 'h23' || hc === 'h24';
  } catch {
    // 何も読めなければ 24時間のまま
  }
  return undefined;
}

setFormat({ dayFirst: dayFirst(), h24: h24() });

export { getLang, S } from './strings';
