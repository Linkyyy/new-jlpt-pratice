export const DISPLAY_STORAGE_KEY = "jlpt-practice.display.v1";
export const DEFAULT_THEME = "monochrome";

export const themeOptions = [
  [DEFAULT_THEME, "黑白"],
  ["system", "跟随系统"],
  ["light", "日间"],
  ["dark", "夜间护眼"],
  ["green", "绿色护眼"],
  ["warm", "暖米色"],
] as const;

export type Theme = (typeof themeOptions)[number][0];

export function isTheme(value: unknown): value is Theme {
  return themeOptions.some(([theme]) => theme === value);
}
