import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { C } from './theme';

/**
 * 画面の広さ。
 * narrow: スマホ縦・狭いウィンドウ（1列）
 * land:   スマホ横（低いので2列に詰める）
 * wide:   PC・タブレット（2列）
 */
export type Layout = 'narrow' | 'land' | 'wide';

export function useLayout(): Layout {
  const { width, height } = useWindowDimensions();
  if (width >= 900) return 'wide';
  if (width >= 600 && width > height) return 'land';
  return 'narrow';
}

/**
 * 画面の枠。
 * 1列のときは header → children → side → footer の順に縦に並べ、中央に 560px。
 * 2列のときは header を上に通し、左に children と footer、右に side。
 */
export function Page({
  children,
  footer,
  header,
  side,
  full,
}: {
  children: ReactNode;
  footer?: ReactNode;
  header?: ReactNode;
  side?: ReactNode;
  /** 2列にしない画面でも、広い画面では幅いっぱい（最大 1200px）に使う */
  full?: boolean;
}) {
  const layout = useLayout();
  const two = layout !== 'narrow' && side != null;

  return (
    <SafeAreaView style={st.safe} edges={['top', 'left', 'right', 'bottom']}>
      <ScrollView contentContainerStyle={st.scroll} keyboardShouldPersistTaps="handled">
        {two ? (
          <View style={[st.inner, layout === 'wide' ? st.wide : st.land]}>
            {header}
            <View style={st.cols}>
              <View style={[st.main, layout === 'wide' && { flex: 5 }]}>
                {children}
                {footer ? <View style={st.footer}>{footer}</View> : null}
              </View>
              <View style={[st.side, layout === 'wide' ? st.sideWide : st.sideLand]}>{side}</View>
            </View>
          </View>
        ) : (
          <View style={[st.inner, full && layout === 'wide' && st.wide, full && layout === 'land' && st.land]}>
            {header}
            {children}
            {side}
            {footer ? <View style={st.footer}>{footer}</View> : null}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  scroll: { flexGrow: 1 },
  inner: { flexGrow: 1, width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 16, paddingBottom: 24 },
  wide: { maxWidth: 1200, paddingHorizontal: 32, paddingTop: 24, paddingBottom: 32 },
  land: { maxWidth: 1000, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 14 },
  cols: { flexGrow: 1, flexDirection: 'row' },
  main: { flex: 1, minWidth: 0 },
  side: { flex: 4, minWidth: 0, borderLeftWidth: 1, borderLeftColor: C.fg },
  sideWide: { marginLeft: 40, paddingLeft: 32 },
  sideLand: { flex: 1, marginLeft: 20, paddingLeft: 20 },
  footer: { marginTop: 'auto', paddingTop: 24 },
});
