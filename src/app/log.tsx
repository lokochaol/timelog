import { useMemo, useState, useSyncExternalStore } from 'react';
import { Modal, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { getSyncStatus, subscribeSync, syncNow } from '../lib/engine';
import { dayKey, dayLabel, dur, hm, total, uses24h, withTime } from '../lib/format';
import { deleteEntry, editEntry, useAppState } from '../lib/store';
import { needsSync } from '../lib/sync';
import { S } from '../lib/strings';
import type { Entry } from '../lib/types';
import { Page, useLayout } from '../ui/Page';
import { B, Bar, Btn, Dot, Label, M, MB, T, Tag, Toast, type PS } from '../ui/ui';
import { C, F } from '../ui/theme';

export default function Log() {
  const entries = useAppState((s) => s.entries);
  const skipShort = useAppState((s) => s.settings.skipShort);
  const sync = useSyncExternalStore(subscribeSync, getSyncStatus, getSyncStatus);
  const [editing, setEditing] = useState<Entry | null>(null);
  const t = S();
  const wide = useLayout() === 'wide';

  const days = useMemo(() => {
    const map = new Map<string, Entry[]>();
    for (const e of [...entries].filter((x) => !x.deleted).sort((a, b) => b.start - a.start)) {
      const k = dayKey(e.start);
      map.set(k, [...(map.get(k) ?? []), e]);
    }
    return [...map.values()];
  }, [entries]);

  const waiting = entries.filter((e) => !e.deleted && e.sync === 'pending').length;
  const failed = entries.filter((e) => !e.deleted && e.sync === 'pending' && e.lastError).length;

  const footer =
    waiting > 0 ? (
      <Toast action={sync.needsLogin ? undefined : t.sendNow} onAction={() => void syncNow()}>
        <View style={st.toastRow}>
          <Dot />
          <T style={st.toastText}>
            {sync.needsLogin
              ? t.waitingNeedsLogin(waiting)
              : !sync.online
                ? t.waitingOffline(waiting)
                : failed
                  ? t.failedRetry(failed)
                  : t.exportingN(waiting)}
          </T>
        </View>
      </Toast>
    ) : null;

  return (
    <Page header={<Bar />} footer={footer} full>
      {days.length === 0 && <T style={st.muted}>{t.noRecords}</T>}
      {wide && days.length > 0 && (
        <View style={st.thead}>
          <MB style={[st.th, st.colTime, !uses24h() && st.num12]}>TIME</MB>
          <MB style={[st.th, st.colName]}>TASK</MB>
          <MB style={[st.th, st.colPlace]}>PLACE</MB>
          <MB style={[st.th, st.colDur]}>DURATION</MB>
        </View>
      )}
      {days.map((list) => (
        <View key={dayKey(list[0].start)} style={{ marginBottom: 20 }}>
          <View style={st.dayRow}>
            <MB style={st.day}>{dayLabel(list[0].start)}</MB>
            <M style={st.mutedSmall}>{total(list.reduce((t, e) => t + e.end - e.start, 0))}</M>
          </View>
          {list.map((e) => (
            <Pressable key={e.id} onPress={() => setEditing(e)} style={({ hovered }: PS) => [st.tr, (hovered || editing?.id === e.id) && { backgroundColor: '#fffbe6' }]}>
              <M style={[st.num, wide && st.colTime, !uses24h() && st.num12]}>{hm(e.start)}</M>
              <View style={wide ? st.colName : { flex: 1 }}>
                <View style={st.nameRow}>
                  <T style={st.name}>{e.name || t.untitled}</T>
                  {needsSync(e) && <Tag red>{t.pending}</Tag>}
                  {e.sync === 'skipped' && skipShort && <T style={st.mutedSmall}>{t.underFive}</T>}
                </View>
                {!wide && e.place ? <T style={st.place}>{e.place}</T> : null}
                {wide && e.memo ? (
                  <T style={st.place} numberOfLines={1}>
                    {e.memo}
                  </T>
                ) : null}
              </View>
              {wide && <T style={[st.name, st.colPlace, { color: C.muted }]}>{e.place ?? '—'}</T>}
              <M style={[st.num, wide && st.colDur]}>{dur(e.end - e.start)}</M>
            </Pressable>
          ))}
        </View>
      ))}
      {editing && <EditSheet key={editing.id} entry={editing} panel={wide} onClose={() => setEditing(null)} />}
    </Page>
  );
}

function EditSheet({ entry, onClose, panel }: { entry: Entry; onClose: () => void; panel?: boolean }) {
  const t = S();
  const [name, setName] = useState(entry.name);
  const [memo, setMemo] = useState(entry.memo);
  const [from, setFrom] = useState(hm(entry.start));
  const [to, setTo] = useState(hm(entry.end));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const h24 = uses24h();
  const start = withTime(entry.start, from);
  let end = withTime(entry.start, to);
  if (start !== null && end !== null && end < start) end += 24 * 60 * 60 * 1000; // 日をまたいだ
  const valid = start !== null && end !== null;

  const save = () => {
    if (!valid) return;
    editEntry(entry.id, { name: name.trim(), memo, start: start!, end: end! });
    void syncNow();
    onClose();
  };
  const remove = () => {
    deleteEntry(entry.id);
    void syncNow();
    onClose();
  };

  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={[st.backdrop, panel && st.backdropPanel]} onPress={onClose} accessibilityLabel={t.close} />
      <View style={panel ? st.panel : st.sheet}>
        <View style={[st.sheetInner, panel && st.panelInner]}>
          <View style={st.sheetHead}>
            <Label>{t.editRecord}</Label>
            <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel={t.close}>
              <M style={{ fontSize: 18 }}>×</M>
            </Pressable>
          </View>
          <View style={st.kv}>
            <Row k={t.task}>
              <TextInput value={name} onChangeText={setName} style={st.input} accessibilityLabel={t.task} />
            </Row>
            <Row k={t.time}>
              <View style={st.timeRow}>
                <TextInput value={from} onChangeText={setFrom} style={[st.input, st.time, !h24 && st.time12]} inputMode={h24 ? 'numeric' : 'text'} autoCapitalize="characters" accessibilityLabel={t.from} />
                <M>–</M>
                <TextInput value={to} onChangeText={setTo} style={[st.input, st.time, !h24 && st.time12]} inputMode={h24 ? 'numeric' : 'text'} autoCapitalize="characters" accessibilityLabel={t.to} />
                {valid && <M style={st.mutedSmall}>{total(end! - start!)}</M>}
              </View>
            </Row>
            <Row k={t.place}>
              <T style={{ color: C.muted }}>{entry.place ?? '—'}</T>
            </Row>
            <Row k={t.memo}>
              <TextInput value={memo} onChangeText={setMemo} multiline style={[st.input, { minHeight: 60 }]} accessibilityLabel={t.memo} />
            </Row>
          </View>
          {!valid && <T style={[st.mutedSmall, { color: C.red, marginTop: 6 }]}>{t.timeFormat(hm(new Date(2026, 0, 1, 14, 2).getTime()))}</T>}
          <Btn onPress={save} disabled={!valid} style={{ marginTop: 16 }}>
            {t.saveAndExport}
          </Btn>
          <Btn ghost onPress={confirmDelete ? remove : () => setConfirmDelete(true)} style={{ marginTop: 8 }}>
            <B style={[st.ghostText, confirmDelete && { color: C.red }]}>{confirmDelete ? t.deleteConfirm : t.delete}</B>
          </Btn>
        </View>
      </View>
    </Modal>
  );
}

const Row = ({ k, children }: { k: string; children: React.ReactNode }) => (
  <View style={st.kvRow}>
    <B style={st.kvKey}>{k}</B>
    <View style={{ flex: 1 }}>{children}</View>
  </View>
);

const st = StyleSheet.create({
  muted: { color: C.muted, fontSize: 13 },
  mutedSmall: { color: C.muted, fontSize: 12 },
  dayRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingBottom: 4, borderBottomWidth: 1, borderBottomColor: C.fg },
  day: { fontSize: 12, letterSpacing: 0.8 },
  tr: { flexDirection: 'row', gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: C.rule, alignItems: 'flex-start' },
  num: { fontSize: 13, fontVariant: ['tabular-nums'] },
  num12: { minWidth: 66 }, // 1:00 PM と 11:00 AM で名前の位置をそろえる
  nameRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  name: { fontSize: 13 },
  place: { fontSize: 11, lineHeight: 15, color: C.faint },
  toastRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  toastText: { fontSize: 13, lineHeight: 20, flex: 1 },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(255,255,255,0.75)' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: C.bg, borderTopWidth: 2, borderTopColor: C.fg },
  // 広い画面では右から出るパネル
  backdropPanel: { backgroundColor: 'rgba(255,255,255,0.5)' },
  panel: { position: 'absolute', top: 0, right: 0, bottom: 0, width: 440, maxWidth: '100%', backgroundColor: C.bg, borderLeftWidth: 2, borderLeftColor: C.fg },
  panelInner: { padding: 24, paddingTop: 28 },
  thead: { flexDirection: 'row', gap: 10, paddingBottom: 6, marginBottom: 8, borderBottomWidth: 2, borderBottomColor: C.fg },
  th: { fontSize: 11, letterSpacing: 0.9, lineHeight: 16 },
  colTime: { width: 52 },
  colName: { flex: 3, minWidth: 0 },
  colPlace: { flex: 2, minWidth: 0 },
  colDur: { width: 72, textAlign: 'right' },
  sheetInner: { width: '100%', maxWidth: 560, alignSelf: 'center', padding: 16, paddingBottom: 32 },
  sheetHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  kv: { borderTopWidth: 1, borderTopColor: C.fg },
  kvRow: { flexDirection: 'row', gap: 12, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: C.rule, alignItems: 'center' },
  kvKey: { width: 72, fontSize: 11 },
  input: { fontFamily: F.text, fontSize: 16, color: C.fg, borderBottomWidth: 1, borderBottomColor: C.muted, borderStyle: 'dashed', paddingVertical: 4 },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  time: { width: 64, fontFamily: F.mono },
  time12: { width: 96 },
  ghostText: { fontSize: 13, letterSpacing: 0.8 },
});
