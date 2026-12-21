// Google カレンダーの予定 ID は base32hex（0-9, a-v）で 5〜1024 文字。
// 記録の ID から毎回同じ予定 ID を作るので、送信が二重になっても予定は1つしかできない。
const ALPHABET = '0123456789abcdefghijklmnopqrstuv';

export function eventIdFor(entryId: string): string {
  const hex = entryId.replace(/[^0-9a-f]/gi, '').toLowerCase();
  let bits = '';
  for (const h of hex) bits += parseInt(h, 16).toString(2).padStart(4, '0');
  let out = 'tl';
  for (let i = 0; i < bits.length; i += 5) out += ALPHABET[parseInt(bits.slice(i, i + 5).padEnd(5, '0'), 2)];
  return out;
}

/** eventIdFor の逆。ほかの端末が作った予定から記録の ID を戻す。本アプリの予定 ID でなければ null */
export function entryIdFor(eventId: string): string | null {
  if (!/^tl[0-9a-v]{26}$/.test(eventId)) return null;
  let bits = '';
  for (const c of eventId.slice(2)) bits += ALPHABET.indexOf(c).toString(2).padStart(5, '0');
  let hex = '';
  for (let i = 0; i < 128; i += 4) hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
