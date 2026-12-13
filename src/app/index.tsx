import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { getSyncStatus, start, stop, subscribeSync, undoStop } from '../lib/engine';
import { clock, dayKey, dur, hm, total, uses24h } from '../lib/format';
import { S } from '../lib/strings';
import { updateRunning, useAppState } from '../lib/store';
import { SHORT_MS, type Entry } from '../lib/types';
import { Page } from '../ui/Page';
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
  const today = live.filter((e) => dayKey(e.start) === dayKey(Date.now())).sort((a, b) => a.start - b.start);
  const todayTotal = today.reduce((t, e) => t + e.end - e.start, 0);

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
    <Page>
      <Bar />
      <Label>{t.task}</Label>
      <TextInput
        value={name}
        onChangeText={setName}
        placeholder={t.taskPlaceholder}
        placeholderTextColor={C.ph}
        style={st.field}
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
      <Btn onPress={onStart} style={{ marginTop: 28 }}>
        START
      </Btn>
      {doneText && (
        <View style={{ marginTop: 12 }}>
          <Toast action={t.undo} onAction={() => (undoStop(done!.entry.id), setDone(null))}>
            {doneText}
          </Toast>
        </View>
      )}

      <View style={st.secRow}>
        <Label>TODAY</Label>
        {today.length > 0 && <M style={st.muted}>{total(todayTotal)}</M>}
      </View>
      {today.length === 0 ? (
        <T style={[st.muted, { marginTop: 8 }]}>{t.none}</T>
      ) : (
        today.map((e) => (
          <View key={e.id} style={st.tr}>
            <M style={[st.num, !uses24h() && st.num12]}>{hm(e.start)}</M>
            <T style={st.cellName} numberOfLines={1}>
              {e.name || t.untitled}
            </T>
            <M style={st.num}>{dur(e.end - e.start)}</M>
          </View>
        ))
      )}
    </Page>
  );
}

function Recording({ onStopped }: { onStopped: (r: { entry: Entry; online: boolean }) => void }) {
  const r = useAppState((s) => s.running)!;
  const calendarName = useAppState((s) => s.settings.calendarName);
  const t = S();
  const now = useNow();
  const [renaming, setRenaming] = useState(false);
  const [memo, setMemo] = useState(r.memo);
  const memoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const onMemo = (v: string) => {
    setMemo(v);
    if (memoTimer.current) clearTimeout(memoTimer.current);
    memoTimer.current = setTimeout(() => updateRunning({ memo: v }), 300);
  };
  const onStop = () => {
    if (memoTimer.current) clearTimeout(memoTimer.current);
    updateRunning({ memo });
    const r = stop();
    if (r) onStopped(r);
  };

  const place =
    r.placeStatus === 'loading' ? t.placeLoading : r.placeStatus === 'failed' ? t.placeFailed : r.placeStatus === 'off' ? t.placeOff : r.place ?? '—';

  return (
    <Page
      footer={
        <>
          <Btn onPress={onStop}>{t.stopAndExport}</Btn>
          <Btn ghost onPress={() => setRenaming((v) => !v)} style={{ marginTop: 8 }}>
            {renaming ? t.renameDone : t.rename}
          </Btn>
        </>
      }
    >
      <Bar />
      <View style={st.rec}>
        <RecDot />
        <MB style={st.recText}>REC</MB>
      </View>
      {renaming ? (
        <TextInput
          value={r.name}
          onChangeText={(v) => updateRunning({ name: v })}
          autoFocus
          onSubmitEditing={() => setRenaming(false)}
          style={[st.field, { marginTop: 4 }]}
          accessibilityLabel={t.task}
        />
      ) : (
        <B style={st.recName}>{r.name || t.untitled}</B>
      )}
      <MB style={st.big} accessibilityLabel={t.elapsed}>
        {clock(now - r.start)}
      </MB>
      <View style={st.kv}>
        <KV k="START">
          <M>{hm(r.start)}</M>
        </KV>
        <KV k="PLACE">
          <T style={{ color: C.muted }}>{place}</T>
        </KV>
        <KV k="CALENDAR">
          <T>
            {calendarName ?? t.notSet} <T style={st.small}>{t.settingsDefault}</T>
          </T>
        </KV>
      </View>
      <Label style={{ marginTop: 20, marginBottom: 6 }}>{t.memo}</Label>
      <TextInput
        value={memo}
        onChangeText={onMemo}
        multiline
        placeholder={t.memoPlaceholder}
        placeholderTextColor={C.ph}
        style={st.memo}
        accessibilityLabel={t.memo}
      />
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
});
