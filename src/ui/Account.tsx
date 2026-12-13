import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { listCalendars, type CalendarItem } from '../lib/calendar';
import { googleConfigured } from '../lib/config';
import { syncNow } from '../lib/engine';
import { getToken, prepareSignIn, signIn, signOut } from '../lib/googleAuth';
import { updateSettings, useAppState } from '../lib/store';
import { S } from '../lib/strings';
import { Btn, Label, Radio, T, Toast } from './ui';
import { C } from './theme';

/** Google へのログインと、書き出し先カレンダーの選択 */
export function CalendarSetup() {
  const t = S();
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
    updateSettings({ calendarId: c.id, calendarName: c.primary ? t.primary : c.summary });
    void syncNow();
  };

  if (!googleConfigured()) {
    return (
      <Toast>
        {t.noClientId}
      </Toast>
    );
  }

  return (
    <View>
      <Label style={{ marginBottom: 4 }}>DEFAULT CALENDAR</Label>
      <View style={{ borderTopWidth: 1, borderTopColor: C.fg }}>
        {signedIn && calendars === null && <T style={{ color: C.muted, paddingVertical: 10 }}>{t.loading}</T>}
        {calendars?.map((c) => (
          <Radio
            key={c.id}
            label={c.primary ? t.primaryOf(c.summary) : c.summary}
            note={c.timeZone}
            on={settings.calendarId === c.id}
            onPress={() => pick(c)}
          />
        ))}
        {!signedIn && settings.calendarName && (
          <T style={{ paddingVertical: 10 }}>
            {settings.calendarName} <T style={{ color: C.muted, fontSize: 12 }}>{t.reloginToChange}</T>
          </T>
        )}
      </View>
      {error && <T style={{ color: C.red, fontSize: 12, marginTop: 6 }}>{error}</T>}
      <View style={{ marginTop: 16 }}>
        {signedIn ? (
          <Toast action={t.signOut} onAction={onSignOut}>
            {t.connected(account)}
          </Toast>
        ) : (
          <Btn onPress={onSignIn}>{t.signIn}</Btn>
        )}
      </View>
    </View>
  );
}
