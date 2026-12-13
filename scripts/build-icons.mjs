// アプリアイコンを作る: koichi-site の favicon（黒地・白い等幅の頭文字・赤い点）と同じ作り
// node scripts/build-icons.mjs（Playwright の Chromium で描く）
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('..', import.meta.url));
const font = readFileSync(
  `${root}node_modules/@expo-google-fonts/space-mono/700Bold/SpaceMono_700Bold.ttf`,
).toString('base64');

// 32 マスの設計（サイトの favicon.svg と同じ配置）。scale: 中身の縮尺（Android の安全域用）
const mark = ({ bg = '#000', fg = '#fff', dot = '#e3675d', scale = 1 } = {}) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="100%" height="100%">
  ${bg ? `<rect width="32" height="32" fill="${bg}"/>` : ''}
  <g transform="translate(16 16) scale(${scale}) translate(-16 -16)">
    <text x="5" y="23" font-family="SM" font-weight="700" font-size="20" fill="${fg}">T</text>
    <circle cx="25" cy="22" r="3" fill="${dot}"/>
  </g>
</svg>`;

const jobs = [
  ['assets/icon.png', 1024, mark(), false],
  ['assets/favicon.png', 48, mark(), false],
  // iPhone の「ホーム画面に追加」用（Safari は /apple-touch-icon.png を自動で探す）
  ['public/apple-touch-icon.png', 180, mark(), false],
  // Android アダプティブアイコン: 中央 66% が安全域
  ['assets/android-icon-foreground.png', 512, mark({ bg: null, scale: 0.62 }), true],
  ['assets/android-icon-background.png', 512, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1" width="100%" height="100%"><rect width="1" height="1" fill="#000"/></svg>`, false],
  ['assets/android-icon-monochrome.png', 432, mark({ bg: null, fg: '#fff', dot: '#fff', scale: 0.62 }), true],
  ['assets/splash-icon.png', 1024, mark({ bg: null, fg: '#000', scale: 0.5 }), true],
];

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const [out, size, svg, transparent] of jobs) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>@font-face{font-family:SM;src:url(data:font/ttf;base64,${font})}
    html,body{margin:0;width:${size}px;height:${size}px;background:transparent}</style>${svg}`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${root}${out}`, omitBackground: transparent });
  console.log(out, size);
}
await browser.close();
