import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { permission, requestPermission, type Perm } from '../lib/location';
import { updateSettings, useAppState } from '../lib/store';
import { getLang, S } from '../lib/strings';
import { CalendarSetup } from '../ui/Account';
import { Page } from '../ui/Page';
import { Bar, Btn, Label, T, Toggle } from '../ui/ui';
import { C } from '../ui/theme';

const SITE = 'https://timelog-henna.vercel.app';
const st = { link: { color: C.muted, fontSize: 12, textDecorationLine: 'underline' as const } };

export default function Settings() {
  const s = useAppState((st) => st.settings);
  const t = S();
  const [perm, setPerm] = useState<Perm>('undetermined');
  useEffect(() => {
    permission().then(setPerm);
  }, []);

  const onPlace = async (v: boolean) => {
    if (v && perm !== 'granted') {
      const p = await requestPermission();
      setPerm(p);
      if (p !== 'granted') return;
    }
    updateSettings({ recordPlace: v });
  };

  return (
    <Page>
      <Bar />
      <CalendarSetup />
      <Label style={{ marginTop: 28, marginBottom: 4 }}>OPTION</Label>
      <View style={{ borderTopWidth: 1, borderTopColor: C.fg }}>
        <Toggle label={t.optRecordPlace} value={s.recordPlace && perm === 'granted'} onChange={onPlace} />
        <Toggle label={t.optPrefix} value={s.prefix} onChange={(v) => updateSettings({ prefix: v })} />
        <Toggle label={t.optSkipShort} value={s.skipShort} onChange={(v) => updateSettings({ skipShort: v })} />
      </View>
      {perm === 'denied' && (
        <T style={{ color: C.muted, fontSize: 12, marginTop: 8 }}>
          {t.placeDenied}
        </T>
      )}
      <T style={{ color: C.muted, fontSize: 12, marginTop: 20 }}>
        {t.placeNote}
      </T>
      <Btn ghost onPress={() => updateSettings({ setupDone: false })} style={{ marginTop: 24 }}>
        {t.redoSetup}
      </Btn>
      <View style={{ flexDirection: 'row', gap: 20, marginTop: 28 }}>
        <T accessibilityRole="link" onPress={() => Linking.openURL(`${SITE}/about${getLang() === 'en' ? '#en' : ''}`)} style={st.link}>
          {t.about}
        </T>
        <T accessibilityRole="link" onPress={() => Linking.openURL(`${SITE}/privacy${getLang() === 'en' ? '#en' : ''}`)} style={st.link}>
          {t.privacy}
        </T>
      </View>
    </Page>
  );
}
