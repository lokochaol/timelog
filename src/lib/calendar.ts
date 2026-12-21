import { AuthError, OfflineError, parseEvent, type CalendarApi, type EventBody, type ListEvents, type RemoteEvent } from './sync';

const BASE = 'https://www.googleapis.com/calendar/v3';

export type CalendarItem = { id: string; summary: string; primary?: boolean; timeZone?: string };

async function call(token: string, method: string, path: string, body?: unknown): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(BASE + path, {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new OfflineError('network');
  }
  if (res.status === 401) throw new AuthError('unauthorized');
  return res;
}

async function fail(res: Response): Promise<never> {
  let msg = `${res.status}`;
  try {
    const j = (await res.json()) as { error?: { message?: string } };
    if (j.error?.message) msg += ` ${j.error.message}`;
  } catch {}
  throw new Error(msg);
}

export async function listCalendars(token: string): Promise<CalendarItem[]> {
  const res = await call(token, 'GET', '/users/me/calendarList?minAccessRole=writer&maxResults=250');
  if (!res.ok) await fail(res);
  const j = (await res.json()) as { items?: CalendarItem[] };
  return (j.items ?? []).map(({ id, summary, primary, timeZone }) => ({ id, summary, primary, timeZone }));
}

/** 書き出し先のデフォルトとして作るカレンダーの名前 */
export const APP_CALENDAR = 'TIME LOG.';

/** 権限が足りない（古いログインのまま）。ログインし直すと直る */
export class ScopeError extends Error {}

/** 一覧の中から「TIME LOG.」カレンダーを探す */
export function findAppCalendar(list: CalendarItem[]): CalendarItem | null {
  return list.find((c) => !c.primary && c.summary === APP_CALENDAR) ?? null;
}

/** 「TIME LOG.」カレンダーを作る。作ったカレンダーは Google カレンダーの一覧にも自動で入る */
export async function createAppCalendar(token: string): Promise<CalendarItem> {
  let timeZone: string | undefined;
  try {
    timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    timeZone = undefined;
  }
  const res = await call(token, 'POST', '/calendars', {
    summary: APP_CALENDAR,
    description: 'TIME LOG. — https://timelog.hirooka.me/about',
    ...(timeZone ? { timeZone } : {}),
  });
  if (res.status === 403) {
    const text = await res.text().catch(() => '');
    if (/scope|insufficient/i.test(text)) throw new ScopeError('insufficient scope');
    throw new Error(`403 ${text.slice(0, 200)}`);
  }
  if (!res.ok) await fail(res);
  const j = (await res.json()) as CalendarItem;
  return { id: j.id, summary: j.summary, timeZone: j.timeZone };
}

// 同時に2つ作らないよう、作っている間は同じ結果を返す
let inflight: Promise<CalendarItem> | null = null;
export function createAppCalendarOnce(token: string): Promise<CalendarItem> {
  inflight ??= createAppCalendar(token).finally(() => {
    inflight = null;
  });
  return inflight;
}

export function calendarApi(token: string): CalendarApi {
  const enc = encodeURIComponent;
  return {
    async upsert(calendarId: string, eventId: string, body: EventBody) {
      const res = await call(token, 'POST', `/calendars/${enc(calendarId)}/events`, { id: eventId, ...body });
      if (res.ok) return;
      if (res.status === 409) {
        // 既にある（前回の送信が届いていた／編集された）ので上書きする
        const put = await call(token, 'PATCH', `/calendars/${enc(calendarId)}/events/${eventId}`, { ...body, status: 'confirmed' });
        if (put.ok) return;
        await fail(put);
      }
      await fail(res);
    },
    async remove(calendarId: string, eventId: string) {
      const res = await call(token, 'DELETE', `/calendars/${enc(calendarId)}/events/${eventId}`);
      if (res.ok || res.status === 404 || res.status === 410) return;
      await fail(res);
    },
  };
}

/** 本アプリが書いた予定を読む（timeMin より後に終わるもの。消された予定も含む） */
export function listEvents(token: string): ListEvents {
  return async (calendarId, timeMin) => {
    const out: RemoteEvent[] = [];
    let pageToken: string | undefined;
    do {
      const q = new URLSearchParams({
        privateExtendedProperty: 'tl=1',
        showDeleted: 'true',
        singleEvents: 'true',
        timeMin: new Date(timeMin).toISOString(),
        maxResults: '250',
        fields: 'nextPageToken,items(id,status,updated,summary,description,location,start,end,extendedProperties)',
      });
      if (pageToken) q.set('pageToken', pageToken);
      const res = await call(token, 'GET', `/calendars/${encodeURIComponent(calendarId)}/events?${q}`);
      if (!res.ok) await fail(res);
      const j = (await res.json()) as { items?: Parameters<typeof parseEvent>[0][]; nextPageToken?: string };
      for (const raw of j.items ?? []) {
        const e = parseEvent(raw);
        if (e) out.push(e);
      }
      pageToken = j.nextPageToken;
    } while (pageToken);
    return out;
  };
}
