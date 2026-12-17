"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { jlptCalendar, type JlptNotices } from "@/lib/jlpt-calendar";

export function useJlptCards(today: string | null) {
  const { t, locale } = useI18n();
  const [notices, setNotices] = useState<JlptNotices>();
  useEffect(() => {
    if (!today) return;
    const controller = new AbortController();
    fetch("/api/jlpt", { signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(data => {
        if (data?.exams && data?.results && !controller.signal.aborted) setNotices(data);
      })
      .catch(() => { /* Estimates and official links work offline. */ });
    return () => controller.abort();
  }, [today]);

  if (!today) return [];
  const { next, previous, resultDate, resultMonth, showEstimate } = jlptCalendar(today, notices);
  const site = locale === "en" ? "https://www.jlpt.jp/e/" : "https://www.jlpt.jp/";
  const month = (key: string) => t(`${key.slice(0, 4)}年${Number(key.slice(5))}月`);
  const results = {
    kind: "results",
    label: t("JLPT · {0}成绩", { 0: month(previous.key) }),
    title: resultDate ? t("{0} 起查分", { 0: resultDate.replaceAll("-", "/") })
      : showEstimate ? t("预计 {0}下旬", { 0: month(resultMonth) }) : t("查看查分方式"),
    detail: t("以报考地公告为准。"),
    href: site + "guideline/results_online.html",
    action: t("官网查分"),
  } as const;
  const exam = {
    kind: "exam",
    label: t("JLPT · 下次考试"),
    title: next.days === 0 ? t(next.confirmed ? "今天考试" : "预计今天考试")
      : t(next.confirmed ? "还有 {0} 天" : "预计还有 {0} 天", { 0: next.days }),
    detail: next.date.replaceAll("-", "/") + " · " + t(next.confirmed ? "官网日程" : "按往年推算"),
    href: site,
    action: t("考试日程"),
  } as const;
  const tip = {
    kind: "tip",
    label: t("JLPT · 考前提示"),
    ...(next.days <= 7 ? {
      title: t("核对考场和入场时间"),
      detail: t("按准考证要求备好证件、铅笔和橡皮。"),
      href: site + "application/overseas_index.html",
      action: t("考试指南"),
    } : next.days <= 45 ? {
      title: t("按正式考试时间模拟"),
      detail: t("确认各科时长，整卷练习时试试限时模式。"),
      href: site + "guideline/testsections.html",
      action: t("各科时长"),
    } : {
      title: t("先确认当地考期"),
      detail: t("部分城市每年只在 7 月或 12 月举行一次考试。"),
      href: site + "application/overseas_list.html",
      action: t("查看考点"),
    }),
  } as const;
  return showEstimate && next.days > 7 ? [results, exam, tip] : [exam, tip, results];
}
