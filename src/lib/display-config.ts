export const DISPLAY_STORAGE_KEY = "jlpt-practice.display.v1";
export const DEFAULT_THEME = "system";

export const themeOptions = [
  [DEFAULT_THEME, "跟随系统"],
  ["monochrome", "黑白"],
  ["light", "日间"],
  ["dark", "夜间护眼"],
  ["green", "绿色护眼"],
  ["warm", "暖米色"],
] as const;

export type Theme = (typeof themeOptions)[number][0];

export function isTheme(value: unknown): value is Theme {
  return themeOptions.some(([theme]) => theme === value);
}

// The classic site keeps its palette. On the study site, layout and color
// are independent, with one saved mode for each layout.
export const designOptions = [
  ["1", "留白清单"],
  ["2", "远山"],
  ["7", "专注模式"],
  ["10", "晴空轻版"],
] as const;
export type Design = (typeof designOptions)[number][0];
export const DEFAULT_DESIGN: Design = "7";

export const modeOptions = [
  ["light", "日间"],
  ["dark", "夜间"],
  ["green", "护眼"],
] as const;
export type DisplayMode = (typeof modeOptions)[number][0];

// The daytime color is independent of the three modes in the header.
export const dayColorOptions = [
  ["lake", "湖蓝色"],
  ["sky", "天蓝色"],
  ["indigo", "靛蓝色"],
  ["navy", "暗蓝色"],
] as const;
export type DayColor = (typeof dayColorOptions)[number][0];
export const DEFAULT_DAY_COLOR: DayColor = "indigo";

export function isDayColor(value: unknown): value is DayColor {
  return dayColorOptions.some(([color]) => color === value);
}

export function isDesign(value: unknown): value is Design {
  return designOptions.some(([design]) => design === value);
}

export function isDisplayMode(value: unknown): value is DisplayMode {
  return modeOptions.some(([mode]) => mode === value);
}
