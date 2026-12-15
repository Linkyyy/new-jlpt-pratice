"use client";

import { importedBankSummary } from "@/data/bank-catalog";
import { useI18n } from "@/lib/i18n";
import SettingsPage from "../settings-page";

export default function Page() {
  const { t } = useI18n();
  return <SettingsPage title="题库说明与记录帮助" subpage>
    <div className="space-y-4 text-sm leading-7 text-slate-600"><p>{t("进度、历史成绩与做题足迹自动保存在当前浏览器，可在学习记录中登录账号备份到云端，在其他设备导入。学习天数按日本时间计算。")}</p>
    <p>{t("题号右上角的小圆点表示曾练习；当前作答仍用颜色显示正误。整篇阅读与长文语法题统一提交后才留下足迹。")}</p>
    <p>{t("用户题库已导入")}{importedBankSummary.files} {t("个文件、")}{importedBankSummary.available} {t("道可作答题；资源不完整的")}{importedBankSummary.unavailable} {t("道题暂不参与作答。原创题库不代表官方真题。题量、时长及成绩不等同于正式 JLPT 评分。")}</p></div>
  </SettingsPage>;
}
