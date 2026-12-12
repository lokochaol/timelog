import { AuthError, OfflineError, type CalendarApi, type EventBody } from './sync';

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
