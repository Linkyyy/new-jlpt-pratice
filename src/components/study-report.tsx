"use client";

import Link from "@/components/v11-link";
import { useId, useMemo, useState, type KeyboardEvent, type ReactNode } from "react";
import { useI18n } from "@/lib/i18n";
import { getStudyReportPair, jstDay, type StudyPeriod, type StudyPeriodReport } from "@/lib/study-insights";
import type { StudyData } from "@/lib/study-store";
import StudyTips from "./study-tips";

export function StudyReportPreview({ data, ready, now }: { data: StudyData; ready: boolean; now: number }) {
  const { t } = useI18n();
  const id = useId();
  const [kind, setKind] = useState<StudyPeriod>("week");
  const report = useMemo(() => getStudyReportPair(data, now, kind).current, [data, now, kind]);
  const moreLabel = t(kind === "week" ? "更多周报" : "更多月报");

  function switchTab(event: KeyboardEvent<HTMLDivElement>) {
    const key = event.key;
    if (key !== "ArrowLeft" && key !== "ArrowRight" && key !== "Home" && key !== "End") return;
    event.preventDefault();
    const next = key === "Home" ? "week" : key === "End" ? "month" : kind === "week" ? "month" : "week";
    setKind(next);
    event.currentTarget.querySelector<HTMLButtonElement>(`[data-period="${next}"]`)?.focus();
  }

  return <StudyReport kind={kind} ready={ready && now > 0} report={report} id="weekly-report"
    tabPanel={{ id: `${id}-panel`, labelId: `${id}-${kind}` }} actions={<div className="flex w-full items-center gap-2">
      <div role="tablist" aria-label={t("报告类型")} onKeyDown={switchTab} className="grid min-w-0 flex-1 grid-cols-2 gap-1 rounded-xl bg-slate-50 p-1">
        {([["week", "周报"], ["month", "月报"]] as const).map(([value, label]) =>
          <button key={value} id={`${id}-${value}`} data-period={value} type="button" role="tab" aria-selected={kind === value}
            aria-controls={`${id}-panel`} tabIndex={kind === value ? 0 : -1} onClick={() => setKind(value)}
            className="min-h-10 rounded-lg px-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-500 aria-selected:bg-indigo-600 aria-selected:text-white">{t(label)}</button>)}
      </div>
      <Link href={`/history/reports?period=${kind}`} aria-label={moreLabel} title={moreLabel}
        className="inline-grid size-11 shrink-0 place-items-center rounded-xl border border-slate-200 text-indigo-600 hover:border-indigo-200 hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500">
        <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12h15m-6-6 6 6-6 6" /></svg>
      </Link>
    </div>} />;
}

export function StudyReport({ kind, ready, report, id, tabPanel, actions }: {
  kind: StudyPeriod;
  ready: boolean;
  report: StudyPeriodReport;
  id?: string;
  tabPanel?: { id: string; labelId: string };
  actions?: ReactNode;
}) {
  const { t, locale } = useI18n();
  const [selectedDate, setSelectedDate] = useState<number | null>(null);
  const { start, end, metrics } = report;
  const weekly = kind === "week";
  const title = t(weekly ? "学习周报" : "学习月报");
  const { format } = new Intl.DateTimeFormat(locale === "zh" ? "zh-CN" : locale, { timeZone: "Asia/Tokyo", year: "numeric", month: "numeric", day: "numeric" });
  const weekday = new Intl.DateTimeFormat(locale === "zh" ? "zh-CN" : locale, { timeZone: "Asia/Tokyo", weekday: "short" });
  const weak = metrics.categories.filter(item => item.answered >= 3 && item.accuracy < 80).sort((a, b) => a.accuracy - b.accuracy);
  const scale = Math.max(1, ...metrics.days.map(day => day.answered));
  const selectedDay = metrics.days.find(day => day.date === selectedDate);
  const dayLabel = (day: typeof metrics.days[number]) => t("{0} · 答对 {1} 题，答错 {2} 题", { 0: format(day.date), 1: day.correct, 2: day.answered - day.correct });
  const monthOffset = (new Date(jstDay(start)).getUTCDay() + 6) % 7;

  return <section id={id} aria-label={title} className="scroll-mt-5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
    <header>
      <h2 className={tabPanel ? "sr-only" : "font-bold"}>{title}</h2>
      {actions}
    </header>
    <div id={tabPanel?.id} role={tabPanel ? "tabpanel" : undefined} aria-labelledby={tabPanel?.labelId}>
      <p className="mt-2 text-xs tabular-nums text-slate-500">{ready ? `${format(start)} – ${format(end)}` : "—"}</p>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">{[
        ["已提交作答", metrics.answered, "题"], ["作答正确率", metrics.accuracy, "%"], ["完成练习 / 考试", metrics.completed, "次"], ["学习天数", metrics.studyDays, "天"],
      ].map(([label, value, unit]) => <div key={label} className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">{t(label)}</p><p className="mt-2 text-xl font-bold tabular-nums text-slate-900">{ready ? value : "—"}<span className="ml-1 text-xs font-normal text-slate-500">{t(unit)}</span></p></div>)}</div>
      {ready && (metrics.answered ? <>
        <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <figure className="min-w-0 rounded-xl border border-slate-200 p-3">
            <figcaption className="text-sm font-semibold">{t("每日作答")}</figcaption>
            {!weekly && <div aria-hidden="true" className="mt-2 grid grid-cols-7 text-center text-[10px] text-slate-500">
              {Array.from({ length: 7 }, (_, index) => <span key={index}>{weekday.format(start + (index - monthOffset) * 86_400_000)}</span>)}
            </div>}
            <div className="mt-2 grid grid-cols-7 gap-0.5">
              {!weekly && Array.from({ length: monthOffset }, (_, index) => <span key={index} aria-hidden="true" />)}
              {metrics.days.map(day => <button data-feature="history.date" type="button" key={day.date} aria-label={day.date <= end ? dayLabel(day) : format(day.date)} aria-pressed={selectedDate === day.date}
                disabled={day.date > end} onClick={() => setSelectedDate(day.date)} className="flex min-w-0 flex-col items-center gap-1 rounded-lg px-0.5 py-1 text-xs hover:bg-slate-50 aria-pressed:bg-indigo-50 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-indigo-500">
                {weekly && <span aria-hidden="true" className="tabular-nums text-slate-600">{day.date <= end ? day.answered : "–"}</span>}
                <span aria-hidden="true" className={`flex w-full max-w-6 flex-col-reverse overflow-hidden rounded-t bg-slate-100 ${weekly ? "h-18" : "h-7"}`}>
                  <span className="bg-indigo-600" style={{ height: `${day.correct / scale * 100}%` }} />
                  <span className="bg-rose-400" style={{ height: `${(day.answered - day.correct) / scale * 100}%` }} />
                </span>
                <span aria-hidden="true" className="text-[10px] font-medium text-slate-600">{weekly ? weekday.format(day.date) : Number(jstDay(day.date).slice(-2))}</span>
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
      </> : <p className="mt-4 rounded-xl border border-dashed border-slate-200 p-4 text-sm leading-6 text-slate-500">{t("这段时间还没有已提交作答。")}</p>)}
      <div className="mt-3"><StudyTips label={t("统计说明")}>{t("新作答按提交时间统计，旧记录按完成或最近保存时间估算；未交卷考试不计入报告。")}</StudyTips></div>
    </div>
  </section>;
}
