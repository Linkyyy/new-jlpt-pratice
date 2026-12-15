"use client";

import { useI18n } from "@/lib/i18n";
import { setUserPreferences, useUserPreferences } from "@/lib/user-preferences";
import SettingSwitch from "./setting-switch";

export default function PassagePenSetting() {
  const { t } = useI18n();
  const { passagePenEnabled = true } = useUserPreferences().data.practice;
  return <SettingSwitch label={t("显示画笔")} name="passage-pen" checked={passagePenEnabled}
    onChange={checked => setUserPreferences("practice", { passagePenEnabled: checked })} />;
}
