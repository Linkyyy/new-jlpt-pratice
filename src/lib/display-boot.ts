import { DEFAULT_THEME, DISPLAY_STORAGE_KEY, themeOptions } from "./display-config";

const manualThemes = themeOptions.map(([theme]) => theme).filter(theme => theme !== "system");

// Apply the saved theme before the first paint.
export const displayBootScript = `(function () {
  var root = document.documentElement;
  var theme = ${JSON.stringify(DEFAULT_THEME)};
  try {
    var saved = JSON.parse(localStorage.getItem(${JSON.stringify(DISPLAY_STORAGE_KEY)}) || "null") || {};
    if (saved.theme === "system" || ${JSON.stringify(manualThemes)}.includes(saved.theme)) theme = saved.theme;
    root.lang = saved.locale === "ja" ? "ja" : saved.locale === "en" ? "en" : "zh-CN";
  } catch {}
  root.dataset.theme = theme === "system" ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : theme;
})();`;
