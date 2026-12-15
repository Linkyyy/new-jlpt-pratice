"use client";

import { useI18n } from "@/lib/i18n";
import { setUserPreferences, useUserPreferences } from "@/lib/user-preferences";

export default function DictionaryLookupSetting() {
  const { t } = useI18n();
  const { dictionaryLookupEnabled = true } = useUserPreferences().data.practice;
  return <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold">
    <input type="checkbox" name="dictionary-lookup" checked={dictionaryLookupEnabled}
      onChange={event => setUserPreferences("practice", { dictionaryLookupEnabled: event.target.checked })}
      className="h-4 w-4 shrink-0 accent-indigo-600" />
    {t("启用查词")}
  </label>;
}
