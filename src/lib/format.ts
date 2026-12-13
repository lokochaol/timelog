const pad = (n: number) => String(n).padStart(2, '0');

// 日付・時刻の書き方。端末の「地域」と時計の設定から決める（i18n.ts が起動時に入れる）。
let dayFirst = false; // true: 03.12（日.月） / false: 12.03（月.日）
let h24 = true; // false: 2:02 PM

export function setFormat(o: { dayFirst?: boolean; h24?: boolean }) {
  if (o.dayFirst !== undefined) dayFirst = o.dayFirst;
  if (o.h24 !== undefined) h24 = o.h24;
}

export function uses24h(): boolean {
  return h24;
}

/** 01:24:36 */
export function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

/** 1:31（時:分） */
export function dur(ms: number): string {
  const m = Math.max(0, Math.round(ms / 60000));
  return `${Math.floor(m / 60)}:${pad(m % 60)}`;
}

/** 4h 36m */
export function total(ms: number): string {
  const m = Math.max(0, Math.round(ms / 60000));
  return Math.floor(m / 60) ? `${Math.floor(m / 60)}h ${pad(m % 60)}m` : `${m}m`;
}

/** 14:02（12時間表示なら 2:02 PM） */
export function hm(t: number): string {
  const d = new Date(t);
  const h = d.getHours();
  if (!h24) return `${h % 12 || 12}:${pad(d.getMinutes())} ${h < 12 ? 'AM' : 'PM'}`;
  return `${pad(h)}:${pad(d.getMinutes())}`;
}

const DOW = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

/** 12.03 FRI（日が先の地域なら 03.12 FRI） */
export function dayLabel(t: number): string {
  const d = new Date(t);
  const mm = pad(d.getMonth() + 1);
  const dd = pad(d.getDate());
  return `${dayFirst ? `${dd}.${mm}` : `${mm}.${dd}`} ${DOW[d.getDay()]}`;
}

/** ローカル日付のキー（2026-12-12） */
export function dayKey(t: number): string {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "14:02" や "2:02 PM" を t と同じ日の時刻にする。読めなければ null */
export function withTime(t: number, text: string): number | null {
  const m = /^\s*(\d{1,2})[:：](\d{2})\s*(?:([ap])\.?\s*m?\.?)?\s*$/i.exec(text);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2]);
  if (min > 59) return null;
  if (m[3]) {
    if (h < 1 || h > 12) return null;
    h = (h % 12) + (m[3].toLowerCase() === 'p' ? 12 : 0);
  } else if (h > 23) return null;
  const d = new Date(t);
  d.setHours(h, min, 0, 0);
  return d.getTime();
}
