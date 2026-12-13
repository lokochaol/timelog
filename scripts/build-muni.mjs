// 国土地理院の逆ジオコーダが返す市区町村コード（5桁）→ 市区町村名 の表を作る。
// データ元: jp-local-gov（MIT, https://github.com/hideo54/jp-local-gov）の全国地方公共団体コード。
// 使い方: node scripts/build-muni.mjs <jp-local-gov を展開したフォルダ>
import fs from 'node:fs';
import path from 'node:path';

const root = process.argv[2];
if (!root) throw new Error('jp-local-gov のフォルダを指定してください');
const dir = path.join(root, 'src/code/data/2024-01-01');
const pick = (file, key) => {
  const text = fs.readFileSync(path.join(dir, file), 'utf8');
  const out = {};
  const re = new RegExp(`code: '(\\d{6})'[\\s\\S]*?${key}: '([^']+)'`, 'g');
  for (const m of text.matchAll(re)) out[m[1].slice(0, 5)] = m[2];
  return out;
};
// 政令市の区（例: 札幌市中央区）を市より優先する
const table = { ...pick('municipalities.ts', 'municipalityName'), ...pick('designatedCityWards.ts', 'cityName') };
const outFile = path.join(path.dirname(new URL(import.meta.url).pathname), '../src/lib/muni.json');
fs.writeFileSync(outFile, JSON.stringify(table));
console.log(`${Object.keys(table).length} entries → ${outFile}`);
