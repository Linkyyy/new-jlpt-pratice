"use client";

import { useI18n } from "@/lib/i18n";
import { useV11 } from "@/components/v11-link";
import { Icon } from "../(study)/icons";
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
  const modern = useV11();
  return (
    <fieldset className={modern ? undefined : "mt-5 border-t border-slate-100 pt-4"}>
      <legend className={modern ? undefined : "px-1 text-sm font-semibold text-slate-700"}>
        {modern && <Icon name="shuffle" size={18} />}{t("切题设置")}
      </legend>
      <SettingSwitch label={t("开启滑动切题")} name="swipe-navigation" checked={swipeEnabled} onChange={onSwipeChange} />
      <SettingSwitch label={t("显示切题按钮")} name="button-navigation" checked={buttonsEnabled} onChange={onButtonsChange} />
      <div className="hidden lg:block">
        <SettingSwitch label={t("电脑答题快捷键")} name="keyboard-shortcuts" checked={keyboardEnabled} onChange={onKeyboardChange} />
        {modern ? keyboardEnabled && <div className="jl-shortcuts">
          <dl>
            <div><dt>{t("选择答案")}</dt><dd>{[1, 2, 3, 4].map(n => <kbd key={n}>{n}</kbd>)}</dd></div>
            <div><dt>{t("提交或继续")}</dt><dd><kbd>Enter</kbd></dd></div>
            <div><dt>{t("切换题目")}</dt><dd><kbd>←</kbd><kbd>→</kbd></dd></div>
          </dl>
          <p>{t("输入文字或打开弹窗时，快捷键暂停。")}</p>
        </div> : <p className="mt-1 text-xs leading-6 text-slate-500">{t("数字 1–4 选择，Enter 提交或继续，← / → 切题。输入文字或打开弹窗时不生效。")}</p>}
        <p className="mt-2 text-xs leading-6 text-slate-500">{t("设置会自动记住，并随云备份保存；关闭切题开关后仍可点击题号切题。")}</p>
      </div>
    </fieldset>
  );
}
