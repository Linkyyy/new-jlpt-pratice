"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { activeRegistrations, jlptCalendar, type JlptNotices } from "@/lib/jlpt-calendar";
import { jstDay } from "@/lib/study-insights";

export function useJlptCards(now: number) {
  const { t, locale } = useI18n();
  const today = now ? jstDay(now) : null;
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
  const { next, previous, resultDate, resultMonth, showEstimate, showTip } = jlptCalendar(today, notices);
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
    } : {
      title: t("按正式考试时间模拟"),
      detail: t("确认各科时长，整卷练习时试试限时模式。"),
      href: site + "guideline/testsections.html",
      action: t("各科时长"),
    }),
  } as const;
  const registration = activeRegistrations(now, next.key, notices).map(({ region, end }) => ({
    kind: "registration" as const,
    label: t(region === "JP" ? "报名提醒 · 日本" : "报名提醒 · 中国大陆"),
    title: t("{0} JLPT 报名中", { 0: month(next.key) }),
    detail: t(region === "JP" ? "截至 {0}（日本时间）" : "截至 {0}（北京时间）", {
      0: end.slice(5).replace("-", "/").replace("T", " "),
    }),
    href: region === "JP" ? "https://info.jees-jlpt.jp/" : "https://jlpt.neea.cn/",
    action: t("报名官网"),
  }));
  const cards = showTip ? [exam, tip, results] : showEstimate ? [results, exam] : [exam, results];
  return [...registration, ...cards];
}
