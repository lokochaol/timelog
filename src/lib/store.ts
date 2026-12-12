import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { defaultSettings, type Entry, type Running, type Settings, type State } from './types';

const KEY = 'timelog/v1';

let state: State = { settings: defaultSettings, running: null, entries: [] };
let loaded = false;
const listeners = new Set<() => void>();
let saveTimer: ReturnType<typeof setTimeout> | null = null;

function emit() {
  for (const l of listeners) l();
}

function persist() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
  }, 150);
}

export async function load(): Promise<void> {
  if (loaded) return;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw) as Partial<State>;
      state = {
        settings: { ...defaultSettings, ...saved.settings },
        running: saved.running ?? null,
        entries: (saved.entries ?? []).map((e) => ({ ...e, rev: e.rev ?? 1 })),
      };
    }
  } catch {}
  loaded = true;
  emit();
}

export function getState(): State {
  return state;
}

export function isLoaded(): boolean {
  return loaded;
}

export function setState(fn: (s: State) => State): void {
  state = fn(state);
  persist();
  emit();
}

export function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useAppState<T>(select: (s: State) => T): T {
  return useSyncExternalStore(subscribe, () => select(state), () => select(state));
}

export function useLoaded(): boolean {
  return useSyncExternalStore(subscribe, () => loaded, () => loaded);
}

// ---- 更新ヘルパ ----

export function updateSettings(patch: Partial<Settings>): void {
  setState((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
}

export function updateRunning(patch: Partial<Running>): void {
  setState((s) => (s.running ? { ...s, running: { ...s.running, ...patch } } : s));
}

/** 記録を編集する。カレンダーへ送り直すため pending にする */
export function editEntry(id: string, patch: Partial<Entry>, resend = true): void {
  setState((s) => ({
    ...s,
    entries: s.entries.map((e) =>
      e.id === id ? { ...e, ...patch, rev: e.rev + 1, ...(resend ? { sync: 'pending' as const } : {}) } : e,
    ),
  }));
}

export function deleteEntry(id: string): void {
  editEntry(id, { deleted: true });
}
