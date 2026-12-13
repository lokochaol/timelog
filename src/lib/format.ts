const pad = (n: number) => String(n).padStart(2, '0');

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

/** 14:02 */
export function hm(t: number): string {
  const d = new Date(t);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const DOW = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

/** 12.12 FRI */
export function dayLabel(t: number): string {
  const d = new Date(t);
  return `${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${DOW[d.getDay()]}`;
}

/** ローカル日付のキー（2026-12-12） */
export function dayKey(t: number): string {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "14:02" を t と同じ日の時刻にする。読めなければ null */
export function withTime(t: number, text: string): number | null {
  const m = /^\s*(\d{1,2})[:：](\d{2})\s*$/.exec(text);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  const d = new Date(t);
  d.setHours(h, min, 0, 0);
  return d.getTime();
}
