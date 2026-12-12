import { Platform } from 'react-native';

// k.hirooka.me と同じ色
export const C = {
  bg: '#fff',
  fg: '#000',
  rule: '#ddd',
  muted: '#666',
  faint: '#999',
  ph: '#aaa',
  red: '#e3675d',
  yellow: '#f8df72',
};

// Web は CSS と同じく英数字 Space Mono → 日本語 BIZ UDゴシック。
// アプリは1つの文字列に1書体しか使えないので、日本語が混ざる所は BIZ UDゴシック、
// 数字・英字だけの所（時刻・ラベル）は Space Mono にする。
const web = Platform.OS === 'web';
export const F = {
  text: web ? 'SpaceMono_400Regular, BIZUDGothic_400Regular, monospace' : 'BIZUDGothic_400Regular',
  textBold: web ? 'SpaceMono_700Bold, BIZUDGothic_700Bold, monospace' : 'BIZUDGothic_700Bold',
  mono: 'SpaceMono_400Regular',
  monoBold: 'SpaceMono_700Bold',
};
