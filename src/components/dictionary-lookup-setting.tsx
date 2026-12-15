"use client";

import { useI18n } from "@/lib/i18n";
import { setUserPreferences, useUserPreferences } from "@/lib/user-preferences";
import SettingSwitch from "./setting-switch";

export default function DictionaryLookupSetting() {
  const { t } = useI18n();
  const { dictionaryLookupEnabled = true } = useUserPreferences().data.practice;
  return <SettingSwitch label={t("启用查词")} name="dictionary-lookup" checked={dictionaryLookupEnabled}
    onChange={checked => setUserPreferences("practice", { dictionaryLookupEnabled: checked })} />;
}
