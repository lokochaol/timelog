import { eventIdFor } from './eventId';
import { S } from './strings';
import { SHORT_MS, type Entry, type Settings } from './types';

export type EventBody = {
  summary: string;
  description?: string;
  location?: string;
  start: { dateTime: string };
  end: { dateTime: string };
};

export interface CalendarApi {
  /** 予定を作る。同じ ID が既にあれば上書きする */
  upsert(calendarId: string, eventId: string, body: EventBody): Promise<void>;
  /** 予定を消す。無ければ何もしない */
  remove(calendarId: string, eventId: string): Promise<void>;
}

export class AuthError extends Error {}
export class OfflineError extends Error {}

export type SyncResult =
  | { id: string; rev: number; kind: 'synced'; exported: boolean; sync: 'synced' | 'skipped' }
  | { id: string; rev: number; kind: 'removed' }
  | { id: string; rev: number; kind: 'error'; message: string };

export function needsSync(e: Entry): boolean {
  return !!e.deleted || e.sync === 'pending';
}

export function isShort(e: Entry, s: Settings): boolean {
  return s.skipShort && e.end - e.start < SHORT_MS;
}

export function eventBody(e: Entry, s: Settings): EventBody {
  const body: EventBody = {
    summary: (s.prefix ? '[LOG] ' : '') + (e.name || S().untitled),
    start: { dateTime: new Date(e.start).toISOString() },
    end: { dateTime: new Date(e.end).toISOString() },
  };
  if (e.memo.trim()) body.description = e.memo.trim();
  if (e.place) body.location = e.place;
  return body;
}

/**
 * 送っていない記録をカレンダーに送る。
 * 結果は id と rev 付きで返し、送信中に編集された記録は呼び出し側で捨てる。
 * ログイン切れ・オフラインは途中で止めて投げる（残りは次の機会に送る）。
 */
export async function syncEntries(entries: Entry[], s: Settings, api: CalendarApi): Promise<SyncResult[]> {
  const results: SyncResult[] = [];
  for (const e of entries.filter(needsSync)) {
    const calendarId = e.calendarId ?? s.calendarId;
    const eventId = eventIdFor(e.id);
    try {
      if (e.deleted) {
        if (e.exported && calendarId) await api.remove(calendarId, eventId);
        results.push({ id: e.id, rev: e.rev, kind: 'removed' });
      } else if (isShort(e, s)) {
        if (e.exported && calendarId) await api.remove(calendarId, eventId);
        results.push({ id: e.id, rev: e.rev, kind: 'synced', exported: false, sync: 'skipped' });
      } else {
        if (!calendarId) continue; // 書き出し先が決まるまで待つ
        await api.upsert(calendarId, eventId, eventBody(e, s));
        results.push({ id: e.id, rev: e.rev, kind: 'synced', exported: true, sync: 'synced' });
      }
    } catch (err) {
      if (err instanceof AuthError || err instanceof OfflineError) throw Object.assign(err, { partial: results });
      results.push({ id: e.id, rev: e.rev, kind: 'error', message: err instanceof Error ? err.message : String(err) });
    }
  }
  return results;
}

/** 通信しなくても済む分（カレンダーに入ったことのない記録の削除・5分未満）の結果 */
export function localResults(entries: Entry[], s: Settings): SyncResult[] {
  const out: SyncResult[] = [];
  for (const e of entries.filter(needsSync)) {
    if (e.exported) continue;
    if (e.deleted) out.push({ id: e.id, rev: e.rev, kind: 'removed' });
    else if (isShort(e, s)) out.push({ id: e.id, rev: e.rev, kind: 'synced', exported: false, sync: 'skipped' });
  }
  return out;
}

/** 結果を記録の一覧に当てる。送信中に編集された記録（rev が違う）はそのまま残す */
export function applyResults(entries: Entry[], results: SyncResult[]): Entry[] {
  const byId = new Map(results.map((r) => [r.id, r]));
  const out: Entry[] = [];
  for (const e of entries) {
    const r = byId.get(e.id);
    if (!r || r.rev !== e.rev) {
      out.push(e);
    } else if (r.kind === 'removed') {
      continue;
    } else if (r.kind === 'synced') {
      out.push({ ...e, sync: r.sync, exported: r.exported, lastError: null });
    } else {
      out.push({ ...e, lastError: r.message });
    }
  }
  return out;
}
