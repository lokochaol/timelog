import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { APP_CALENDAR, ScopeError, createAppCalendarOnce, findAppCalendar, listCalendars, type CalendarItem } from '../lib/calendar';
import { googleConfigured } from '../lib/config';
import { pullNow, syncNow } from '../lib/engine';
import { getToken, prepareSignIn, signIn, signOut } from '../lib/googleAuth';
import { getState, retarget, updateSettings, useAppState } from '../lib/store';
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

  const [creating, setCreating] = useState(false);

  const pick = useCallback((c: CalendarItem) => {
    updateSettings({ calendarId: c.id, calendarName: c.primary ? S().primary : c.summary });
    void pullNow();
  }, []);

  /** 「TIME LOG.」カレンダーを作って書き出し先にする。replace は消された前の「TIME LOG.」 */
  const create = useCallback(
    async (token: string, replace?: string) => {
      setCreating(true);
      try {
        const cal = await createAppCalendarOnce(token);
        if (replace) retarget(replace, cal.id);
        pick(cal);
        // 作った直後は一覧に出てこないことがあるので、足しておく
        const list = await listCalendars(token).catch(() => [] as CalendarItem[]);
        setCalendars(list.some((c) => c.id === cal.id) ? list : [cal, ...list]);
        setError(null);
      } catch (e) {
        setError(e instanceof ScopeError ? S().errNeedRelogin : e instanceof Error ? e.message : String(e));
      } finally {
        setCreating(false);
      }
    },
    [pick],
  );

  /** afterSignIn: ログインした直後。「TIME LOG.」カレンダーが無ければ作って、書き出し先にする */
  const refresh = useCallback(async (afterSignIn = false) => {
    const token = await getToken().catch(() => null);
    setSignedIn(!!token);
    if (!token) return setCalendars(null);
    let list: CalendarItem[];
    try {
      list = await listCalendars(token);
      setCalendars(list);
      setError(null);
    } catch (e) {
      return setError(e instanceof Error ? e.message : String(e));
    }
    const { calendarId, calendarName } = getState().settings;
    const app = findAppCalendar(list);
    if (afterSignIn && !app) {
      // ログインした時に「TIME LOG.」カレンダーが無ければ作る（前に別のカレンダーを選んでいても）
      const gone = calendarName === APP_CALENDAR && !!calendarId && !list.some((c) => c.id === calendarId);
      await create(token, gone ? calendarId! : undefined);
    } else if (!calendarId) {
      // 初めて: 「TIME LOG.」カレンダーをデフォルトにする（無ければ作る）
      if (app) pick(app);
      else await create(token);
    } else if (calendarName === APP_CALENDAR && !list.some((c) => c.id === calendarId)) {
      // 書き出し先の「TIME LOG.」カレンダーが消されていた
      if (app) {
        retarget(calendarId, app.id);
        pick(app);
      } else await create(token, calendarId);
    }
  }, [create, pick]);

  useEffect(() => {
    prepareSignIn();
    void refresh();
  }, [refresh]);

  const onSignIn = async () => {
    try {
      const email = await signIn();
      if (email) {
        setAccount(email);
        await refresh(true);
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
        {calendars && !findAppCalendar(calendars) && (
          <Radio
            label={APP_CALENDAR}
            note={creating ? t.appCalendarCreating : t.appCalendarNew}
            on={false}
            onPress={async () => {
              if (creating) return;
              const token = await getToken().catch(() => null);
              if (token) await create(token);
            }}
          />
        )}
        {calendars && sortCalendars(calendars).map((c) => (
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

/** 「TIME LOG.」カレンダーをいちばん上に */
function sortCalendars(list: CalendarItem[]): CalendarItem[] {
  const app = findAppCalendar(list);
  return app ? [app, ...list.filter((c) => c !== app)] : list;
}
