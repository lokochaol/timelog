import { test } from 'node:test';
import assert from 'node:assert/strict';
import { entryIdFor, eventIdFor } from '../src/lib/eventId';
import { eventBody, mergeRemote, nameFromSummary, parseEvent, runningBody, type RemoteEvent } from '../src/lib/sync';
import { defaultSettings, type Entry, type Running } from '../src/lib/types';

const CAL = 'tl-cal';
const H = 60 * 60 * 1000;
const now = Date.UTC(2026, 11, 21, 12, 0);
const since = now - 30 * 24 * H;
const ID1 = '3f2a9c1e-0b4d-4e8f-9a7b-1c2d3e4f5a6b';
const ID2 = 'aaaaaaaa-0000-4000-8000-000000000002';

const entry = (over: Partial<Entry> = {}): Entry => ({
  id: ID1,
  name: '読書',
  memo: '',
  place: null,
  start: now - 2 * H,
  end: now - H,
  calendarId: CAL,
  sync: 'synced',
  exported: true,
  rev: 1,
  ...over,
});
const remote = (e: Entry, over: Partial<RemoteEvent> = {}): RemoteEvent => ({
  eventId: eventIdFor(e.id),
  cancelled: false,
  running: false,
  name: e.name,
  memo: e.memo,
  place: e.place,
  start: e.start,
  end: e.end,
  edited: e.editedAt ?? now - H,
  ...over,
});
const merge = (entries: Entry[], running: Running | null, rs: RemoteEvent[]) => mergeRemote({ entries, running }, rs, CAL, CAL, since);

test('予定 ID から記録の ID に戻せる', () => {
  assert.equal(entryIdFor(eventIdFor(ID1)), ID1);
  assert.equal(entryIdFor(eventIdFor(ID2)), ID2);
  assert.equal(entryIdFor('abc123'), null);
});

test('予定名から名前に戻す', () => {
  assert.equal(nameFromSummary('[LOG] 読書'), '読書');
  assert.equal(nameFromSummary('読書'), '読書');
  assert.equal(nameFromSummary('[LOG] （名前なし）'), '');
  assert.equal(nameFromSummary('[LOG] (untitled)'), '');
});

test('送る予定に同期用の印が付く', () => {
  const s = { ...defaultSettings, calendarId: CAL };
  assert.deepEqual(eventBody(entry({ editedAt: 123 }), s).extendedProperties, { private: { tl: '1', tlRunning: '0', tlEdited: '123' } });
  // メモ・場所が空でも送る（上書きで前の値を消すため）
  const empty = eventBody(entry({ memo: '', place: null }), s);
  assert.equal(empty.description, '');
  assert.equal(empty.location, '');
  const r: Running = { id: ID1, name: 'a', memo: '', start: now - 10_000, place: null, placeStatus: 'off' };
  const b = runningBody(r, s, now);
  assert.equal(b.extendedProperties?.private.tlRunning, '1');
  assert.equal(Date.parse(b.end.dateTime) - Date.parse(b.start.dateTime), 60_000); // 最低1分
});

test('Calendar API の予定を読む', () => {
  const e = parseEvent({
    id: 'tlabc',
    summary: '[LOG] 読書',
    description: 'メモ',
    location: '渋谷区',
    start: { dateTime: '2026-12-21T01:00:00Z' },
    end: { dateTime: '2026-12-21T02:00:00Z' },
    extendedProperties: { private: { tl: '1', tlRunning: '0', tlEdited: '1797800000000' } },
  });
  assert.deepEqual(e, { eventId: 'tlabc', cancelled: false, running: false, name: '読書', memo: 'メモ', place: '渋谷区', start: Date.UTC(2026, 11, 21, 1), end: Date.UTC(2026, 11, 21, 2), edited: 1797800000000 });
  // 場所が空文字なら null
  assert.equal(parseEvent({ id: 'x', location: '', start: { dateTime: '2026-12-21T01:00:00Z' }, end: { dateTime: '2026-12-21T02:00:00Z' }, extendedProperties: { private: { tl: '1' } } })?.place, null);
  // 消された予定は消された時刻
  assert.equal(parseEvent({ id: 'x', status: 'cancelled', updated: '2026-12-21T03:00:00Z' })?.edited, Date.UTC(2026, 11, 21, 3));
  assert.equal(parseEvent({ id: 'x', summary: 'ほかの予定', start: { dateTime: '2026-12-21T01:00:00Z' }, end: { dateTime: '2026-12-21T02:00:00Z' } }), null);
  assert.equal(parseEvent({ id: 'x', status: 'cancelled' })?.cancelled, true);
});

test('ほかの端末の記録を足す', () => {
  const other = entry({ id: ID2, name: 'ジム' });
  const m = merge([entry()], null, [remote(entry()), remote(other)]);
  assert.equal(m.changed, true);
  assert.deepEqual(m.entries.map((e) => [e.id, e.name, e.sync, e.calendarId]), [
    [ID1, '読書', 'synced', CAL],
    [ID2, 'ジム', 'synced', CAL],
  ]);
});

test('変わっていなければ何もしない', () => {
  const m = merge([entry()], null, [remote(entry())]);
  assert.equal(m.changed, false);
});

test('ほかの端末・Google カレンダーでの編集に合わせる', () => {
  const m = merge([entry()], null, [remote(entry(), { name: '読書（小説）', end: now - H / 2 })]);
  assert.equal(m.entries[0].name, '読書（小説）');
  assert.equal(m.entries[0].end, now - H / 2);
  assert.equal(m.entries[0].rev, 2);
  assert.equal(m.entries[0].sync, 'synced');
});

test('送信待ちの記録は手元を優先する', () => {
  const local = entry({ sync: 'pending', name: '手元で直した', editedAt: now });
  const m = merge([local], null, [remote(entry(), { name: '古い' })]);
  assert.equal(m.entries[0].name, '手元で直した');
  // 消した記録も、送るまでは残す
  const del = merge([entry({ deleted: true, editedAt: now })], null, [remote(entry())]);
  assert.equal(del.entries.length, 1);
});

test('ほかの端末で消された記録を消す', () => {
  assert.equal(merge([entry()], null, [remote(entry(), { cancelled: true })]).entries.length, 0);
  assert.equal(merge([entry()], null, []).entries.length, 0); // 見つからない
});

test('読んだ範囲より前の記録・ほかのカレンダーの記録・書き出していない記録は消さない', () => {
  const old = entry({ start: since - 2 * H, end: since - H });
  const elsewhere = entry({ id: ID2, calendarId: 'other' });
  const skipped = entry({ id: 'aaaaaaaa-0000-4000-8000-000000000003', sync: 'skipped', exported: false });
  const m = merge([old, elsewhere, skipped], null, []);
  assert.equal(m.entries.length, 3);
  assert.equal(m.changed, false);
});

test('ほかの端末の記録中を引き継ぐ', () => {
  const r = entry({ id: ID2, name: '設計' });
  const m = merge([], null, [remote(r, { running: true })]);
  assert.equal(m.running?.id, ID2);
  assert.equal(m.running?.name, '設計');
  assert.equal(m.running?.start, r.start);
  assert.equal(m.running?.pushed, true);
  assert.equal(m.running?.calendarId, CAL);
  assert.equal(m.entries.length, 0);
});

test('手元で記録中なら、ほかの記録中は引き継がない', () => {
  const mine: Running = { id: ID1, name: '自分', memo: '', start: now, place: null, placeStatus: 'off', dirty: true };
  const m = merge([], mine, [remote(entry({ id: ID2 }), { running: true })]);
  assert.equal(m.running?.id, ID1);
});

test('ほかの端末で止められたら、記録中をやめて記録にする', () => {
  const mine: Running = { id: ID1, name: '読書', memo: '', start: now - 2 * H, place: null, placeStatus: 'off', pushed: true, calendarId: CAL };
  const m = merge([], mine, [remote(entry())]);
  assert.equal(m.running, null);
  assert.deepEqual(m.entries.map((e) => e.id), [ID1]);
  // 止めて取り消された（予定が消えた）
  assert.equal(merge([], mine, [remote(entry(), { cancelled: true })]).running, null);
  // まだ送っていない記録中は、カレンダーに無くても続ける
  assert.equal(merge([], { ...mine, pushed: false, dirty: true }, []).running?.id, ID1);
});

test('手元で止めて送る前なら、カレンダーの記録中は無視する', () => {
  const stopped = entry({ sync: 'pending', editedAt: now });
  const m = merge([stopped], null, [remote(stopped, { running: true })]);
  assert.equal(m.running, null);
  assert.equal(m.entries.length, 1);
});

test('記録中の名前・メモ・場所を、ほかの端末に合わせる', () => {
  const mine: Running = { id: ID1, name: '読書', memo: '', start: now - H, place: null, placeStatus: 'off', pushed: true, calendarId: CAL };
  const r = remote(entry(), { running: true, name: '読書（小説）', memo: '3章まで', place: '渋谷区' });
  const m = merge([], mine, [r]);
  assert.equal(m.changed, true);
  assert.equal(m.running?.id, ID1);
  assert.equal(m.running?.name, '読書（小説）');
  assert.equal(m.running?.memo, '3章まで');
  assert.equal(m.running?.place, '渋谷区');
  assert.equal(m.entries.length, 0);
});

test('記録中に手元で直して送る前なら、手元を優先する', () => {
  const mine: Running = { id: ID1, name: '手元の名前', memo: '手元のメモ', start: now - H, place: null, placeStatus: 'off', pushed: true, dirty: true, editedAt: now, calendarId: CAL };
  const m = merge([], mine, [remote(entry(), { running: true, name: '古い', memo: '古い', edited: now - 60_000 })]);
  assert.equal(m.running?.name, '手元の名前');
  assert.equal(m.running?.memo, '手元のメモ');
});

test('記録中のメモの前後の空白の違いだけなら変えない', () => {
  const mine: Running = { id: ID1, name: '読書', memo: '3章まで\n', start: now - H, place: null, placeStatus: 'off', pushed: true, calendarId: CAL };
  const m = merge([], mine, [remote(entry(), { running: true, name: '読書', memo: '3章まで' })]);
  assert.equal(m.changed, false);
  assert.equal(m.running?.memo, '3章まで\n');
});

test('送信待ちでも、ほかの端末であとから直された記録はそちらに合わせる', () => {
  const local = entry({ sync: 'pending', memo: '古い手元のメモ', editedAt: now - 10 * 60_000 });
  const m = merge([local], null, [remote(entry(), { memo: '新しいメモ', edited: now - 60_000 })]);
  assert.equal(m.entries[0].memo, '新しいメモ');
  assert.equal(m.entries[0].sync, 'synced');
  assert.equal(m.changed, true);
});

test('送信待ちの手元の方が新しければ手元のまま', () => {
  const local = entry({ sync: 'pending', memo: '新しい手元のメモ', editedAt: now - 60_000 });
  const m = merge([local], null, [remote(entry(), { memo: '古いメモ', edited: now - 10 * 60_000 })]);
  assert.equal(m.entries[0].memo, '新しい手元のメモ');
  assert.equal(m.entries[0].sync, 'pending');
});

test('メモを消したのがほかの端末なら、手元のメモも消える', () => {
  const m = merge([entry({ memo: '3章まで' })], null, [remote(entry(), { memo: '', edited: now })]);
  assert.equal(m.entries[0].memo, '');
});

test('手元で消したあとに、ほかの端末で直されていたら直された方を残す', () => {
  const del = entry({ deleted: true, sync: 'pending', editedAt: now - 10 * 60_000 });
  const m = merge([del], null, [remote(entry(), { memo: 'あとで直した', edited: now - 60_000 })]);
  assert.equal(m.entries.length, 1);
  assert.equal(m.entries[0].deleted, false);
  assert.equal(m.entries[0].memo, 'あとで直した');
});

test('手元で直したあとに、ほかの端末で消されていたら消す', () => {
  const edited = entry({ sync: 'pending', memo: '直した', editedAt: now - 10 * 60_000 });
  assert.equal(merge([edited], null, [remote(entry(), { cancelled: true, edited: now - 60_000 })]).entries.length, 0);
  // 手元の編集の方が新しければ残す（送ると元に戻る）
  const later = entry({ sync: 'pending', memo: '直した', editedAt: now - 60_000 });
  assert.equal(merge([later], null, [remote(entry(), { cancelled: true, edited: now - 10 * 60_000 })]).entries.length, 1);
});

test('記録中のメモ：送る前の手元の変更より、ほかの端末の変更が新しければそちら', () => {
  const mine: Running = { id: ID1, name: '読書', memo: '古い', start: now - H, place: null, placeStatus: 'off', pushed: true, dirty: true, editedAt: now - 30_000, calendarId: CAL };
  const m = merge([], mine, [remote(entry(), { running: true, memo: '新しい', edited: now - 5_000 })]);
  assert.equal(m.running?.memo, '新しい');
  assert.equal(m.running?.dirty, false);
});

test('記録中のメモを消したのがほかの端末なら、手元も消える', () => {
  const mine: Running = { id: ID1, name: '読書', memo: '3章まで', start: now - H, place: null, placeStatus: 'off', pushed: true, editedAt: now - 30_000, calendarId: CAL };
  const m = merge([], mine, [remote(entry(), { running: true, memo: '', edited: now - 5_000 })]);
  assert.equal(m.running?.memo, '');
});
