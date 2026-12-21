import { entryIdFor, eventIdFor } from './eventId';
import { S, stringsFor } from './strings';
import { SHORT_MS, type Entry, type Running, type Settings } from './types';

/**
 * 本アプリが書いた予定に付ける見えない印（extendedProperties.private）。
 * tl=1 で本アプリの予定、tlRunning=1 なら記録中。
 * ほかの端末はこの印の付いた予定を読んで、記録をそろえる。
 */
export type AppProps = { tl: '1'; tlRunning: '0' | '1'; tlEdited: string };

export type EventBody = {
  summary: string;
  description?: string;
  location?: string;
  start: { dateTime: string };
  end: { dateTime: string };
  extendedProperties?: { private: AppProps };
};

/** カレンダーから読んだ、本アプリの予定 */
export type RemoteEvent = {
  eventId: string;
  cancelled: boolean;
  running: boolean;
  name: string;
  memo: string;
  place: string | null;
  start: number;
  end: number;
  /** 最後に変えた時刻（本アプリが書いた時刻。消された予定は消された時刻） */
  edited: number;
};

export interface CalendarApi {
  /** 予定を作る。同じ ID が既にあれば上書きする */
  upsert(calendarId: string, eventId: string, body: EventBody): Promise<void>;
  /** 予定を消す。無ければ何もしない */
  remove(calendarId: string, eventId: string): Promise<void>;
}

/** 予定の一覧を読む（本アプリの予定だけ。消された予定も cancelled で返す） */
export type ListEvents = (calendarId: string, timeMin: number) => Promise<RemoteEvent[]>;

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
  // 空でも送る（送らないと、上書きした時に前のメモ・場所が残る）
  body.description = e.memo.trim();
  body.location = e.place ?? '';
  body.extendedProperties = { private: { tl: '1', tlRunning: '0', tlEdited: String(e.editedAt ?? e.end) } };
  return body;
}

/** 記録中の予定。終わりは今（短すぎると見えないので最低1分） */
export function runningBody(r: Running, s: Settings, now: number): EventBody {
  const body = eventBody({ ...r, end: Math.max(now, r.start + 60_000), calendarId: null, sync: 'pending', rev: 1 }, s);
  body.extendedProperties = { private: { tl: '1', tlRunning: '1', tlEdited: String(r.editedAt ?? r.start) } };
  return body;
}

/** 予定名から記録の名前に戻す（[LOG] を外し、「名前なし」は空に） */
export function nameFromSummary(summary: string | undefined): string {
  const n = (summary ?? '').replace(/^\[LOG\] /, '');
  return n === stringsFor('ja').untitled || n === stringsFor('en').untitled ? '' : n;
}

type RawEvent = {
  id: string;
  status?: string;
  updated?: string;
  summary?: string;
  description?: string;
  location?: string;
  start?: { dateTime?: string };
  end?: { dateTime?: string };
  extendedProperties?: { private?: Partial<Record<string, string>> };
};

/** Calendar API の予定を RemoteEvent にする。本アプリの予定でなければ null */
export function parseEvent(raw: RawEvent): RemoteEvent | null {
  const cancelled = raw.status === 'cancelled';
  const p = raw.extendedProperties?.private;
  // 消された予定は id と status しか返らないことがある
  if (!cancelled && p?.tl !== '1') return null;
  const start = Date.parse(raw.start?.dateTime ?? '');
  const end = Date.parse(raw.end?.dateTime ?? '');
  if (!cancelled && (Number.isNaN(start) || Number.isNaN(end))) return null;
  return {
    eventId: raw.id,
    cancelled,
    running: p?.tlRunning === '1',
    name: nameFromSummary(raw.summary),
    memo: raw.description ?? '',
    place: raw.location || null,
    start,
    end,
    // 消された時は消された時刻。印の無い（古い）予定は Google が付けた更新時刻
    edited: (!cancelled && Number(p?.tlEdited)) || Date.parse(raw.updated ?? '') || 0,
  };
}

export type Merged = { entries: Entry[]; running: Running | null; changed: boolean };

/**
 * カレンダーから読んだ予定を手元の記録に合わせる。
 * 端末どうしで食い違ったら、最後に変えた方（edited / editedAt が新しい方）を正にする。
 * - 送り済みの記録は、カレンダー側（ほかの端末や Google カレンダーでの編集）に合わせる
 * - 送信待ちの記録は、カレンダー側がそれより新しく変わっていればカレンダー側に、そうでなければ手元のまま（あとで送る）
 * - 手元に無い予定は記録として足す
 * - カレンダーで消された予定は、手元の変更がそれより古ければ手元からも消す。読んだ範囲にあるはずの予定が無い時も消す
 * - 記録中の予定は、手元が記録中でなければ引き継ぐ。名前・メモは新しい方に合わせる
 * - 手元の記録中がほかの端末で止められた・消されたら、記録中をやめる（止めた記録は足す）
 * calendarId はいま読んだカレンダー、since は読んだ範囲の始まり。
 */
export function mergeRemote(
  local: { entries: Entry[]; running: Running | null },
  remote: RemoteEvent[],
  calendarId: string,
  defaultCalendarId: string | null,
  since: number,
): Merged {
  const byEvent = new Map(remote.map((r) => [r.eventId, r]));
  let changed = false;
  const seen = new Set<string>();
  const entries: Entry[] = [];
  const differs = (r: RemoteEvent, e: Entry) =>
    r.name !== e.name || r.memo !== e.memo.trim() || r.place !== e.place || r.start !== e.start || r.end !== e.end;
  const fromRemote = (e: Entry, r: RemoteEvent): Entry => ({
    ...e,
    name: r.name,
    memo: r.memo,
    place: r.place,
    start: r.start,
    end: r.end,
    deleted: false,
    sync: 'synced',
    exported: true,
    lastError: null,
    editedAt: r.edited,
    rev: e.rev + 1,
  });

  for (const e of local.entries) {
    const eventId = eventIdFor(e.id);
    seen.add(eventId);
    const here = (e.calendarId ?? defaultCalendarId) === calendarId;
    if (!here || !e.exported) {
      entries.push(e);
      continue;
    }
    const r = byEvent.get(eventId);
    if (needsSync(e)) {
      // 手元に送っていない変更（編集・削除）がある
      const newer = r && r.edited > (e.editedAt ?? 0);
      if (r && newer && r.cancelled) {
        changed = true; // ほかの端末であとから消された
      } else if (r && newer && !r.cancelled && !r.running) {
        entries.push(fromRemote(e, r)); // ほかの端末であとから直された
        changed = true;
      } else {
        entries.push(e);
      }
      continue;
    }
    if (!r) {
      // 読んだ範囲にあるはずなのに無い：消された
      if (e.end > since) changed = true;
      else entries.push(e);
      continue;
    }
    if (r.cancelled) {
      changed = true;
      continue;
    }
    if (r.running) {
      entries.push(e); // 送り直す前の古い状態。手元を残す
      continue;
    }
    if (differs(r, e)) {
      entries.push(fromRemote(e, r));
      changed = true;
    } else {
      entries.push(e);
    }
  }

  let running = local.running;
  const runEventId = running ? eventIdFor(running.id) : null;
  if (running && runEventId) {
    const r = byEvent.get(runEventId);
    // ほかの端末で止められた（止めるのは名前・メモの編集より優先）・消された
    const stoppedElsewhere = running.pushed && r && !r.cancelled && !r.running;
    const deletedElsewhere = running.pushed && (r ? r.cancelled && r.edited > (running.editedAt ?? 0) : !running.dirty);
    if (stoppedElsewhere || deletedElsewhere) {
      running = null; // 止めた記録は下で足す
      changed = true;
    } else {
      seen.add(runEventId);
      // 名前・メモ・場所は、新しい方に合わせる（手元に送っていない変更があって、それが新しければ手元）
      const take = r && r.running && !r.cancelled && (!running.dirty || r.edited > (running.editedAt ?? 0));
      if (take && (r.name !== running.name || r.memo !== running.memo.trim() || r.place !== running.place || running.dirty)) {
        running = { ...running, name: r.name, memo: r.memo, place: r.place, placeStatus: r.place ? 'done' : running.placeStatus, pushed: true, dirty: false, editedAt: r.edited };
        changed = true;
      }
    }
  }

  for (const r of remote) {
    if (r.cancelled || seen.has(r.eventId)) continue;
    const id = entryIdFor(r.eventId);
    if (!id) continue;
    if (r.running) {
      if (!running) {
        running = {
          id,
          name: r.name,
          memo: r.memo,
          start: r.start,
          place: r.place,
          placeStatus: r.place ? 'done' : 'off',
          pushed: true,
          calendarId,
          editedAt: r.edited,
        };
        changed = true;
      }
      continue;
    }
    entries.push({
      id,
      name: r.name,
      memo: r.memo,
      place: r.place,
      start: r.start,
      end: r.end,
      calendarId,
      sync: 'synced',
      exported: true,
      rev: 1,
      editedAt: r.edited,
    });
    changed = true;
  }
  return { entries, running, changed };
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
