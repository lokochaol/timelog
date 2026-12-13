import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { requestPermission } from '../lib/location';
import { updateSettings, useAppState } from '../lib/store';
import { CalendarSetup } from '../ui/Account';
import { Page } from '../ui/Page';
import { B, Bar, Btn, Label, M, T } from '../ui/ui';
import { C } from '../ui/theme';

export default function Setup() {
  const [step, setStep] = useState<1 | 2>(1);
  const calendarId = useAppState((s) => s.settings.calendarId);
  const router = useRouter();

  const finish = (recordPlace: boolean) => {
    updateSettings({ setupDone: true, recordPlace });
    router.replace('/');
  };
  const allowPlace = async () => finish((await requestPermission()) === 'granted');

  return (
    <Page
      footer={
        step === 1 ? (
          <>
            <Btn onPress={() => setStep(2)} disabled={!calendarId}>
              次へ
            </Btn>
            <Btn ghost onPress={() => setStep(2)} style={{ marginTop: 8 }}>
              あとで設定する
            </Btn>
          </>
        ) : (
          <>
            <Btn onPress={allowPlace}>位置情報を許可する</Btn>
            <Btn ghost onPress={() => finish(false)} style={{ marginTop: 8 }}>
              使わない（あとで設定から変更可）
            </Btn>
          </>
        )
      }
    >
      <Bar right={<M style={st.step}>SETUP {step}/2</M>} />
      {step === 1 ? (
        <>
          <Label style={{ marginBottom: 4 }}>CALENDAR</Label>
          <T style={st.lead}>
            STOP した記録を書き出すカレンダーを1つ選びます。あとから設定で変えられます。
          </T>
          <CalendarSetup />
        </>
      ) : (
        <>
          <Label style={{ marginBottom: 4 }}>LOCATION</Label>
          <T style={st.lead}>
            START を押した時に1回だけ現在地を取り、町名・丁目まで記録します。番地や座標は残しません。常時の追跡はしないので電池はほぼ減りません。
          </T>
          <View style={st.kv}>
            <Row k="取る時" v="START の1回だけ" />
            <Row k="残す細かさ" v="渋谷区神南一丁目" />
            <Row k="入る場所" v="予定の「場所」欄" />
          </View>
        </>
      )}
    </Page>
  );
}

const Row = ({ k, v }: { k: string; v: string }) => (
  <View style={st.row}>
    <B style={st.k}>{k}</B>
    <T style={{ flex: 1 }}>{v}</T>
  </View>
);

const st = StyleSheet.create({
  step: { fontSize: 11, color: C.muted },
  lead: { borderTopWidth: 1, borderTopColor: C.fg, paddingTop: 10, marginBottom: 16, fontSize: 14, lineHeight: 23 },
  kv: { borderTopWidth: 1, borderTopColor: C.fg },
  row: { flexDirection: 'row', gap: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: C.rule },
  k: { width: 88, fontSize: 11, paddingTop: 2 },
});
