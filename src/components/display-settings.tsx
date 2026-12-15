"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { themeOptions } from "@/lib/display-config";
import { readDisplayPreferences, setDisplayPreferences, useDisplayPreferences } from "@/lib/display-preferences";
import { useI18n } from "@/lib/i18n";
import { setUserPreferences, useUserPreferences } from "@/lib/user-preferences";
import FloatingSettings from "./floating-settings";

export function DisplaySync() {
  const { theme, locale } = useDisplayPreferences();
  const { t } = useI18n();
  const path = usePathname();
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    function apply() {
      // Hydration starts with the server snapshot. Apply the browser's saved choice directly.
      const activeTheme = readDisplayPreferences().theme;
      document.documentElement.dataset.theme = activeTheme === "system" ? (media.matches ? "dark" : "light") : activeTheme;
    }
    apply(); media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [theme]);
  useEffect(() => {
    document.documentElement.lang = locale === "zh" ? "zh-CN" : locale;
    const name = path === "/settings/help" ? "题库说明与记录帮助" : path === "/settings/tools" ? "更多工具" : path === "/settings" ? "设置" : path.startsWith("/favorites") ? "我的收藏" : path.startsWith("/history") ? "学习记录" : path.startsWith("/practice") ? "日语题库练习" : "";
    document.title = name ? `${t(name)} | JLPT Practice` : "JLPT Practice";
  }, [locale, path, t]);
  return null;
}
export default function DisplaySettings() {
  const { t } = useI18n();
  return <div className="display-settings"><FloatingSettings title={t("外观与语言")} icon={<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="12" cy="12" r="9" /><ellipse cx="12" cy="12" rx="4" ry="9" /><path d="M3 12h18" /></svg>}>
    <DisplayPreferenceFields />
    <div className="mt-4 border-t border-slate-200 pt-1"><SettingsDestinations /></div>
  </FloatingSettings></div>;
}

export function SettingsDestinations() {
  const { t } = useI18n();
  return <ul className="divide-y divide-slate-200">
    {([ ["/settings/help", "题库说明与记录帮助"], ["/settings/tools", "更多工具"] ] as const).map(([href, label]) => (
      <li key={href}><Link href={href} className="flex min-h-12 items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm font-semibold text-indigo-600 hover:bg-indigo-50">
        {t(label)} <span aria-hidden="true">›</span>
      </Link></li>
    ))}
  </ul>;
}

export function DisplayPreferenceFields() {
  const preferences = useDisplayPreferences();
  const homePreferences = useUserPreferences();
  const { t } = useI18n();
  const [storageError, setStorageError] = useState(false);
  return <>
    <label className="block text-sm font-semibold">
      {t("主题")}
      <select aria-label={t("主题")} value={preferences.theme} onChange={e => setStorageError(!setDisplayPreferences({ theme: e.target.value as typeof preferences.theme }))} className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base">
        {themeOptions.map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
      </select>
    </label>
    <label className="mt-5 block text-sm font-semibold">{t("界面语言")}<select aria-label={t("界面语言")} value={preferences.locale} onChange={e => setStorageError(!setDisplayPreferences({ locale: e.target.value as typeof preferences.locale }))} className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base"><option value="zh">中文</option><option value="ja">日本語</option><option value="en">English</option></select></label>
    <p className="mt-4 text-xs leading-6 text-slate-500">{t("仅切换界面语言，题目与原有解析保持原文。")}</p>
    <fieldset className="mt-4 border-t border-slate-200 pt-2">
      <legend className="sr-only">{t("首页显示")}</legend>
      {([ ["showStudySuggestions", "显示做题建议"], ["showRecentAttempts", "显示最近作答"] ] as const).map(([key, label]) => (
        <label key={key} className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm font-semibold">
          {t(label)}
          <input type="checkbox" role="switch" className="peer sr-only" checked={homePreferences.data.home[key] ?? true}
            onChange={event => setUserPreferences("home", { [key]: event.target.checked })} />
          <span aria-hidden="true" className="relative h-6 w-11 shrink-0 rounded-full bg-slate-300 transition-colors after:absolute after:left-0.5 after:top-0.5 after:size-5 after:rounded-full after:bg-white after:transition-transform after:content-[''] peer-checked:bg-indigo-600 peer-checked:after:translate-x-5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-indigo-600" />
        </label>
      ))}
      {homePreferences.error && <p role="status" className="mt-2 text-xs text-amber-800">{t(homePreferences.error)}</p>}
    </fieldset>
    {storageError && <p role="status" className="mt-2 text-xs text-amber-800">{t("当前设置已生效，但浏览器未允许保存。")}</p>}
  </>;
}
