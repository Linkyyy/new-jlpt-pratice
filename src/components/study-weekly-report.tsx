"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { useStudyClock } from "@/lib/use-study-clock";
import { getStudyWeeklyReport } from "@/lib/study-insights";
import type { StudyData } from "@/lib/study-store";
import StudyTips from "./study-tips";

export default function StudyWeeklyReport({ data, ready }: { data: StudyData; ready: boolean }) {
  const { t, locale } = useI18n();
  const now = useStudyClock(data);
  const [period, setPeriod] = useState<"current" | "previous">("current");
  const [selectedDate, setSelectedDate] = useState<number | null>(null);
  const report = useMemo(() => getStudyWeeklyReport(data, now), [data, now]);
  const metrics = report[period];
  const format = (time: number) => new Intl.DateTimeFormat(locale === "zh" ? "zh-CN" : locale, { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric" }).format(time);
  const weekday = new Intl.DateTimeFormat(locale === "zh" ? "zh-CN" : locale, { timeZone: "Asia/Tokyo", weekday: "short" });
  const start = period === "current" ? report.weekStart : report.previousWeekStart;
  const end = period === "current" ? now : report.weekStart - 1;
  const weak = metrics.categories.filter(item => item.answered >= 3 && item.accuracy < 80).sort((a, b) => a.accuracy - b.accuracy);
  const maximum = Math.max(1, ...report.current.days.map(day => day.answered), ...report.previous.days.map(day => day.answered));
  const selectedDay = metrics.days.find(day => day.date === selectedDate);
  const dayLabel = (day: typeof metrics.days[number]) => t("{0} · 答对 {1} 题，答错 {2} 题", { 0: format(day.date), 1: day.correct, 2: day.answered - day.correct });

  return <section id="weekly-report" aria-label={t("学习周报")} className="scroll-mt-5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-bold">{t("学习周报")}</h2><p className="mt-1 text-xs text-slate-500">{ready && now ? `${format(start)} – ${format(end)} · ${t("日本时间")}` : "—"}{period === "current" && ready && now ? ` · ${t("本周进行中")}` : ""}</p></div><div role="group" aria-label={t("周报时间范围")} className="flex gap-1 rounded-xl bg-slate-50 p-1">{(["current", "previous"] as const).map(value => <button key={value} type="button" aria-pressed={period === value} onClick={() => { setPeriod(value); setSelectedDate(null); }} className={`min-h-10 rounded-lg px-3 text-xs font-semibold ${period === value ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-100"}`}>{t(value === "current" ? "本周" : "上周")}</button>)}</div></div>
    <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">{[
      ["已提交作答", metrics.answered, "题"], ["作答正确率", metrics.accuracy, "%"], ["完成练习 / 考试", metrics.completed, "次"], ["学习天数", metrics.studyDays, "天"],
    ].map(([label, value, unit]) => <div key={label} className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">{t(label)}</p><p className="mt-2 text-xl font-bold tabular-nums text-slate-900">{ready && now ? value : "—"}<span className="ml-1 text-xs font-normal text-slate-500">{t(unit)}</span></p></div>)}</div>
    {ready && now && (metrics.answered ? <>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <figure className="min-w-0 rounded-xl border border-slate-200 p-3">
          <figcaption className="text-sm font-semibold">{t("每日作答")}</figcaption>
          <div className="mt-2 grid grid-cols-7 gap-0.5">
            {metrics.days.map(day => <button type="button" key={day.date} aria-label={day.date <= end ? dayLabel(day) : format(day.date)} aria-pressed={selectedDate === day.date}
              disabled={day.date > end} onClick={() => setSelectedDate(day.date)} className="flex min-w-0 flex-col items-center gap-1 rounded-lg px-0.5 py-1 text-xs hover:bg-slate-50 aria-pressed:bg-indigo-50 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-indigo-500">
              <span aria-hidden="true" className="tabular-nums text-slate-600">{day.date <= end ? day.answered : "–"}</span>
              <span aria-hidden="true" className="flex h-18 w-full max-w-6 flex-col-reverse overflow-hidden rounded-t bg-slate-100">
                <span className="bg-indigo-600" style={{ height: `${day.correct / maximum * 100}%` }} />
                <span className="bg-rose-400" style={{ height: `${(day.answered - day.correct) / maximum * 100}%` }} />
              </span>
              <span aria-hidden="true" className="text-[10px] font-medium text-slate-600">{weekday.format(day.date)}</span>
            </button>)}
          </div>
          <div className="mt-2 flex gap-3 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1"><span aria-hidden="true" className="size-2 rounded-sm bg-indigo-600" />{t("答对")}</span>
            <span className="inline-flex items-center gap-1"><span aria-hidden="true" className="size-2 rounded-sm bg-rose-400" />{t("答错")}</span>
          </div>
          <p aria-live="polite" className="mt-1 min-h-4 text-xs leading-4 text-slate-600">{selectedDay && dayLabel(selectedDay)}</p>
        </figure>
        <section className="min-w-0 rounded-xl border border-slate-200 p-3">
          <h3 className="text-sm font-semibold">{t("题型正确率")}</h3>
          <div className="mt-2 space-y-2">{metrics.categories.filter(item => item.answered > 0).map(item => <div key={item.category}>
            <div className="flex flex-wrap items-center justify-between gap-x-2 text-xs"><span className="font-semibold text-slate-700">{t(item.category)}</span><span className="tabular-nums text-slate-500">{item.correct}/{item.answered} · {item.accuracy}%</span></div>
            <progress aria-label={t("{0}正确率", { 0: t(item.category) })} value={item.correct} max={item.answered} className="mt-1.5 block h-1.5 w-full overflow-hidden rounded-full bg-slate-200 [&::-moz-progress-bar]:bg-indigo-500 [&::-webkit-progress-bar]:bg-slate-200 [&::-webkit-progress-value]:bg-indigo-500" />
          </div>)}</div>
          {weak.length > 0 && <p className="mt-3 text-xs leading-5 text-slate-600">{t("建议优先巩固：{0}。", { 0: weak.map(item => t(item.category)).join(" · ") })}</p>}
          <Link href="/favorites?view=mistakes" className="inline-flex min-h-10 items-center text-xs font-semibold text-indigo-600 hover:underline">{t("查看错题 →")}</Link>
        </section>
      </div>
    </> : <p className="mt-4 rounded-xl border border-dashed border-slate-200 p-4 text-sm leading-6 text-slate-500">{t("这段时间还没有已提交作答，完成练习后会在这里生成周报。")}</p>)}
    <div className="mt-3"><StudyTips label={t("统计说明")}>{t("新作答按提交时间统计，旧记录按完成或最近保存时间估算；未交卷考试不计入周报。")}</StudyTips></div>
  </section>;
}
