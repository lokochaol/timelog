import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { getSyncStatus, start, stop, subscribeSync, undoStop } from '../lib/engine';
import { clock, dayKey, dur, hm, total } from '../lib/format';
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
    const what = `${doneEntry.name || '（名前なし）'} ${total(doneEntry.end - doneEntry.start)}`;
    if (settings.skipShort && doneEntry.end - doneEntry.start < SHORT_MS) return `${what} を記録しました（5分未満なので書き出しません）`;
    if (doneEntry.sync === 'synced') return `✓ ${what} を「${settings.calendarName ?? 'カレンダー'}」に書き出しました`;
    if (!settings.calendarId || sync.needsLogin) return `${what} を記録しました。Google にログインすると書き出します`;
    if (!sync.online || !done.online) return `${what} を記録しました。接続したら書き出します`;
    return `${what} を書き出しています…`;
  })();

  return (
    <Page>
      <Bar />
      <Label>やること</Label>
      <TextInput
        value={name}
        onChangeText={setName}
        placeholder="何をする？"
        placeholderTextColor={C.ph}
        style={st.field}
        returnKeyType="go"
        onSubmitEditing={onStart}
        accessibilityLabel="やること"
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
          <Toast action="取消" onAction={() => (undoStop(done!.entry.id), setDone(null))}>
            {doneText}
          </Toast>
        </View>
      )}

      <View style={st.secRow}>
        <Label>TODAY</Label>
        {today.length > 0 && <M style={st.muted}>{total(todayTotal)}</M>}
      </View>
      {today.length === 0 ? (
        <T style={[st.muted, { marginTop: 8 }]}>まだありません</T>
      ) : (
        today.map((e) => (
          <View key={e.id} style={st.tr}>
            <M style={st.num}>{hm(e.start)}</M>
            <T style={st.cellName} numberOfLines={1}>
              {e.name || '（名前なし）'}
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
    r.placeStatus === 'loading' ? '取得中…' : r.placeStatus === 'failed' ? '取れませんでした' : r.placeStatus === 'off' ? '記録しない' : r.place ?? '—';

  return (
    <Page
      footer={
        <>
          <Btn onPress={onStop}>STOP してカレンダーに書き出す</Btn>
          <Btn ghost onPress={() => setRenaming((v) => !v)} style={{ marginTop: 8 }}>
            {renaming ? '名前を決定' : '名前を変える'}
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
          accessibilityLabel="やること"
        />
      ) : (
        <B style={st.recName}>{r.name || '（名前なし）'}</B>
      )}
      <MB style={st.big} accessibilityLabel="経過時間">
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
            {calendarName ?? '未設定'} <T style={st.small}>（設定のデフォルト）</T>
          </T>
        </KV>
      </View>
      <Label style={{ marginTop: 20, marginBottom: 6 }}>メモ</Label>
      <TextInput
        value={memo}
        onChangeText={onMemo}
        multiline
        placeholder="予定の説明欄に入ります"
        placeholderTextColor={C.ph}
        style={st.memo}
        accessibilityLabel="メモ"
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
