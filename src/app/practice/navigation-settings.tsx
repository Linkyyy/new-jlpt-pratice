"use client";

import { useI18n } from "@/lib/i18n";
import SettingSwitch from "@/components/setting-switch";

interface NavigationSettingsProps {
  swipeEnabled: boolean;
  buttonsEnabled: boolean;
  keyboardEnabled: boolean;
  onSwipeChange: (enabled: boolean) => void;
  onButtonsChange: (enabled: boolean) => void;
  onKeyboardChange: (enabled: boolean) => void;
}

export default function NavigationSettings({ swipeEnabled, buttonsEnabled, keyboardEnabled, onSwipeChange, onButtonsChange, onKeyboardChange }: NavigationSettingsProps) {
  const { t } = useI18n();
  return (
    <fieldset className="mt-5 border-t border-slate-100 pt-4">
      <legend className="px-1 text-sm font-semibold text-slate-700">{t("切题设置")}</legend>
      <SettingSwitch label={t("开启滑动切题")} name="swipe-navigation" checked={swipeEnabled} onChange={onSwipeChange} />
      <SettingSwitch label={t("显示切题按钮")} name="button-navigation" checked={buttonsEnabled} onChange={onButtonsChange} />
      <div className="hidden lg:block">
        <SettingSwitch label={t("电脑答题快捷键")} name="keyboard-shortcuts" checked={keyboardEnabled} onChange={onKeyboardChange} />
        <p className="mt-1 text-xs leading-6 text-slate-500">{t("数字 1–4 选择，Enter 提交或继续，← / → 切题。输入文字或打开弹窗时不生效。")}</p>
        <p className="mt-2 text-xs leading-6 text-slate-500">{t("设置会自动记住，并随云备份保存；关闭切题开关后仍可点击题号切题。")}</p>
      </div>
    </fieldset>
  );
}
