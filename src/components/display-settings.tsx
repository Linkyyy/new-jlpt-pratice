"use client";

import { useEffect, useId, useState } from "react";
import { usePathname } from "next/navigation";
import { themeOptions, type Theme } from "@/lib/display-config";
import { readDisplayPreferences, setDisplayPreferences, useDisplayPreferences } from "@/lib/display-preferences";
import { useI18n } from "@/lib/i18n";
import { setUserPreferences, useUserPreferences } from "@/lib/user-preferences";
import ActionLabel, { actionButtonClass } from "./action-label";
import DictionaryLookupSetting from "./dictionary-lookup-setting";
import FloatingSettings from "./floating-settings";
import SettingSwitch from "./setting-switch";
import { useV11 } from "./v11-link";

export function DisplaySync() {
  const preferences = useDisplayPreferences();
  const { locale } = preferences;
  const { t } = useI18n();
  const pathname = usePathname();
  const classic = /^\/old(?:\/|$)/.test(pathname);
  const path = pathname.replace(/^\/old(?=\/|$)/, "") || "/";
  useEffect(() => {
    const root = document.documentElement;
    // During hydration the hook still has the server snapshot.
    const { theme, design, modes, dayColors } = readDisplayPreferences();
    if (!classic) {
      root.dataset.design = design;
      root.dataset.dayColor = dayColors[design];
      root.dataset.theme = modes[design];
      return;
    }
    delete root.dataset.design;
    delete root.dataset.dayColor;
    if (theme !== "system") {
      root.dataset.theme = theme;
      return;
    }
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    function apply() { root.dataset.theme = media.matches ? "dark" : "light"; }
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [classic, preferences]);
  useEffect(() => {
    document.documentElement.lang = locale === "zh" ? "zh-CN" : locale;
    const name = path === "/frequency" ? "题库词频统计" : path === "/settings/help" ? "说明与帮助" : path === "/settings/tools" ? "更多的工具" : path === "/settings" ? "设置" : path.startsWith("/favorites") ? "收藏" : path === "/history/reports" ? "学习报告查询" : path.startsWith("/history") ? "学习记录" : path.startsWith("/practice") ? "日语题库练习" : "";
    document.title = name ? `${t(name)} | JLPT Practice` : "JLPT Practice";
  }, [locale, path, t]);
  return null;
}
export default function SettingsPopover() {
  const { t } = useI18n();
  return <FloatingSettings title={t("设置")} hideTitle triggerClassName={actionButtonClass} trigger={<ActionLabel icon="settings">{t("设置")}</ActionLabel>}>
    <AppPreferenceFields />
  </FloatingSettings>;
}

const languages = [
  { value: "zh", label: "中文", glyph: "中", lang: "zh-CN" },
  { value: "ja", label: "日本語", glyph: "あ", lang: "ja" },
  { value: "en", label: "English", glyph: "Aa", lang: "en" },
] as const;

function ThemePreview({ theme }: { theme: Exclude<Theme, "system"> }) {
  return <span data-palette={theme} className="theme-preview" aria-hidden="true">
    <span className="theme-preview-line" />
    <span className="theme-preview-action" />
  </span>;
}

const choiceClass = "flex h-full min-h-11 flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2 py-2 text-center text-xs font-semibold text-slate-700 peer-checked:border-indigo-500 peer-checked:bg-indigo-50 peer-checked:text-indigo-800 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-indigo-500";

export function AppPreferenceFields() {
  const fieldId = useId();
  const modern = useV11();
  const preferences = useDisplayPreferences();
  const homePreferences = useUserPreferences();
  const { t } = useI18n();
  const [storageError, setStorageError] = useState(false);
  return <>
    {!modern && <fieldset>
      <legend className="text-sm font-semibold">{t("主题")}</legend>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {themeOptions.map(([value, label]) => <label key={value} className="min-w-0 cursor-pointer">
          <input type="radio" className="peer sr-only" data-feature="settings.mode" name={`${fieldId}-theme`} value={value} checked={preferences.theme === value}
            onChange={() => setStorageError(!setDisplayPreferences({ theme: value }))} />
          <span className={choiceClass}>
            <span className="flex w-full max-w-14 gap-0.5" aria-hidden="true">
              {value === "system" ? <><ThemePreview theme="light" /><ThemePreview theme="dark" /></> : <ThemePreview theme={value} />}
            </span>
            {t(label)}
          </span>
        </label>)}
      </div>
    </fieldset>}
    <fieldset className={modern ? undefined : "mt-5"}>
      <legend className="text-sm font-semibold">{t("界面语言")}</legend>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {languages.map(({ value, label, glyph, lang }) => <label key={value} className="min-w-0 cursor-pointer" lang={lang}>
          <input type="radio" className="peer sr-only" data-feature="settings.locale" name={`${fieldId}-locale`} value={value} checked={preferences.locale === value}
            onChange={() => setStorageError(!setDisplayPreferences({ locale: value }))} />
          <span className={choiceClass}><span aria-hidden="true" className="grid h-7 min-w-8 place-items-center rounded-md bg-slate-100 text-base font-bold text-slate-800">{glyph}</span>{label}</span>
        </label>)}
      </div>
    </fieldset>
    <p className="mt-4 text-xs leading-6 text-slate-500">{t("仅切换界面语言，题目与原有解析保持原文。")}</p>
    <fieldset className="mt-4 border-t border-slate-200 pt-2">
      <legend className="sr-only">{t("首页显示")}</legend>
      {([ ["showStudySuggestions", "显示做题建议"], ["showRecentAttempts", "显示最近作答"] ] as const).map(([key, label]) => (
        <SettingSwitch key={key} label={t(label)} checked={homePreferences.data.home[key] ?? true}
          onChange={checked => setUserPreferences("home", { [key]: checked })} />
      ))}
      {homePreferences.error && <p role="status" className="mt-2 text-xs text-amber-800">{t(homePreferences.error)}</p>}
    </fieldset>
    <div className="mt-2 border-t border-slate-200 pt-1">
      <DictionaryLookupSetting />
    </div>
    {storageError && <p role="status" className="mt-2 text-xs text-amber-800">{t("当前设置已生效，但浏览器未允许保存。")}</p>}
  </>;
}
