// eas metadata:push が読むストア情報。中身は store.config.json。
// App Review の連絡先（メール・電話）は公開リポジトリに置かないので、.env から入れる:
//   APPLE_REVIEW_EMAIL=...  APPLE_REVIEW_PHONE=+81 90-...
process.env.NODE_ENV ??= 'production';
require('@expo/env').load(__dirname);
const config = require('./store.config.json');

const email = process.env.APPLE_REVIEW_EMAIL;
const phone = process.env.APPLE_REVIEW_PHONE;
if (email && phone) {
  config.apple.review = { ...config.apple.review, email, phone };
} else {
  // 連絡先が無い時は審査情報を送らない（App Store Connect の画面で入れたものをそのまま使う）
  delete config.apple.review;
}

module.exports = config;
