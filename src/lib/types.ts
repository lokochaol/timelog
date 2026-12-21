export type SyncState = 'pending' | 'synced' | 'skipped';

/** 一回分の記録 */
export type Entry = {
  id: string;
  name: string;
  memo: string;
  /** 町名・丁目まで（例: 渋谷区神南一丁目）。取れなかったら null */
  place: string | null;
  /** 場所をまだ住所にできていない時だけ持つ粗い座標。住所にできたら消す */
  pendingCoords?: Coords | null;
  start: number;
  end: number;
  /** 書き出し先。null なら設定のデフォルトを使う */
  calendarId: string | null;
  sync: SyncState;
  /** 削除済み。カレンダーから消せたら記録ごと消す */
  deleted?: boolean;
  /** カレンダーに予定が一度でも入ったか */
  exported?: boolean;
  /** 編集のたびに増える。送信中に編集されたら送り直すため */
  rev: number;
  lastError?: string | null;
  /** 最後に変えた時刻。端末どうしで食い違ったら新しい方を正にする */
  editedAt?: number;
};

/** 記録中の状態 */
export type Running = {
  id: string;
  name: string;
  memo: string;
  start: number;
  place: string | null;
  pendingCoords?: Coords | null;
  placeStatus: 'off' | 'loading' | 'done' | 'failed';
  /** カレンダーに記録中の予定がある（ほかの端末から見える） */
  pushed?: boolean;
  /** 記録中の予定に送っていない変更がある */
  dirty?: boolean;
  /** 記録中の予定を送ったカレンダー */
  calendarId?: string | null;
  /** 名前・メモを最後に変えた時刻 */
  editedAt?: number;
};

export type Coords = { lat: number; lon: number };

export type Settings = {
  setupDone: boolean;
  calendarId: string | null;
  calendarName: string | null;
  recordPlace: boolean;
  prefix: boolean;
  skipShort: boolean;
  /** 同期用の印を付けて送り直したか（同期を入れる前の記録のため、一度だけ） */
  tagged?: boolean;
};

export type State = {
  settings: Settings;
  running: Running | null;
  entries: Entry[];
};

export const defaultSettings: Settings = {
  setupDone: false,
  calendarId: null,
  calendarName: null,
  recordPlace: true,
  prefix: true,
  skipShort: true,
};

export const SHORT_MS = 5 * 60 * 1000;
