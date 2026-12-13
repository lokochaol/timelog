import '../lib/i18n';
import { BIZUDGothic_400Regular, BIZUDGothic_700Bold } from '@expo-google-fonts/biz-udgothic';
import { SpaceMono_400Regular, SpaceMono_700Bold } from '@expo-google-fonts/space-mono';
import { useFonts } from 'expo-font';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as WebBrowser from 'expo-web-browser';
import { useEffect } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { startSyncLoop } from '../lib/engine';
import { load, useAppState, useLoaded } from '../lib/store';
import { C } from '../ui/theme';

// Web のログイン用ポップアップを閉じる
WebBrowser.maybeCompleteAuthSession();

export default function Root() {
  const [fonts] = useFonts({ SpaceMono_400Regular, SpaceMono_700Bold, BIZUDGothic_400Regular, BIZUDGothic_700Bold });
  const loaded = useLoaded();
  const setupDone = useAppState((s) => s.settings.setupDone);
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    load().then(startSyncLoop);
  }, []);

  useEffect(() => {
    if (loaded && !setupDone && segments[0] !== 'setup') router.replace('/setup');
  }, [loaded, setupDone, segments, router]);

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      {fonts && loaded ? (
        <Stack screenOptions={{ headerShown: false, animation: 'none', contentStyle: { backgroundColor: C.bg } }} />
      ) : (
        <View style={{ flex: 1, backgroundColor: C.bg }} />
      )}
    </SafeAreaProvider>
  );
}
