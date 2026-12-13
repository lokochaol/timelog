// 記録の開始・停止と、カレンダーへの送信をまとめる。
import NetInfo from '@react-native-community/netinfo';
import { AppState } from 'react-native';
import { APP_CALENDAR, calendarApi, createAppCalendarOnce } from './calendar';
import { dropToken, getToken } from './googleAuth';
import { newId } from './id';
import { currentCoords, placeName } from './location';
import { editEntry, getState, retarget, setState, updateRunning, updateSettings } from './store';
import { AuthError, OfflineError, applyResults, localResults, needsSync, syncEntries, type SyncResult } from './sync';
import type { Entry } from './types';

export type SyncStatus = { online: boolean; needsLogin: boolean; busy: boolean };
let status: SyncStatus = { online: true, needsLogin: false, busy: false };
const statusListeners = new Set<() => void>();
const setStatus = (p: Partial<SyncStatus>) => {
  status = { ...status, ...p };
  for (const l of statusListeners) l();
};
export const getSyncStatus = () => status;
export const subscribeSync = (l: () => void) => {
  statusListeners.add(l);
  return () => statusListeners.delete(l);
};

// ---- 記録 ----

export function start(name: string): void {
  const s = getState();
  if (s.running) return;
  const id = newId();
  const recordPlace = s.settings.recordPlace;
  setState((st) => ({
    ...st,
    running: { id, name: name.trim(), memo: '', start: Date.now(), place: null, placeStatus: recordPlace ? 'loading' : 'off' },
  }));
  if (recordPlace) void fillPlace(id);
}

/** START 時の場所を取りにいく。オフラインなら粗い座標だけ持っておき、後で住所にする */
async function fillPlace(id: string) {
  const coords = await currentCoords();
  const apply = (patch: Partial<Entry>) => {
    const st = getState();
    if (st.running?.id === id) updateRunning({ ...patch, placeStatus: patch.place ? 'done' : patch.pendingCoords ? 'loading' : 'failed' });
    else if (st.entries.some((e) => e.id === id)) editEntry(id, patch);
  };
  if (!coords) return apply({ place: null, pendingCoords: null });
  try {
    apply({ place: await placeName(coords), pendingCoords: null });
  } catch {
    apply({ place: null, pendingCoords: coords });
  }
}

export type StopResult = { entry: Entry; online: boolean };

export function stop(): StopResult | null {
  const s = getState();
  const r = s.running;
  if (!r) return null;
  const entry: Entry = {
    id: r.id,
    name: r.name,
    memo: r.memo,
    place: r.place,
    pendingCoords: r.pendingCoords ?? null,
    start: r.start,
    end: Date.now(),
    calendarId: s.settings.calendarId,
    sync: 'pending',
    rev: 1,
  };
  setState((st) => ({ ...st, running: null, entries: [entry, ...st.entries] }));
  void syncNow();
  return { entry, online: status.online };
}

/** STOP の取り消し。予定を消して、記録中に戻す */
export function undoStop(entryId: string): void {
  const st = getState();
  const e = st.entries.find((x) => x.id === entryId);
  if (!e || st.running) return;
  setState((s) => ({
    ...s,
    running: { id: newId(), name: e.name, memo: e.memo, start: e.start, place: e.place, placeStatus: e.place ? 'done' : 'off' },
    entries: s.entries.map((x) => (x.id === entryId ? { ...x, deleted: true, rev: x.rev + 1 } : x)),
  }));
  void syncNow();
}

// ---- 送信 ----

let running: Promise<void> | null = null;
let again = false;

export function syncNow(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    do {
      again = false;
      await syncOnce();
    } while (again);
  })().finally(() => {
    running = null;
  });
  return running;
}

async function resolvePlaces() {
  for (const e of getState().entries) {
    if (!e.pendingCoords || e.deleted) continue;
    try {
      editEntry(e.id, { place: await placeName(e.pendingCoords), pendingCoords: null });
    } catch {
      return; // まだつながらない
    }
  }
}

async function syncOnce() {
  const st = getState();
  if (!st.entries.some((e) => needsSync(e) || e.pendingCoords)) return;
  setStatus({ busy: true });
  try {
    await resolvePlaces();
    // カレンダーに一度も入っていない記録の削除・5分未満は、通信せずにここで片付ける
    const local = localResults(getState().entries, getState().settings);
    if (local.length) setState((s) => ({ ...s, entries: applyResults(s.entries, local) }));
    let token: string | null;
    try {
      token = await getToken();
    } catch {
      return setStatus({ online: false }); // トークンを取り直せない（オフライン）。つながったらやり直す
    }
    if (!token) return setStatus({ needsLogin: getState().entries.some(needsSync) });
    let results: SyncResult[] = [];
    try {
      results = await syncEntries(getState().entries, getState().settings, calendarApi(token));
      setStatus({ needsLogin: false, online: true });
    } catch (err) {
      results = (err as { partial?: SyncResult[] }).partial ?? [];
      if (err instanceof AuthError) {
        await dropToken(token);
        setStatus({ needsLogin: true });
      } else if (err instanceof OfflineError) {
        setStatus({ online: false });
      }
    }
    if (results.length) setState((s) => ({ ...s, entries: applyResults(s.entries, results) }));
    if (await recreateIfGone(token, results)) again = true;
  } finally {
    setStatus({ busy: false });
  }
}

/**
 * 「TIME LOG.」カレンダーが Google カレンダーの側で消されていたら、作り直して送り直す。
 * 作り直したら true。
 */
async function recreateIfGone(token: string, results: SyncResult[]): Promise<boolean> {
  const s = getState();
  const old = s.settings.calendarId;
  if (!old || s.settings.calendarName !== APP_CALENDAR) return false;
  const gone = results.some(
    (r) => r.kind === 'error' && r.message.startsWith('404') && (s.entries.find((e) => e.id === r.id)?.calendarId ?? old) === old,
  );
  if (!gone) return false;
  try {
    const cal = await createAppCalendarOnce(token);
    updateSettings({ calendarId: cal.id, calendarName: APP_CALENDAR });
    retarget(old, cal.id);
    return true;
  } catch {
    return false;
  }
}

/** アプリ起動時に一度だけ呼ぶ。つながった時・前面に戻った時・1分ごとに送信待ちを送る */
let started = false;
export function startSyncLoop(): void {
  if (started) return;
  started = true;
  NetInfo.addEventListener((n) => {
    const online = n.isConnected !== false && n.isInternetReachable !== false;
    const was = status.online;
    setStatus({ online });
    if (online && !was) void syncNow();
  });
  AppState.addEventListener('change', (a) => {
    if (a === 'active') void syncNow();
  });
  setInterval(() => {
    if (getState().entries.some((e) => needsSync(e) || e.pendingCoords)) void syncNow();
  }, 60_000);
  void syncNow();
}
