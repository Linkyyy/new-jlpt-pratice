import { DEFAULT_DAY_COLOR, DEFAULT_DESIGN, DISPLAY_STORAGE_KEY, dayColorOptions, designOptions, modeOptions, themeOptions } from "./display-config";

// Before hydration, match the saved design and palette on either site.
export const displayBootScript = `(function () {
  var root = document.documentElement, saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(${JSON.stringify(DISPLAY_STORAGE_KEY)}) || "null") || {};
    root.lang = saved.locale === "ja" ? "ja" : saved.locale === "en" ? "en" : "zh-CN";
  } catch {}
  var theme = ${JSON.stringify(themeOptions.map(([v]) => v))}.includes(saved.theme) ? saved.theme : "system";
  if (theme === "system") theme = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  if (!/^\\/old(?:\\/|$)/.test(location.pathname)) {
    var design = ${JSON.stringify(designOptions.map(([v]) => v))}.includes(saved.design) ? saved.design : "${DEFAULT_DESIGN}";
    var mode = saved.modes && saved.modes[design];
    var dayColor = saved.dayColors && saved.dayColors[design];
    root.dataset.design = design;
    root.dataset.dayColor = ${JSON.stringify(dayColorOptions.map(([v]) => v))}.includes(dayColor) ? dayColor : "${DEFAULT_DAY_COLOR}";
    theme = ${JSON.stringify(modeOptions.map(([v]) => v))}.includes(mode) ? mode :
      theme === "dark" ? "dark" : theme === "green" || theme === "warm" ? "green" : "light";
  }
  root.dataset.theme = theme;
})();`;
