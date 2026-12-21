// 記録の開始・停止と、カレンダーへの送信をまとめる。
import NetInfo from '@react-native-community/netinfo';
import { AppState } from 'react-native';
import { APP_CALENDAR, calendarApi, createAppCalendarOnce, listEvents } from './calendar';
import { eventIdFor } from './eventId';
import { dropToken, getToken } from './googleAuth';
import { newId } from './id';
import { currentCoords, placeName } from './location';
import { editEntry, getState, retarget, setState, updateRunning, updateSettings } from './store';
import type { Running } from './types';
import { AuthError, OfflineError, applyResults, localResults, mergeRemote, needsSync, runningBody, syncEntries, type SyncResult } from './sync';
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
    running: { id, name: name.trim(), memo: '', start: Date.now(), place: null, placeStatus: recordPlace ? 'loading' : 'off', dirty: true, editedAt: Date.now() },
  }));
  if (recordPlace) void fillPlace(id);
  void syncNow();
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

/** 記録中の名前・メモを変える。少し待ってから、ほかの端末にも送る */
let editTimer: ReturnType<typeof setTimeout> | null = null;
export function editRunning(patch: Partial<Pick<Running, 'name' | 'memo'>>): void {
  updateRunning(patch);
  if (editTimer) clearTimeout(editTimer);
  editTimer = setTimeout(() => void syncNow(), 1500);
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
    calendarId: r.calendarId ?? s.settings.calendarId,
    sync: 'pending',
    // 記録中の予定をもう送っていれば、それを上書き（短ければ消す）する
    exported: r.pushed || undefined,
    editedAt: Date.now(),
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
    running: { id: newId(), name: e.name, memo: e.memo, start: e.start, place: e.place, placeStatus: e.place ? 'done' : 'off', dirty: true, editedAt: Date.now() },
    entries: s.entries.map((x) => (x.id === entryId ? { ...x, deleted: true, rev: x.rev + 1, editedAt: Date.now() } : x)),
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

/** ほかの端末の変更を読みにいく間隔 */
const PULL_EVERY = 30_000;
/** 記録中は、名前・メモの変更が早く届くよう短くする */
const PULL_EVERY_RUNNING = 10_000;
/** 読む範囲（これより前に終わった記録はそろえない） */
export const PULL_DAYS = 30;
let lastPull = 0;
let pullSoon = true;

/** 次の送信のついでに、ほかの端末の変更も読む */
export function pullNow(): Promise<void> {
  pullSoon = true;
  return syncNow();
}

async function syncOnce() {
  const st = getState();
  const pushEntries = st.entries.some((e) => needsSync(e) || e.pendingCoords);
  const pushRunning = !!st.running?.dirty;
  const every = st.running ? PULL_EVERY_RUNNING : PULL_EVERY;
  const pull = !!st.settings.calendarId && (pullSoon || Date.now() - lastPull > every);
  if (!pushEntries && !pushRunning && !pull) return;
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
      await sendRunning(token);
      if (pull) await pullRemote(token);
      setStatus({ needsLogin: false, online: true });
    } catch (err) {
      results = (err as { partial?: SyncResult[] }).partial ?? results;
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

/** 記録中の予定を送る。ほかの端末はこれを見て記録中を引き継ぐ */
async function sendRunning(token: string) {
  const st = getState();
  const r = st.running;
  const calendarId = r?.calendarId ?? st.settings.calendarId;
  if (!r?.dirty || !calendarId) return;
  try {
    await calendarApi(token).upsert(calendarId, eventIdFor(r.id), runningBody(r, st.settings, Date.now()));
  } catch (err) {
    if (err instanceof AuthError || err instanceof OfflineError) throw err;
    return; // 送れなくても記録は手元にあるので、次の機会に
  }
  setState((s) =>
    s.running?.id === r.id
      ? // 送っている間に変わっていたら、もう一度送る
        { ...s, running: { ...s.running, pushed: true, calendarId, dirty: s.running !== r } }
      : s,
  );
}

/** ほかの端末（と Google カレンダーでの編集）の変更を読んで、手元の記録に合わせる */
async function pullRemote(token: string) {
  const calendarId = getState().settings.calendarId;
  if (!calendarId) return;
  pullSoon = false;
  lastPull = Date.now();
  const since = Date.now() - PULL_DAYS * 24 * 60 * 60 * 1000;
  let remote;
  try {
    remote = await listEvents(token)(calendarId, since);
  } catch (err) {
    if (err instanceof AuthError || err instanceof OfflineError) throw err;
    return; // 読めなかったら次の機会に（手元は変えない）
  }
  setState((s) => {
    if (s.settings.calendarId !== calendarId) return s;
    const m = mergeRemote(s, remote, calendarId, s.settings.calendarId, since);
    return m.changed ? { ...s, entries: m.entries, running: m.running } : s;
  });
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

/**
 * 同期を入れる前に送った記録には、同期用の印が付いていない。
 * 印が無いとほかの端末から見えず、消されたものと区別もつかないので、読む範囲の分だけ一度送り直す。
 */
function tagOldEntries() {
  if (getState().settings.tagged) return;
  const since = Date.now() - PULL_DAYS * 24 * 60 * 60 * 1000;
  setState((s) => ({
    ...s,
    settings: { ...s.settings, tagged: true },
    entries: s.entries.map((e) => (e.exported && e.sync === 'synced' && e.end > since ? { ...e, sync: 'pending', rev: e.rev + 1 } : e)),
  }));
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
    if (a === 'active') void pullNow();
  });
  // 前面にある間は、送信待ちを送り、ほかの端末の変更を読む
  setInterval(() => {
    if (AppState.currentState === 'active' || AppState.currentState == null) void syncNow();
  }, PULL_EVERY_RUNNING);
  tagOldEntries();
  void pullNow();
}
