# TIME LOG

やることに名前を付けて START、終わったら STOP。STOP と同時に、設定しておいた Google カレンダーへ予定として書き出す記録アプリ。
React Native（Expo）で iOS・Android・Web を1つのコードで動かす。デザインは k.hirooka.me の延長（白黒・罫線・表組み、Space Mono ＋ BIZ UDゴシック）。

## できること

- **TIMER**: 項目名を入れて START。記録中はメモを書ける（予定の説明欄に入る）。STOP で即書き出し。直後の「取消」で記録中に戻せる
- **場所**: START の時に1回だけ、粗い精度で現在地を取り、町名・丁目まで（例: 渋谷区神南一丁目）を予定の「場所」欄に入れる。常時の追跡はしない。番地・座標は残さない（オフライン中だけ約100m単位の座標を一時的に持ち、住所にできたら消す）
- **LOG**: 日ごとの記録。行をタップで名前・時刻・メモを直す／削除（カレンダーにも反映）
- **オフライン**: 記録は端末に保存し、つながった時・アプリを開いた時・1分ごとに自動で送る。送るまで「送信待ち」と表示
- **SETTINGS**: 書き出し先カレンダー（全体で1つ）、場所の記録、予定名の `[LOG]`、5分未満は書き出さない

同じ記録を二度送っても予定が二重にならないよう、予定 ID は記録 ID から決めている。

## 開発

```bash
npm install
cp .env.example .env   # Google のクライアント ID を入れる（下の手順）
npm run web            # ブラウザで確認
npm test               # 記録・同期・住所変換のテスト
npm run typecheck
```

iOS / Android は Google Sign-In のネイティブモジュールを使うので **Expo Go では動かない**。開発ビルドを作る:

```bash
npx expo run:ios       # Mac + Xcode
npx expo run:android   # Android Studio
```

## iPhone アプリ（EAS → TestFlight）

ビルドは Expo のクラウド（EAS）で行う。Mac は要らない。Apple Developer Program と Expo のアカウントが要る。

1. Google Cloud で **iOS クライアント**を作る（バンドル ID `me.hirooka.timelog`）。ID は `eas.json` の `build.base.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`（設定済み・公開値）
2. 初回だけ: `npx eas-cli@latest login` → `npx eas-cli@latest init`。表示されたプロジェクト ID を `app.config.ts` の `easProjectId` に入れる
3. `npx eas-cli@latest build --platform ios --profile production --auto-submit`
   - Apple ID でのログイン、証明書づくり、App Store Connect へのアプリ登録は対話で自動
4. 審査なしで **TestFlight** に届く（処理に10〜30分）。iPhone の TestFlight アプリから入れる

ストアの説明文・カテゴリ・App Review の情報は `store.config.json` にある。App Store Connect に送るには:

```bash
npx eas-cli@latest metadata:push
```

App Review の連絡先（メール・電話）はリポジトリに置かず、`.env` の `APPLE_REVIEW_EMAIL` / `APPLE_REVIEW_PHONE` から `store.config.js` が足す。無ければ審査情報は送らない（App Store Connect の画面で入れたものが残る）。
プライバシーポリシーは `public/privacy.html`（公開先の `/privacy`）、説明ページは `public/about.html`（`/about`。Google の同意画面の「ホームページ」に使う）。

`eas.json` の `preview` は TestFlight を使わない配布（端末を `npx eas-cli@latest device:create` で登録してから）。

## Google カレンダーの設定（初回だけ）

1. [Google Cloud Console](https://console.cloud.google.com/) でプロジェクトを作り、**Google Calendar API** を有効にする
2. **Google Auth Platform → 対象**: 外部、テストユーザーに自分のアカウントを追加
   **データアクセス**: スコープに `.../auth/calendar.events` と `.../auth/calendar.calendarlist.readonly` と `.../auth/calendar.app.created`（「TIME LOG.」カレンダーを作るため）を追加
3. **クライアント** を3つ作る
   - **ウェブ アプリケーション**: 承認済みの JavaScript 生成元とリダイレクト URI に `http://localhost:8081` と公開先（例: `https://timelog.vercel.app`）を両方登録 → ID を `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` に
   - **iOS**: バンドル ID `me.hirooka.timelog` → ID を `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` に
   - **Android**: パッケージ名 `me.hirooka.timelog` と署名の SHA-1（`npx eas-cli@latest credentials` で確認）。ID は使わない（Android もウェブの ID でログインする）
4. `.env`（と Vercel の環境変数）に ID を入れる

メモ:
- テストモードのままだと、更新用トークンが7日で切れる（Web もアプリも週1回ログインし直しになる）。自分だけで使うなら「本番環境に公開」しても良い（未確認アプリの警告は出るが使える）
- Web 版は Vercel のサーバー処理（`api/auth/*` → `server/google.ts`）で一時コードをトークンに換える。更新用トークンは JavaScript から読めない Cookie（HttpOnly・Secure・SameSite=Strict）に入り、アクセストークンが切れてもサーバーで取り直すのでログインは続く。クライアント シークレットはサーバーの環境変数だけに置き、ページには出さない

## 公開（Web）

Vercel にこのリポジトリをつなぐ（`vercel.json` 設定済み）。環境変数を2つ入れる:

| 名前 | 値 | 種類 |
|---|---|---|
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | Web クライアント ID（ページに埋め込まれる公開値） | Plain |
| `GOOGLE_CLIENT_SECRET` | Web クライアントのシークレット（サーバーだけで使う） | **Sensitive** |

`GOOGLE_CLIENT_SECRET` に `EXPO_PUBLIC_` を付けないこと（付けるとページに埋め込まれて公開される）。
ログインのサーバー処理は `npm run web` では動かないので、手元で試す時は `npx vercel dev` を使う。
スマホのホーム画面に追加すれば Web 版もアプリのように使える（位置情報も使える）。

## 構成

```
src/app/        画面（expo-router）: index=TIMER, log, settings, setup
src/lib/        記録・同期・カレンダー API・ログイン・位置
  sync.ts       送信待ちを送る処理（テストあり）
  engine.ts     START / STOP、自動送信のきっかけ
  place.ts      国土地理院の逆ジオコーダ → 町名・丁目
  muni.json     市区町村コード表（scripts/build-muni.mjs で生成）
src/ui/         共通の部品とテーマ
api/auth/       Vercel Functions（Web 版ログイン: exchange / token / logout）
server/         そのサーバー処理の中身（テストあり）
tests/          node:test のテスト
```

住所: 国土地理院「逆ジオコーダ」API。市区町村コード表は [jp-local-gov](https://github.com/hideo54/jp-local-gov)（MIT）から生成。
