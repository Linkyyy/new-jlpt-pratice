"use client";

import { useId, useState, useSyncExternalStore } from "react";
import { analyticsEnabled, setAnalyticsEnabled, subscribeAnalyticsPreference } from "@/lib/analytics-client";
import { useI18n } from "@/lib/i18n";
import SettingSwitch from "./setting-switch";

const copy = {
  zh: ["匿名使用统计", "统计本浏览器的页面访问、功能点击和已提交的答题结果。提交的选项仅用于判分，不关联账号。关闭会清除待上传的统计。", "无法保存偏好，请检查浏览器存储权限。"],
  ja: ["匿名の利用統計", "このブラウザの閲覧、機能の利用、提出した回答の結果を集計します。選択肢は採点にのみ使用し、アカウントには紐付けません。オフにすると未送信の統計を消去します。", "設定を保存できませんでした。ブラウザの保存権限を確認してください。"],
  en: ["Anonymous usage statistics", "Count page views, feature clicks and submitted answers in this browser. Choices are used only for grading. Statistics are separate from your account. Turning this off clears unsent statistics.", "Unable to save. Check your browser storage settings."],
};

export default function AnalyticsPreference() {
  const id = useId();
  const { locale } = useI18n();
  const [label, hint, error] = copy[locale];
  const enabled = useSyncExternalStore(subscribeAnalyticsPreference, analyticsEnabled, () => false);
  const [failed, setFailed] = useState(false);
  return <div data-no-analytics>
    <SettingSwitch checked={enabled} label={label} describedBy={id}
      onChange={value => setFailed(!setAnalyticsEnabled(value))} />
    <p id={id} className="text-xs leading-5 text-slate-500">{hint}</p>
    {failed && <p role="alert" className="text-xs text-rose-700">{error}</p>}
  </div>;
}
