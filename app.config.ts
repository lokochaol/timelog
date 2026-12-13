import type { ExpoConfig } from 'expo/config';

// iOS の Google ログイン用 URL スキーム（iOS クライアント ID を逆にしたもの）
// 例: com.googleusercontent.apps.1234567890-abcdef
const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? '';
const iosUrlScheme = iosClientId ? iosClientId.split('.').reverse().join('.') : 'com.googleusercontent.apps.placeholder';

// EAS のプロジェクト ID（npx eas-cli init で表示されたものを入れる）
const easProjectId = 'b42837c4-d59e-4b28-bcb0-cb4cfcba9b6b';

const config: ExpoConfig = {
  name: 'TIME LOG.',
  slug: 'timelog',
  owner: 'lokochaol',
  scheme: 'timelog',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'light',
  locales: { ja: './locales/ja.json', en: './locales/en.json' },
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'me.hirooka.timelog',
    // 独自の暗号は使っていない（App Store 提出時の輸出コンプライアンス質問を省く）
    config: { usesNonExemptEncryption: false },
    infoPlist: {
      // 端末の言語が日本語なら locales/ja.json の文言、それ以外は英語
      CFBundleAllowMixedLocalizations: true,
      CFBundleLocalizations: ['en', 'ja'],
      NSLocationWhenInUseUsageDescription: 'Used to record where you tapped START, down to the neighborhood.',
    },
  },
  android: {
    package: 'me.hirooka.timelog',
    adaptiveIcon: {
      backgroundColor: '#ffffff',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    // 町名までなので粗い位置だけ
    permissions: ['ACCESS_COARSE_LOCATION'],
    blockedPermissions: ['android.permission.ACCESS_FINE_LOCATION'],
    predictiveBackGestureEnabled: false,
  },
  web: {
    favicon: './assets/favicon.png',
    output: 'single',
    name: 'TIME LOG.',
    shortName: 'TIME LOG.',
    themeColor: '#ffffff',
    backgroundColor: '#ffffff',
  },
  plugins: [
    'expo-router',
    'expo-web-browser',
    'expo-font',
    [
      'expo-location',
      {
        locationWhenInUsePermission: 'Used to record where you tapped START, down to the neighborhood.',
        isIosBackgroundLocationEnabled: false,
        isAndroidBackgroundLocationEnabled: false,
      },
    ],
    ['@react-native-google-signin/google-signin', { iosUrlScheme }],
  ],
  experiments: { typedRoutes: false },
  ...(easProjectId ? { extra: { eas: { projectId: easProjectId } } } : {}),
};

export default config;
