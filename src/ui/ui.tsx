import { Link, usePathname } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, View, type PressableStateCallbackType, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from 'react-native';

/** react-native-web はホバーも渡す */
export type PS = PressableStateCallbackType & { hovered?: boolean };
import { C, F } from './theme';

type TP = TextProps & { style?: StyleProp<TextStyle> };

export const T = ({ style, ...p }: TP) => <Text {...p} style={[s.text, style]} />;
export const B = ({ style, ...p }: TP) => <Text {...p} style={[s.text, { fontFamily: F.textBold }, style]} />;
export const M = ({ style, ...p }: TP) => <Text {...p} style={[s.text, { fontFamily: F.mono }, style]} />;
export const MB = ({ style, ...p }: TP) => <Text {...p} style={[s.text, { fontFamily: F.monoBold }, style]} />;

/** 小見出し（TODAY・CALENDAR など） */
export const Label = ({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) => (
  <MB style={[s.label, style]}>{children}</MB>
);

/** ロゴ + TIMER · LOG · SETTINGS */
export function Bar({ right }: { right?: ReactNode }) {
  const path = usePathname();
  const nav = [
    { href: '/', label: 'TIMER' },
    { href: '/log', label: 'LOG' },
    { href: '/settings', label: 'SETTINGS' },
  ] as const;
  return (
    <View style={s.bar}>
      <MB style={s.logo}>
        TIME LOG<Text style={{ color: C.red }}>.</Text>
      </MB>
      {right ?? (
        <View style={s.nav}>
          {nav.map((n, i) => (
            <View key={n.href} style={s.navItem}>
              {i > 0 && <M style={s.sep}>·</M>}
              <Link href={n.href} replace asChild>
                <Pressable hitSlop={10} accessibilityRole="link" accessibilityState={{ selected: path === n.href }}>
                  {({ hovered }: PS) => (
                    <M style={[s.navText, path === n.href && { fontFamily: F.monoBold }, hovered && s.marker]}>{n.label}</M>
                  )}
                </Pressable>
              </Link>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

export function Btn({
  children,
  onPress,
  ghost,
  disabled,
  style,
}: {
  children: ReactNode;
  onPress?: () => void;
  ghost?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed, hovered }: PS) => [
        ghost ? s.ghost : s.btn,
        ghost && hovered && { backgroundColor: '#fffbe6' },
        pressed && { opacity: 0.75 },
        disabled && { opacity: 0.35 },
        style,
      ]}
    >
      {typeof children === 'string' ? <B style={ghost ? s.ghostText : s.btnText}>{children}</B> : children}
    </Pressable>
  );
}

export const Tag = ({ children, red, onPress }: { children: ReactNode; red?: boolean; onPress?: () => void }) => {
  const body = <T style={[s.tag, red && s.tagRed]}>{children}</T>;
  return onPress ? (
    <Pressable onPress={onPress} hitSlop={6} accessibilityRole="button">
      {body}
    </Pressable>
  ) : (
    body
  );
};

/** 記録中の点滅する赤い点（視差効果を減らす設定なら点けっぱなし） */
export function RecDot() {
  const [on, setOn] = useState(true);
  useEffect(() => {
    let t: ReturnType<typeof setInterval> | undefined;
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (!reduce) t = setInterval(() => setOn((v) => !v), 700);
    });
    return () => clearInterval(t);
  }, []);
  return <View style={[s.dot, { opacity: on ? 1 : 0 }]} />;
}

export const Dot = () => <View style={s.dot} />;

export function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Pressable style={s.row} onPress={() => onChange(!value)} accessibilityRole="switch" accessibilityState={{ checked: value }}>
      <T style={s.rowText}>{label}</T>
      <View style={[s.sw, value && { backgroundColor: C.fg }]}>
        <View style={[s.knob, value ? { left: 22, backgroundColor: C.bg } : { left: 2 }]} />
      </View>
    </Pressable>
  );
}

export function Radio({ label, note, on, onPress }: { label: string; note?: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable style={s.row} onPress={onPress} accessibilityRole="radio" accessibilityState={{ checked: on }}>
      <View style={s.box}>{on && <View style={s.boxOn} />}</View>
      <T style={[s.rowText, { flex: 1 }]} numberOfLines={1}>
        {label}
      </T>
      {note ? <M style={s.note}>{note}</M> : null}
    </Pressable>
  );
}

export const Toast = ({ children, action, onAction }: { children: ReactNode; action?: string; onAction?: () => void }) => (
  <View style={s.toast}>
    <View style={{ flex: 1 }}>{typeof children === 'string' ? <T style={s.toastText}>{children}</T> : children}</View>
    {action && (
      <Pressable onPress={onAction} hitSlop={10} accessibilityRole="button">
        {({ hovered }: PS) => <T style={[s.toastText, hovered && s.marker]}>{action}</T>}
      </Pressable>
    )}
  </View>
);

/** 1秒ごとに今の時刻を返す */
export function useNow(active = true): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

export const s = StyleSheet.create({
  text: { fontFamily: F.text, color: C.fg, fontSize: 15, lineHeight: 24 },
  label: { fontSize: 11, letterSpacing: 0.9, lineHeight: 16 },
  bar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    gap: 8,
    paddingBottom: 8,
    borderBottomWidth: 2,
    borderBottomColor: C.fg,
    marginBottom: 20,
  },
  logo: { fontSize: 14, letterSpacing: 0.6 },
  nav: { flexDirection: 'row', alignItems: 'center' },
  navItem: { flexDirection: 'row', alignItems: 'center' },
  navText: { fontSize: 11, letterSpacing: 0.5, lineHeight: 18 },
  sep: { color: C.muted, marginHorizontal: 6, fontSize: 11 },
  marker: { backgroundColor: C.yellow },
  btn: { minHeight: 56, backgroundColor: C.fg, borderWidth: 2, borderColor: C.fg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  btnText: { color: C.bg, fontSize: 15, letterSpacing: 1.8 },
  ghost: { minHeight: 44, borderWidth: 1, borderColor: C.fg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, flexDirection: 'row', gap: 8 },
  ghostText: { fontSize: 13, letterSpacing: 0.8 },
  tag: { borderWidth: 1, borderColor: C.fg, paddingHorizontal: 6, fontSize: 11, lineHeight: 19, letterSpacing: 0.4 },
  tagRed: { borderColor: C.red, color: C.red, fontSize: 10, lineHeight: 15, paddingHorizontal: 4 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.red },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, borderBottomWidth: 1, borderBottomColor: C.rule },
  rowText: { fontSize: 14, flexShrink: 1 },
  sw: { width: 40, height: 20, borderWidth: 1, borderColor: C.fg, marginLeft: 'auto' },
  knob: { position: 'absolute', top: 2, width: 14, height: 14, backgroundColor: C.fg },
  box: { width: 14, height: 14, borderWidth: 1, borderColor: C.fg, alignItems: 'center', justifyContent: 'center' },
  boxOn: { width: 6, height: 6, backgroundColor: C.fg },
  note: { fontSize: 11, color: C.muted },
  toast: { borderWidth: 1, borderColor: C.fg, paddingVertical: 8, paddingHorizontal: 10, flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  toastText: { fontSize: 13, lineHeight: 20 },
});
