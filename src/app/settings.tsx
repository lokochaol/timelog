import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { permission, requestPermission, type Perm } from '../lib/location';
import { updateSettings, useAppState } from '../lib/store';
import { CalendarSetup } from '../ui/Account';
import { Page } from '../ui/Page';
import { Bar, Btn, Label, T, Toggle } from '../ui/ui';
import { C } from '../ui/theme';

const PRIVACY_URL = 'https://timelog-henna.vercel.app/privacy';

export default function Settings() {
  const s = useAppState((st) => st.settings);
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
        <Toggle label="START 時の場所を記録する" value={s.recordPlace && perm === 'granted'} onChange={onPlace} />
        <Toggle label="予定名の頭に [LOG] を付ける" value={s.prefix} onChange={(v) => updateSettings({ prefix: v })} />
        <Toggle label="5分未満は書き出さない" value={s.skipShort} onChange={(v) => updateSettings({ skipShort: v })} />
      </View>
      {perm === 'denied' && (
        <T style={{ color: C.muted, fontSize: 12, marginTop: 8 }}>
          位置情報が許可されていません。端末（ブラウザ）の設定で TIME LOG の位置情報を許可してください。
        </T>
      )}
      <T style={{ color: C.muted, fontSize: 12, marginTop: 20 }}>
        場所は START を押した時に1回だけ取り、町名・丁目までを残します。番地や座標は残しません。
      </T>
      <Btn ghost onPress={() => updateSettings({ setupDone: false })} style={{ marginTop: 24 }}>
        初回設定をやり直す
      </Btn>
      <T
        accessibilityRole="link"
        onPress={() => Linking.openURL(PRIVACY_URL)}
        style={{ color: C.muted, fontSize: 12, marginTop: 28, textDecorationLine: 'underline' }}
      >
        プライバシーポリシー
      </T>
    </Page>
  );
}
