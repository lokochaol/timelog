import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eventIdFor } from '../src/lib/eventId';
import { clock, dur, total, withTime, dayKey, dayLabel, hm, setFormat } from '../src/lib/format';
import { placeFromGsi, roughen } from '../src/lib/place';
import { pickLang, setLang, stringsFor } from '../src/lib/strings';
import { eventBody, syncEntries, applyResults, localResults, AuthError, type CalendarApi, type EventBody } from '../src/lib/sync';
import { defaultSettings, type Entry } from '../src/lib/types';

test('予定 ID は base32hex で毎回同じ', () => {
  const id = eventIdFor('3f2a9c1e-0b4d-4e8f-9a7b-1c2d3e4f5a6b');
  assert.match(id, /^[0-9a-v]{5,1024}$/);
  assert.equal(id, eventIdFor('3f2a9c1e-0b4d-4e8f-9a7b-1c2d3e4f5a6b'));
  assert.notEqual(id, eventIdFor('3f2a9c1e-0b4d-4e8f-9a7b-1c2d3e4f5a6c'));
});

test('時間の表示', () => {
  assert.equal(clock(5076000), '01:24:36');
  assert.equal(dur(91 * 60000), '1:31');
  assert.equal(total(276 * 60000), '4h 36m');
  assert.equal(total(25 * 60000), '25m');
  const base = new Date(2026, 11, 12, 9, 0).getTime();
  assert.equal(new Date(withTime(base, '14:02')!).getHours(), 14);
  assert.equal(withTime(base, '25:00'), null);
  assert.equal(dayKey(base), '2026-12-12');
});

test('国土地理院の結果を町名・丁目までの住所にする', () => {
  assert.equal(placeFromGsi({ results: { muniCd: '13113', lv01Nm: '神南一丁目' } }), '渋谷区神南一丁目');
  assert.equal(placeFromGsi({ results: { muniCd: '1101', lv01Nm: '北一条西二丁目' } }), '札幌市中央区北一条西二丁目');
  assert.equal(placeFromGsi({ results: { muniCd: '13113', lv01Nm: '−' } }), '渋谷区');
  assert.equal(placeFromGsi({ results: null }), null);
  assert.deepEqual(roughen({ lat: 35.66234, lon: 139.69871 }), { lat: 35.662, lon: 139.699 });
});

const entry = (over: Partial<Entry> = {}): Entry => ({
  id: 'aaaaaaaa-0000-4000-8000-000000000001',
  name: 'techblog 執筆',
  memo: '図を2枚',
  place: '渋谷区神南一丁目',
  start: Date.UTC(2026, 11, 12, 5, 2),
  end: Date.UTC(2026, 11, 12, 6, 33),
  calendarId: null,
  sync: 'pending',
  rev: 1,
  ...over,
});

function fakeApi() {
  const calls: string[] = [];
  const bodies: EventBody[] = [];
  const api: CalendarApi = {
    async upsert(cal, id, body) { calls.push(`upsert ${cal} ${id}`); bodies.push(body); },
    async remove(cal, id) { calls.push(`remove ${cal} ${id}`); },
  };
  return { api, calls, bodies };
}

const settings = { ...defaultSettings, calendarId: 'work@example.com' };

test('送っていない記録をデフォルトのカレンダーに送る', async () => {
  const { api, calls, bodies } = fakeApi();
  const done = entry({ id: 'bbbbbbbb-0000-4000-8000-000000000002', sync: 'synced', exported: true });
  const results = await syncEntries([entry(), done], settings, api);
  assert.equal(calls.length, 1);
  assert.match(calls[0], /^upsert work@example.com tl/);
  assert.equal(bodies[0].summary, '[LOG] techblog 執筆');
  assert.equal(bodies[0].location, '渋谷区神南一丁目');
  assert.equal(bodies[0].description, '図を2枚');
  const after = applyResults([entry(), done], results);
  assert.equal(after[0].sync, 'synced');
  assert.equal(after[0].exported, true);
});

test('5分未満は書き出さず、削除はカレンダーからも消す', async () => {
  const { api, calls } = fakeApi();
  const short = entry({ end: entry().start + 4 * 60000 });
  const gone = entry({ id: 'cccccccc-0000-4000-8000-000000000003', deleted: true, exported: true, sync: 'synced' });
  const results = await syncEntries([short, gone], settings, api);
  assert.deepEqual(calls.map((c) => c.split(' ')[0]), ['remove']);
  const after = applyResults([short, gone], results);
  assert.equal(after.length, 1);
  assert.equal(after[0].sync, 'skipped');
});

test('送信中に編集された記録は送り直し待ちのまま', async () => {
  const { api } = fakeApi();
  const results = await syncEntries([entry()], settings, api);
  const after = applyResults([entry({ rev: 2, name: '変更後' })], results);
  assert.equal(after[0].sync, 'pending');
});

test('書き出し先が未設定なら待つ', async () => {
  const { api, calls } = fakeApi();
  const results = await syncEntries([entry()], { ...settings, calendarId: null }, api);
  assert.equal(calls.length, 0);
  assert.equal(results.length, 0);
});

test('ログイン切れは途中で止める', async () => {
  const api: CalendarApi = { async upsert() { throw new AuthError('x'); }, async remove() {} };
  await assert.rejects(syncEntries([entry()], settings, api), AuthError);
});

test('ログインしていなくても、5分未満と未送信の削除は手元で片付く', () => {
  const short = entry({ end: entry().start + 60000 });
  const gone = entry({ id: 'dddddddd-0000-4000-8000-000000000004', deleted: true });
  const kept = entry({ id: 'eeeeeeee-0000-4000-8000-000000000005', deleted: true, exported: true });
  const after = applyResults([short, gone, kept], localResults([short, gone, kept], settings));
  assert.deepEqual(after.map((e) => [e.id.slice(0, 4), e.sync]), [['aaaa', 'skipped'], ['eeee', 'pending']]);
});

test('pickLang: 日本語だけ ja、それ以外は en', () => {
  assert.equal(pickLang('ja'), 'ja');
  assert.equal(pickLang('ja-JP'), 'ja');
  assert.equal(pickLang('en'), 'en');
  assert.equal(pickLang('zh-Hans'), 'en');
  assert.equal(pickLang(null), 'en');
});

test('eventBody: 名前なしの予定名は言語に合わせる', () => {
  const e = entry({ name: '' });
  try {
    setLang('en');
    assert.equal(eventBody(e, { ...settings, prefix: false }).summary, '(untitled)');
    setLang('ja');
    assert.equal(eventBody(e, { ...settings, prefix: false }).summary, '（名前なし）');
  } finally {
    setLang('ja');
  }
});

test('strings: 英語と日本語で同じ項目がそろっている', () => {
  const ja = stringsFor('ja');
  const en = stringsFor('en');
  assert.deepEqual(Object.keys(en).sort(), Object.keys(ja).sort());
  for (const [k, v] of Object.entries(en)) assert.equal(typeof v, typeof ja[k as keyof typeof ja], k);
});

test('日付・時刻の書き方は地域と時計の設定に合わせる', () => {
  const t = new Date(2026, 11, 4, 14, 2).getTime(); // 12/4 FRI 14:02
  const midnight = new Date(2026, 11, 4, 0, 5).getTime();
  const noon = new Date(2026, 11, 4, 12, 5).getTime();
  try {
    setFormat({ dayFirst: false, h24: true });
    assert.equal(dayLabel(t), '12.04 FRI');
    assert.equal(hm(t), '14:02');

    setFormat({ dayFirst: true, h24: false });
    assert.equal(dayLabel(t), '04.12 FRI');
    assert.equal(hm(t), '2:02 PM');
    assert.equal(hm(midnight), '12:05 AM');
    assert.equal(hm(noon), '12:05 PM');

    // 12時間表示でも 24時間の書き方でも読める
    const at = (h: number, m: number) => new Date(2026, 11, 4, h, m).getTime();
    assert.equal(withTime(t, '2:02 PM'), at(14, 2));
    assert.equal(withTime(t, '2:02pm'), at(14, 2));
    assert.equal(withTime(t, '12:05 AM'), at(0, 5));
    assert.equal(withTime(t, '12:05 p.m.'), at(12, 5));
    assert.equal(withTime(t, '14:02'), at(14, 2));
    assert.equal(withTime(t, '13:00 PM'), null);
    assert.equal(withTime(t, '0:30 AM'), null);
  } finally {
    setFormat({ dayFirst: false, h24: true });
  }
});

test('「TIME LOG.」カレンダー: 一覧から探し、無ければ作る', async () => {
  const { findAppCalendar, createAppCalendar, ScopeError, APP_CALENDAR } = await import('../src/lib/calendar');
  assert.equal(findAppCalendar([{ id: 'p', summary: 'TIME LOG.', primary: true }, { id: 'w', summary: '仕事' }]), null);
  assert.equal(findAppCalendar([{ id: 'w', summary: '仕事' }, { id: 't', summary: APP_CALENDAR }])?.id, 't');

  const realFetch = globalThis.fetch;
  try {
    let sent: { method?: string; body?: string } = {};
    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      sent = { method: init.method, body: String(init.body) };
      return new Response(JSON.stringify({ id: 'new@group.calendar.google.com', summary: APP_CALENDAR, timeZone: 'Asia/Tokyo' }), { status: 200 });
    }) as typeof fetch;
    const cal = await createAppCalendar('tok');
    assert.equal(cal.id, 'new@group.calendar.google.com');
    assert.equal(sent.method, 'POST');
    assert.equal(JSON.parse(sent.body!).summary, 'TIME LOG.');

    // 古いログインで権限が足りない時は、ログインし直してもらう
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ error: { message: 'Request had insufficient authentication scopes.' } }), { status: 403 })) as typeof fetch;
    await assert.rejects(createAppCalendar('tok'), ScopeError);
  } finally {
    globalThis.fetch = realFetch;
  }
});
