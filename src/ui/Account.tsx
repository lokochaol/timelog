import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { listCalendars, type CalendarItem } from '../lib/calendar';
import { googleConfigured } from '../lib/config';
import { syncNow } from '../lib/engine';
import { getToken, prepareSignIn, signIn, signOut } from '../lib/googleAuth';
import { updateSettings, useAppState } from '../lib/store';
import { Btn, Label, Radio, T, Toast } from './ui';
import { C } from './theme';

/** Google へのログインと、書き出し先カレンダーの選択 */
export function CalendarSetup() {
  const settings = useAppState((s) => s.settings);
  const [account, setAccount] = useState<string | null>(null);
  const [calendars, setCalendars] = useState<CalendarItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState(false);

  const refresh = useCallback(async () => {
    const token = await getToken().catch(() => null);
    setSignedIn(!!token);
    if (!token) return setCalendars(null);
    try {
      setCalendars(await listCalendars(token));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    prepareSignIn();
    void refresh();
  }, [refresh]);

  const onSignIn = async () => {
    try {
      const email = await signIn();
      if (email) {
        setAccount(email);
        await refresh();
        void syncNow();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const onSignOut = async () => {
    await signOut();
    setAccount(null);
    setSignedIn(false);
    setCalendars(null);
  };

  const pick = (c: CalendarItem) => {
    updateSettings({ calendarId: c.id, calendarName: c.primary ? 'メイン' : c.summary });
    void syncNow();
  };

  if (!googleConfigured()) {
    return (
      <Toast>
        Google のクライアント ID が未設定です。README の手順で .env に設定すると、ここからログインできます。
      </Toast>
    );
  }

  return (
    <View>
      <Label style={{ marginBottom: 4 }}>DEFAULT CALENDAR</Label>
      <View style={{ borderTopWidth: 1, borderTopColor: C.fg }}>
        {signedIn && calendars === null && <T style={{ color: C.muted, paddingVertical: 10 }}>読み込み中…</T>}
        {calendars?.map((c) => (
          <Radio
            key={c.id}
            label={c.primary ? `メイン（${c.summary}）` : c.summary}
            note={c.timeZone}
            on={settings.calendarId === c.id}
            onPress={() => pick(c)}
          />
        ))}
        {!signedIn && settings.calendarName && (
          <T style={{ paddingVertical: 10 }}>
            {settings.calendarName} <T style={{ color: C.muted, fontSize: 12 }}>（ログインし直すと変更できます）</T>
          </T>
        )}
      </View>
      {error && <T style={{ color: C.red, fontSize: 12, marginTop: 6 }}>{error}</T>}
      <View style={{ marginTop: 16 }}>
        {signedIn ? (
          <Toast action="ログアウト" onAction={onSignOut}>
            {`Google カレンダー 接続中${account ? `（${account}）` : ''}`}
          </Toast>
        ) : (
          <Btn onPress={onSignIn}>Google でログイン</Btn>
        )}
      </View>
    </View>
  );
}
