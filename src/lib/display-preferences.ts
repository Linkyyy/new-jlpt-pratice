"use client";

import { useSyncExternalStore } from "react";
import {
  DEFAULT_DAY_COLOR, DEFAULT_DESIGN, DEFAULT_THEME, DISPLAY_STORAGE_KEY, isDayColor, isDesign, isDisplayMode, isTheme,
  type DayColor, type Design, type DisplayMode, type Theme,
} from "./display-config";

export { DISPLAY_STORAGE_KEY, type Theme } from "./display-config";

export type Locale = "zh" | "ja" | "en";
export interface DisplayPreferences {
  readonly locale: Locale;
  readonly theme: Theme;
  readonly design: Design;
  readonly modes: Readonly<Record<Design, DisplayMode>>;
  readonly dayColors: Readonly<Record<Design, DayColor>>;
}
export type SavedDisplay = Pick<DisplayPreferences, "locale" | "theme"> & Partial<Pick<DisplayPreferences, "design" | "modes" | "dayColors">>;

export const defaultDisplay: DisplayPreferences = {
  locale: "zh", theme: DEFAULT_THEME, design: DEFAULT_DESIGN,
  modes: { "1": "light", "2": "light", "7": "light", "10": "light" },
  dayColors: { "1": DEFAULT_DAY_COLOR, "2": DEFAULT_DAY_COLOR, "7": DEFAULT_DAY_COLOR, "10": DEFAULT_DAY_COLOR },
};
const listeners = new Set<() => void>();
let rawCache: string | null | undefined, snapshot = defaultDisplay;
export function parseDisplayPreferences(raw: string | null): DisplayPreferences {
  let value: Partial<DisplayPreferences> = {};
  try { value = JSON.parse(raw ?? "{}") ?? {}; } catch { /* Ignore unreadable preferences. */ }
  const theme = isTheme(value.theme) ? value.theme : DEFAULT_THEME;
  // Migrate an existing palette only for designs with no explicit choice.
  const dark = theme === "dark" || (theme === "system" && typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches);
  const fallback = dark ? "dark" : theme === "green" || theme === "warm" ? "green" : "light";
  function mode(key: Design): DisplayMode {
    const saved = value.modes?.[key];
    return isDisplayMode(saved) ? saved : fallback;
  }
  function dayColor(key: Design): DayColor {
    const saved = value.dayColors?.[key];
    return isDayColor(saved) ? saved : DEFAULT_DAY_COLOR;
  }
  return {
    locale: value.locale === "ja" || value.locale === "en" ? value.locale : "zh",
    theme, design: isDesign(value.design) ? value.design : DEFAULT_DESIGN,
    modes: { "1": mode("1"), "2": mode("2"), "7": mode("7"), "10": mode("10") },
    dayColors: { "1": dayColor("1"), "2": dayColor("2"), "7": dayColor("7"), "10": dayColor("10") },
  };
}
function read() {
  if (typeof window === "undefined") return defaultDisplay;
  try {
    const raw = window.localStorage.getItem(DISPLAY_STORAGE_KEY);
    if (raw !== rawCache) { rawCache = raw; snapshot = parseDisplayPreferences(raw); }
  } catch { /* Keep the current view usable when storage is unavailable. */ }
  return snapshot;
}
export const readDisplayPreferences = read;
export function refreshDisplayPreferences() { rawCache = undefined; read(); listeners.forEach(listener => listener()); }
function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => { if (event.key === DISPLAY_STORAGE_KEY || event.key === null) { rawCache = undefined; listener(); } };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(listener); window.removeEventListener("storage", onStorage); };
}
export function useDisplayPreferences() { return useSyncExternalStore(subscribe, read, () => defaultDisplay); }
export function setDisplayPreferences(patch: Partial<DisplayPreferences>): boolean {
  const next = { ...read(), ...patch };
  let saved = true;
  try { const raw = JSON.stringify(next); window.localStorage.setItem(DISPLAY_STORAGE_KEY, raw); rawCache = raw; }
  catch { saved = false; }
  snapshot = next;
  listeners.forEach(listener => listener());
  return saved;
}


export function setDisplayMode(mode: DisplayMode): boolean {
  const { design, modes } = read();
  return setDisplayPreferences({ modes: { ...modes, [design]: mode } });
}

export function setDayColor(color: DayColor): boolean {
  const { design, dayColors } = read();
  return setDisplayPreferences({ dayColors: { ...dayColors, [design]: color } });
}
