import { Platform } from 'react-native';

// Google Cloud で作った OAuth クライアント ID。.env に書く（README 参照）
export const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? '';
export const GOOGLE_IOS_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? '';

export const SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
  // 「TIME LOG.」カレンダーを作るため（このアプリが作ったカレンダーだけを扱える）
  'https://www.googleapis.com/auth/calendar.app.created',
];

// iOS アプリは iOS クライアント ID も要る（無いと SDK が落ちる）
export const googleConfigured = (): boolean =>
  !!GOOGLE_WEB_CLIENT_ID && (Platform.OS !== 'ios' || !!GOOGLE_IOS_CLIENT_ID);
