import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { editRunning, getSyncStatus, start, stop, subscribeSync, undoStop } from '../lib/engine';
import { clock, dayKey, dayLabel, dur, hm, total, uses24h } from '../lib/format';
import { S } from '../lib/strings';
import { updateRunning, useAppState } from '../lib/store';
import { SHORT_MS, type Entry } from '../lib/types';
import { Page, useLayout } from '../ui/Page';
import { B, Bar, Btn, Label, M, MB, RecDot, T, Tag, Toast, useNow } from '../ui/ui';
import { C, F } from '../ui/theme';

type Done = { entry: Entry; online: boolean; at: number };

export default function Timer() {
  const running = useAppState((s) => s.running);
  const entries = useAppState((s) => s.entries);
  const settings = useAppState((s) => s.settings);
  const sync = useSyncExternalStore(subscribeSync, getSyncStatus, getSyncStatus);
  const t = S();
  const [name, setName] = useState('');
  const [done, setDone] = useState<Done | null>(null);
  const now = useNow(!!running || !!done);

  // STOP 直後のお知らせは 12 秒で消す
  useEffect(() => {
    if (done && now - done.at > 12000) setDone(null);
  }, [done, now]);

  const live = entries.filter((e) => !e.deleted);
  const recent = useMemo(() => {
    const seen = new Set<string>();
    return live.map((e) => e.name).filter((n) => n && !seen.has(n) && seen.add(n)).slice(0, 6);
  }, [live]);
  const layout = useLayout();

  if (running) return <Recording onStopped={(r) => setDone({ ...r, at: Date.now() })} />;

  const onStart = () => {
    start(name);
    setName('');
    setDone(null);
  };

  const doneEntry = done && entries.find((e) => e.id === done.entry.id);
  const doneText = (() => {
    if (!done || !doneEntry) return null;
    const what = `${doneEntry.name || t.untitled} ${total(doneEntry.end - doneEntry.start)}`;
    if (settings.skipShort && doneEntry.end - doneEntry.start < SHORT_MS) return t.recordedShort(what);
    if (doneEntry.sync === 'synced') return t.exportedTo(what, settings.calendarName ?? t.calendar);
    if (!settings.calendarId || sync.needsLogin) return t.recordedNeedsLogin(what);
    if (!sync.online || !done.online) return t.recordedOffline(what);
    return t.exporting(what);
  })();

  return (
    <Page header={<Bar />} side={<Days />}>
      <Label>{t.task}</Label>
      <TextInput
        value={name}
        onChangeText={setName}
        placeholder={t.taskPlaceholder}
        placeholderTextColor={C.ph}
        style={[st.field, layout === 'wide' && st.fieldWide]}
        returnKeyType="go"
        onSubmitEditing={onStart}
        accessibilityLabel={t.task}
      />
      {recent.length > 0 && (
        <View style={st.chips}>
          {recent.map((r) => (
            <Tag key={r} onPress={() => setName(r)}>
              {r}
            </Tag>
          ))}
        </View>
      )}
      {layout === 'wide' && (
        <View style={st.kv}>
          <KV k="CALENDAR">
            <T>
              {settings.calendarName ?? t.notSet} <T style={st.small}>{t.settingsDefault}</T>
            </T>
          </KV>
          <KV k="PLACE">
            <T style={{ color: C.muted }}>{settings.recordPlace ? t.placeOnStart : t.placeOff}</T>
          </KV>
        </View>
      )}
      <Btn onPress={onStart} style={[{ marginTop: 28 }, layout === 'wide' && st.startWide]}>
        START
      </Btn>
      {doneText && (
        <View style={{ marginTop: 12 }}>
          <Toast action={t.undo} onAction={() => (undoStop(done!.entry.id), setDone(null))}>
            {doneText}
          </Toast>
        </View>
      )}
    </Page>
  );
}

/**
 * 右の列（1列のときは下）に出す記録。
 * 1列のときは今日だけ、2列のときは今日と、その前に記録がある日も出す。
 * 記録中なら今日の先頭に、経過時間つきで出す。
 */
function Days() {
  const entries = useAppState((s) => s.entries);
  const running = useAppState((s) => s.running);
  const layout = useLayout();
  const now = useNow(!!running);
  const t = S();
  const wide = layout !== 'narrow';
  const todayKey = dayKey(Date.now());

  const days = useMemo(() => {
    const map = new Map<string, Entry[]>();
    for (const e of entries.filter((x) => !x.deleted).sort((a, b) => b.start - a.start)) {
      const k = dayKey(e.start);
      map.set(k, [...(map.get(k) ?? []), e]);
    }
    const today = map.get(todayKey) ?? [];
    const before = [...map.entries()].find(([k]) => k !== todayKey && k < todayKey);
    const list = [{ key: todayKey, label: 'TODAY', items: today }];
    if (wide && before) list.push({ key: before[0], label: dayLabel(before[1][0].start), items: before[1] });
    return list;
  }, [entries, todayKey, wide]);

  return (
    <View>
      {days.map((d, i) => {
        // 1列のときは今までどおり古い順、2列のときは新しい順（記録中を一番上に）
        const items = wide ? d.items : [...d.items].reverse();
        const runningHere = !!running && d.key === todayKey;
        const sum = d.items.reduce((a, e) => a + e.end - e.start, 0) + (runningHere ? now - running!.start : 0);
        return (
          <View key={d.key} style={i > 0 && { marginTop: 24 }}>
            <View style={[st.secRow, wide && st.secRowWide]}>
              <Label>{d.label}</Label>
              {(items.length > 0 || runningHere) && <M style={st.muted}>{total(sum)}</M>}
            </View>
            {runningHere && wide && (
              <View style={[st.tr, st.trNow]}>
                <View style={st.nowDot} />
                <M style={[st.num, !uses24h() && st.num12]}>{hm(running!.start)}</M>
                <View style={{ flex: 1 }}>
                  <T style={st.cellName} numberOfLines={1}>
                    {running!.name || t.untitled}
                  </T>
                  <T style={st.place}>{t.recording}</T>
                </View>
                <M style={st.num}>{dur(now - running!.start)}</M>
              </View>
            )}
            {items.length === 0 && !runningHere ? (
              <T style={[st.muted, { marginTop: 8 }]}>{t.none}</T>
            ) : (
              items.map((e) => (
                <View key={e.id} style={st.tr}>
                  <M style={[st.num, !uses24h() && st.num12]}>{hm(e.start)}</M>
                  <View style={{ flex: 1 }}>
                    <T style={st.cellName} numberOfLines={1}>
                      {e.name || t.untitled}
                    </T>
                    {wide && e.place ? (
                      <T style={st.place} numberOfLines={1}>
                        {e.place}
                      </T>
                    ) : null}
                  </View>
                  <M style={st.num}>{dur(e.end - e.start)}</M>
                </View>
              ))
            )}
          </View>
        );
      })}
    </View>
  );
}

function Recording({ onStopped }: { onStopped: (r: { entry: Entry; online: boolean }) => void }) {
  const r = useAppState((s) => s.running)!;
  const calendarName = useAppState((s) => s.settings.calendarName);
  const t = S();
  const now = useNow();
  const [renaming, setRenaming] = useState(false);
  const layout = useLayout();
  const [memo, setMemo] = useState(r.memo);
  const memoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const memoFocused = useRef(false);
  // ほかの端末でメモが直されたら、入力中でなければ合わせる
  useEffect(() => {
    if (!memoFocused.current && !memoTimer.current) setMemo(r.memo);
  }, [r.memo]);

  const onMemo = (v: string) => {
    setMemo(v);
    if (memoTimer.current) clearTimeout(memoTimer.current);
    memoTimer.current = setTimeout(() => {
      memoTimer.current = null;
      editRunning({ memo: v });
    }, 300);
  };
  const onStop = () => {
    if (memoTimer.current) clearTimeout(memoTimer.current);
    updateRunning({ memo });
    const r = stop();
    if (r) onStopped(r);
  };

  const place =
    r.placeStatus === 'loading' ? t.placeLoading : r.placeStatus === 'failed' ? t.placeFailed : r.placeStatus === 'off' ? t.placeOff : r.place ?? '—';

  const name = renaming ? (
    <TextInput
      value={r.name}
      onChangeText={(v) => editRunning({ name: v })}
      autoFocus
      onSubmitEditing={() => setRenaming(false)}
      style={[st.field, { marginTop: 4 }]}
      accessibilityLabel={t.task}
    />
  ) : (
    <B style={[st.recName, layout === 'wide' && st.recNameWide]}>{r.name || t.untitled}</B>
  );
  const head = (
    <>
      <View style={st.rec}>
        <RecDot />
        <MB style={st.recText}>REC</MB>
      </View>
      {name}
      <MB style={[st.big, layout === 'wide' && st.bigWide, layout === 'land' && st.bigLand]} accessibilityLabel={t.elapsed}>
        {clock(now - r.start)}
      </MB>
    </>
  );
  const details = (
    <View style={[st.kv, layout === 'land' && { marginTop: 0 }]}>
      <KV k="START">
        <M>{hm(r.start)}</M>
      </KV>
      <KV k="PLACE">
        <T style={{ color: C.muted }}>{place}</T>
      </KV>
      <KV k="CALENDAR">
        <T>
          {calendarName ?? t.notSet} {layout !== 'land' && <T style={st.small}>{t.settingsDefault}</T>}
        </T>
      </KV>
    </View>
  );
  const memoBox = (
    <TextInput
      value={memo}
      onChangeText={onMemo}
      onFocus={() => (memoFocused.current = true)}
      onBlur={() => {
        memoFocused.current = false;
        if (!memoTimer.current) setMemo(r.memo); // 入力中にほかの端末で直された分に合わせる
      }}
      multiline
      placeholder={t.memoPlaceholder}
      placeholderTextColor={C.ph}
      style={[st.memo, layout === 'land' && st.memoLand]}
      accessibilityLabel={t.memo}
    />
  );
  const stopBtn = <Btn onPress={onStop} style={layout === 'wide' && { flex: 3 }}>{t.stopAndExport}</Btn>;
  const renameBtn = (
    <Btn ghost onPress={() => setRenaming((v) => !v)} style={layout === 'wide' ? { flex: 1, minHeight: 56 } : { marginTop: 8 }}>
      {renaming ? t.renameDone : t.rename}
    </Btn>
  );

  // スマホ横：左に時計と STOP、右に詳細とメモ
  if (layout === 'land')
    return (
      <Page
        header={<Bar />}
        footer={stopBtn}
        side={
          <>
            {details}
            <Label style={{ marginTop: 12, marginBottom: 6 }}>{t.memo}</Label>
            {memoBox}
            {renameBtn}
          </>
        }
      >
        {head}
      </Page>
    );

  // PC・タブレット：左に記録中の内容、右に今日の記録
  if (layout === 'wide')
    return (
      <Page
        header={<Bar />}
        side={<Days />}
        footer={
          <View style={{ flexDirection: 'row', gap: 12 }}>
            {stopBtn}
            {renameBtn}
          </View>
        }
      >
        {head}
        {details}
        <Label style={{ marginTop: 20, marginBottom: 6 }}>{t.memo}</Label>
        {memoBox}
      </Page>
    );

  return (
    <Page
      header={<Bar />}
      footer={
        <>
          {stopBtn}
          {renameBtn}
        </>
      }
    >
      {head}
      {details}
      <Label style={{ marginTop: 20, marginBottom: 6 }}>{t.memo}</Label>
      {memoBox}
    </Page>
  );
}

const KV = ({ k, children }: { k: string; children: React.ReactNode }) => (
  <View style={st.kvRow}>
    <MB style={st.kvKey}>{k}</MB>
    <View style={{ flex: 1 }}>{children}</View>
  </View>
);

const st = StyleSheet.create({
  field: { borderBottomWidth: 1, borderBottomColor: C.fg, fontFamily: F.text, fontSize: 17, paddingVertical: 8, color: C.fg, outlineStyle: 'none' } as never,
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  secRow: { flexDirection: 'row', gap: 8, alignItems: 'baseline', marginTop: 28, paddingBottom: 4 },
  muted: { color: C.muted, fontSize: 12 },
  tr: { flexDirection: 'row', gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: C.rule, alignItems: 'baseline' },
  num: { fontSize: 13, fontVariant: ['tabular-nums'] },
  num12: { minWidth: 66 }, // 1:00 PM と 11:00 AM で名前の位置をそろえる
  cellName: { flex: 1, fontSize: 13 },
  rec: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  recText: { fontSize: 12, letterSpacing: 1.2 },
  recName: { fontSize: 18, marginTop: 8 },
  big: { fontSize: 52, lineHeight: 60, marginTop: 16, letterSpacing: 1, fontVariant: ['tabular-nums'] },
  kv: { borderTopWidth: 1, borderTopColor: C.fg, marginTop: 20 },
  kvRow: { flexDirection: 'row', gap: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: C.rule, alignItems: 'baseline' },
  kvKey: { width: 84, fontSize: 11, letterSpacing: 0.6 },
  small: { fontSize: 11, color: C.muted },
  memo: { borderWidth: 1, borderColor: C.fg, minHeight: 96, padding: 10, fontFamily: F.text, fontSize: 15, color: C.fg, textAlignVertical: 'top' },
  memoLand: { minHeight: 56, marginBottom: 8 },
  // 2列のとき
  fieldWide: { fontSize: 24, paddingVertical: 10 },
  startWide: { minHeight: 80 },
  secRowWide: { marginTop: 0, borderBottomWidth: 1, borderBottomColor: C.fg, justifyContent: 'space-between' },
  trNow: { backgroundColor: '#fffbe6' },
  nowDot: { position: 'absolute', left: -14, top: 16, width: 6, height: 6, borderRadius: 3, backgroundColor: C.red },
  place: { fontSize: 11, lineHeight: 15, color: C.faint },
  recNameWide: { fontSize: 22, marginTop: 12 },
  bigWide: { fontSize: 96, lineHeight: 108, marginTop: 12 },
  bigLand: { fontSize: 48, lineHeight: 56, marginTop: 4 },
});
