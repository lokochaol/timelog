// 画面の文言。日本語と英語を持ち、端末の言語で切り替える（src/lib/i18n.ts）。
// ここは端末の機能を読まない（テストからも使えるように）。

export type Lang = 'ja' | 'en';

const ja = {
  untitled: '（名前なし）',
  // TIMER
  task: 'やること',
  taskPlaceholder: '何をする？',
  none: 'まだありません',
  undo: '取消',
  recorded: (what: string) => `${what} を記録しました`,
  recordedShort: (what: string) => `${what} を記録しました（5分未満なので書き出しません）`,
  exportedTo: (what: string, cal: string) => `✓ ${what} を「${cal}」に書き出しました`,
  calendar: 'カレンダー',
  recordedNeedsLogin: (what: string) => `${what} を記録しました。Google にログインすると書き出します`,
  recordedOffline: (what: string) => `${what} を記録しました。接続したら書き出します`,
  exporting: (what: string) => `${what} を書き出しています…`,
  placeLoading: '取得中…',
  placeFailed: '取れませんでした',
  placeOff: '記録しない',
  placeOnStart: 'START 時に記録する',
  recording: '記録中',
  stopAndExport: 'STOP してカレンダーに書き出す',
  renameDone: '名前を決定',
  rename: '名前を変える',
  elapsed: '経過時間',
  notSet: '未設定',
  settingsDefault: '（設定のデフォルト）',
  memo: 'メモ',
  memoPlaceholder: '予定の説明欄に入ります',
  // LOG
  sendNow: '今すぐ送る',
  waitingNeedsLogin: (n: number) => `${n}件が送信待ち。設定から Google にログインすると書き出します`,
  waitingOffline: (n: number) => `オフライン　${n}件は接続したら自動で書き出します`,
  failedRetry: (n: number) => `${n}件を書き出せませんでした。自動でやり直します`,
  exportingN: (n: number) => `${n}件を書き出しています…`,
  noRecords: 'まだ記録がありません',
  pending: '送信待ち',
  underFive: '5分未満',
  close: '閉じる',
  editRecord: '記録を編集',
  time: '時間',
  from: '開始',
  to: '終了',
  place: '場所',
  timeFormat: (ex: string) => `時刻は ${ex} の形で入れてください`,
  saveAndExport: '保存して書き出し直す',
  deleteConfirm: 'カレンダーからも消す（もう一度押す）',
  delete: '削除',
  // SETTINGS
  optRecordPlace: 'START 時の場所を記録する',
  optPrefix: '予定名の頭に [LOG] を付ける',
  optSkipShort: '5分未満は書き出さない',
  placeDenied: '位置情報が許可されていません。端末（ブラウザ）の設定で TIME LOG の位置情報を許可してください。',
  placeNote: '場所は START を押した時に1回だけ取り、町名・丁目までを残します。番地や座標は残しません。',
  syncNote: '同じ Google アカウントでログインした端末・ブラウザどうしで、書き出し先のカレンダーの記録（直近30日）と記録中のタイマーがそろいます。',
  redoSetup: '初回設定をやり直す',
  about: 'このアプリについて',
  privacy: 'プライバシーポリシー',
  // SETUP
  next: '次へ',
  later: 'あとで設定する',
  allowPlace: '位置情報を許可する',
  noPlace: '使わない（あとで設定から変更可）',
  setupCalendarLead: 'ログインすると、Google カレンダーに「TIME LOG.」カレンダーを作って、STOP した記録をそこに書き出します。ほかのカレンダーにも変えられます。',
  setupPlaceLead:
    'START を押した時に1回だけ現在地を取り、町名・丁目まで記録します。番地や座標は残しません。常時の追跡はしないので電池はほぼ減りません。',
  whenKey: '取る時',
  whenVal: 'START の1回だけ',
  detailKey: '残す細かさ',
  detailVal: '渋谷区神南一丁目',
  whereKey: '入る場所',
  whereVal: '予定の「場所」欄',
  // ACCOUNT
  primary: 'メイン',
  appCalendarNew: '新しく作る',
  appCalendarCreating: '作成中…',
  errNeedRelogin: '「TIME LOG.」カレンダーを作るには、いったんログアウトしてログインし直してください。',
  primaryOf: (name: string) => `メイン（${name}）`,
  noClientId: 'Google のクライアント ID が未設定です。README の手順で .env に設定すると、ここからログインできます。',
  loading: '読み込み中…',
  reloginToChange: '（ログインし直すと変更できます）',
  signOut: 'ログアウト',
  connected: (account: string | null) => `Google カレンダー 接続中${account ? `（${account}）` : ''}`,
  signIn: 'Google でログイン',
  // ERRORS
  errNoClientId: 'Google のクライアント ID が未設定です',
  errPreparing: '準備中です。もう一度押してください',
  errNoSecret: 'サーバーにクライアント シークレットが設定されていません',
  errSignIn: (code: string) => `ログインに失敗しました（${code}）`,
};

export type Strings = typeof ja;

const en: Strings = {
  untitled: '(untitled)',
  task: 'TASK',
  taskPlaceholder: 'What are you doing?',
  none: 'Nothing yet',
  undo: 'Undo',
  recorded: (what) => `Recorded ${what}`,
  recordedShort: (what) => `Recorded ${what} (under 5 min, not exported)`,
  exportedTo: (what, cal) => `✓ Exported ${what} to “${cal}”`,
  calendar: 'calendar',
  recordedNeedsLogin: (what) => `Recorded ${what}. Sign in to Google to export it`,
  recordedOffline: (what) => `Recorded ${what}. It will be exported when you're online`,
  exporting: (what) => `Exporting ${what}…`,
  placeLoading: 'Locating…',
  placeFailed: 'Unavailable',
  placeOff: 'Off',
  placeOnStart: 'Recorded at START',
  recording: 'Recording',
  stopAndExport: 'STOP and export to calendar',
  renameDone: 'Done',
  rename: 'Rename',
  elapsed: 'Elapsed time',
  notSet: 'Not set',
  settingsDefault: '(default)',
  memo: 'MEMO',
  memoPlaceholder: 'Saved to the event description',
  sendNow: 'Send now',
  waitingNeedsLogin: (n) => `${n} waiting. Sign in to Google in Settings to export`,
  waitingOffline: (n) => `Offline. ${n} will be exported when you're back online`,
  failedRetry: (n) => `Couldn't export ${n}. Retrying automatically`,
  exportingN: (n) => `Exporting ${n}…`,
  noRecords: 'No records yet',
  pending: 'PENDING',
  underFive: 'Under 5 min',
  close: 'Close',
  editRecord: 'EDIT RECORD',
  time: 'Time',
  from: 'Start',
  to: 'End',
  place: 'Place',
  timeFormat: (ex: string) => `Enter times like ${ex}`,
  saveAndExport: 'Save and export again',
  deleteConfirm: 'Also delete from calendar (tap again)',
  delete: 'Delete',
  optRecordPlace: 'Record place at START',
  optPrefix: 'Prefix event titles with [LOG]',
  optSkipShort: "Don't export records under 5 min",
  placeDenied: 'Location access is off. Allow location for TIME LOG in your device (browser) settings.',
  placeNote: 'Location is read once when you tap START and kept only down to the neighborhood. No street address or coordinates are kept.',
  syncNote: 'Devices and browsers signed in to the same Google account share the records in your calendar (last 30 days) and the running timer.',
  redoSetup: 'Run setup again',
  about: 'About',
  privacy: 'Privacy Policy',
  next: 'Next',
  later: 'Set up later',
  allowPlace: 'Allow location',
  noPlace: "Don't use (change later in Settings)",
  setupCalendarLead: 'When you sign in, a “TIME LOG.” calendar is created in your Google Calendar and stopped records go there. You can pick another calendar instead.',
  setupPlaceLead:
    'When you tap START, your location is read once and recorded down to the neighborhood. No street address or coordinates are kept. Nothing is tracked in the background, so battery use is minimal.',
  whenKey: 'When',
  whenVal: 'Once, at START',
  detailKey: 'Detail',
  detailVal: 'Neighborhood, city',
  whereKey: 'Saved to',
  whereVal: 'The event’s “Location” field',
  primary: 'Primary',
  appCalendarNew: 'Create',
  appCalendarCreating: 'Creating…',
  errNeedRelogin: 'To create the “TIME LOG.” calendar, sign out and sign in again.',
  primaryOf: (name) => `Primary (${name})`,
  noClientId: 'Google client ID is not set. Set it in .env as described in the README to sign in here.',
  loading: 'Loading…',
  reloginToChange: '(sign in again to change)',
  signOut: 'Sign out',
  connected: (account) => `Connected to Google Calendar${account ? ` (${account})` : ''}`,
  signIn: 'Sign in with Google',
  errNoClientId: 'Google client ID is not set',
  errPreparing: 'Getting ready. Please tap again',
  errNoSecret: 'The server has no client secret configured',
  errSignIn: (code) => `Sign-in failed (${code})`,
};

const table: Record<Lang, Strings> = { ja, en };

let current: Lang = 'ja';

/** 言語コード（ja, en-US など）から使う言語を決める。日本語以外は英語 */
export function pickLang(code: string | null | undefined): Lang {
  return code?.toLowerCase().startsWith('ja') ? 'ja' : 'en';
}

export function setLang(lang: Lang): void {
  current = lang;
}

export function getLang(): Lang {
  return current;
}

/** 今の言語の文言 */
export function S(): Strings {
  return table[current];
}

export function stringsFor(lang: Lang): Strings {
  return table[lang];
}
