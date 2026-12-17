"use client";

import { useId } from "react";
import { useI18n } from "@/lib/i18n";
import { setUserPreferences, useUserPreferences } from "@/lib/user-preferences";

export default function ListeningLayoutSetting() {
  const { t } = useI18n();
  const id = useId();
  const { listeningLayout = "inline" } = useUserPreferences().data.practice;
  return <div role="radiogroup" aria-labelledby={id} className="flex flex-wrap items-center justify-between gap-2">
    <span id={id} className="text-sm font-semibold">{t("精听位置")}</span>
    <div className="grid max-w-full grid-cols-2 rounded-xl bg-slate-100 p-1">
      {([["inline", "题目下方"], ["dialog", "弹窗"]] as const).map(([value, label]) =>
        <label key={value} className="cursor-pointer">
          <input type="radio" name={`${id}-layout`} className="peer sr-only" value={value} checked={listeningLayout === value}
            onChange={() => setUserPreferences("practice", { listeningLayout: value })} />
          <span className="flex h-full min-h-10 items-center justify-center rounded-lg px-3 text-center text-sm font-semibold text-slate-600 peer-checked:bg-indigo-600 peer-checked:text-[var(--on-solid)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-indigo-500">
            {t(label)}
          </span>
        </label>)}
    </div>
  </div>;
}
