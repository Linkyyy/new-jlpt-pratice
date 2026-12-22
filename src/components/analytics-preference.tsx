"use client";

import { useId, useState, useSyncExternalStore } from "react";
import { analyticsEnabled, setAnalyticsEnabled, subscribeAnalyticsPreference } from "@/lib/analytics-client";
import { useI18n } from "@/lib/i18n";
import SettingSwitch from "./setting-switch";

const copy = {
  zh: ["使用统计", "浏览、点击和答题结果不关联账号，所选答案仅用于判分。登录与设备另行统计，按账号和浏览器随机标识的摘要去重。关闭会清除本机统计标识和待上传数据。", "无法保存偏好，请检查浏览器存储权限。"],
  ja: ["利用統計", "閲覧、クリック、回答結果はアカウントに紐付けません。選択肢は採点のみに使用します。ログインと端末の統計は別に集計し、アカウントIDとブラウザのランダムIDのハッシュで重複を除きます。オフにすると端末内の統計用IDと未送信の統計を消去します。", "設定を保存できませんでした。ブラウザの保存権限を確認してください。"],
  en: ["Usage statistics", "Views, clicks and answer results stay separate from your account. Choices are used only for grading. Sign-ins and devices are counted separately using hashes of account IDs and random browser IDs. Turning this off clears local analytics IDs and unsent statistics.", "Unable to save. Check your browser storage settings."],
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
