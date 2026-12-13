import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { requestPermission } from '../lib/location';
import { updateSettings, useAppState } from '../lib/store';
import { S } from '../lib/strings';
import { CalendarSetup } from '../ui/Account';
import { Page } from '../ui/Page';
import { B, Bar, Btn, Label, M, T } from '../ui/ui';
import { C } from '../ui/theme';

export default function Setup() {
  const t = S();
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
              {t.next}
            </Btn>
            <Btn ghost onPress={() => setStep(2)} style={{ marginTop: 8 }}>
              {t.later}
            </Btn>
          </>
        ) : (
          <>
            <Btn onPress={allowPlace}>{t.allowPlace}</Btn>
            <Btn ghost onPress={() => finish(false)} style={{ marginTop: 8 }}>
              {t.noPlace}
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
            {t.setupCalendarLead}
          </T>
          <CalendarSetup />
        </>
      ) : (
        <>
          <Label style={{ marginBottom: 4 }}>LOCATION</Label>
          <T style={st.lead}>
            {t.setupPlaceLead}
          </T>
          <View style={st.kv}>
            <Row k={t.whenKey} v={t.whenVal} />
            <Row k={t.detailKey} v={t.detailVal} />
            <Row k={t.whereKey} v={t.whereVal} />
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
