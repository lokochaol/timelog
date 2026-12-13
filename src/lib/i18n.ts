// 端末（ブラウザ）の言語を読んで、画面の言語を決める。
// アプリの起動時に1回だけ読む（_layout.tsx の最初で import する）。
import { getLocales } from 'expo-localization';
import { pickLang, setLang } from './strings';

let code: string | null = null;
try {
  code = getLocales()[0]?.languageCode ?? null;
} catch {
  code = null;
}
setLang(pickLang(code));

export { getLang, S } from './strings';
