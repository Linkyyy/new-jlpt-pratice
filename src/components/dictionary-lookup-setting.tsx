"use client";

import { useId } from "react";
import { levels } from "@/data/practice-question";
import { useI18n } from "@/lib/i18n";
import { setUserPreferences, useUserPreferences } from "@/lib/user-preferences";
import SettingSwitch from "./setting-switch";

export default function DictionaryLookupSetting() {
  const { t } = useI18n();
  const description = useId();
  const hint = useId();
  const { dictionaryLookupEnabled = true, dictionaryLookupLevel = "question" } = useUserPreferences().data.practice;
  return <div className="min-w-0">
    <SettingSwitch label={t("启用查词")} name="dictionary-lookup" describedBy={description} checked={dictionaryLookupEnabled}
      onChange={checked => setUserPreferences("practice", { dictionaryLookupEnabled: checked })} />
    <p id={description} className="text-xs leading-5 text-balance text-slate-500">{t("PC 划词查询，手机自动分词，只在做题界面查看解析时生效。")}</p>
    {dictionaryLookupEnabled && <>
      <label className="mt-2 flex min-h-11 flex-wrap items-center justify-between gap-2 text-sm font-semibold">
        {t("查词粒度")}
        <select name="dictionary-lookup-level" value={dictionaryLookupLevel} aria-describedby={hint}
          className="h-9 max-w-full rounded-lg border border-slate-200 bg-white px-2 text-[13px]! font-medium"
          onChange={event => setUserPreferences("practice", { dictionaryLookupLevel: levels.find(level => level === event.target.value) ?? "question" })}>
          <option value="question">{t("按题目等级")}</option>
          {levels.map(level => <option key={level} value={level}>{level === "N5" ? t("N5（全部）") : level}</option>)}
        </select>
      </label>
      <p id={hint} className="mt-1 text-xs leading-5 text-slate-500">{t("标注所选等级及更难的词，未分级词始终标注。")}</p>
    </>}
  </div>;
}
