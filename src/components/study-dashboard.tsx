"use client";

import Link, { useV11 } from "@/components/v11-link";
import { LibraryIcon } from "@/components/library-art";
import { useI18n } from "@/lib/i18n";
import { translatePeriod } from "@/lib/i18n/translate";

import type { ReactNode } from "react";
import type { Locale } from "@/lib/display-preferences";
import { jstDay } from "@/lib/study-insights";
import { studyAttemptUrl, studyModeLabel, studyScore, studySummary, type StudyAttempt, type StudyData } from "@/lib/study-store";

export const studyCard = "rounded-2xl border border-slate-200 bg-white p-5 sm:p-6";
export function attemptTitle(attempt: StudyAttempt, t: (text: string) => string = text => text) {
  const period = translatePeriod(attempt.periodLabel, attempt.source, t);
  return `${t(attempt.level)} · ${period} · ${t(attempt.typeLabel)}`;
}
export function studyDate(time: number, locale: Locale = "zh") { return new Intl.DateTimeFormat(locale === "zh" ? "zh-CN" : locale, { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(time); }
export function AttemptCard({ attempt, showProgress = false, children }: { attempt: StudyAttempt; showProgress?: boolean; children?: ReactNode }) {
  const { t, locale } = useI18n();
  const score = studyScore(attempt), completed = attempt.status === "completed";
  const chosen = Object.keys(attempt.answers).length;
  const scored = completed && !score.pendingAnswers && score.maxScore > 0;
  const progressValue = scored ? score.score : attempt.mode === "exam" && !completed ? chosen : score.answered;
  const progressMax = scored ? score.maxScore : score.total;
  return <article className="min-w-0 rounded-xl border border-slate-200 bg-white p-4">
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0 flex-1">
        <Link href={`/history/${encodeURIComponent(attempt.id)}`} className="block text-sm font-semibold leading-6 text-slate-900 hover:text-indigo-600">{attemptTitle(attempt, t)}</Link>
        <p className="mt-1 text-xs leading-5 text-slate-500">{studyDate(attempt.completedAt ?? attempt.updatedAt, locale)} · {t(studyModeLabel(attempt))} · {t(completed ? score.pendingAnswers ? `已提交 ${score.answered}/${score.total} 题` : `答对 ${score.correct}/${score.total} 题` : attempt.status === "ready" ? "待开始" : `已${attempt.mode === "exam" ? "选择" : "提交"} ${attempt.mode === "exam" ? chosen : score.answered}/${score.total} 题`)}</p>
      </div>
      <div className="shrink-0 text-right">
        {completed && (score.pendingAnswers ? <p className="text-xs font-semibold text-slate-500">{t(score.gradedTotal > 0 ? "部分题目未计分" : "未计分")}</p> : <p className="text-lg font-bold tabular-nums text-indigo-600">{score.score}<span className="ml-0.5 text-sm font-normal">/ {score.maxScore}</span></p>)}
        <div className="flex items-center justify-end gap-2"><Link href={studyAttemptUrl(attempt)} className="inline-flex min-h-9 items-center text-sm font-semibold text-indigo-600 hover:underline">{t(completed ? "复习 →" : "继续 →")}</Link></div>
      </div>
    </div>
    {showProgress && progressMax > 0 && <progress aria-label={t(scored ? "练习估分" : "作答进度")} value={progressValue} max={progressMax}
      className="mt-3 block h-1.5 w-full overflow-hidden rounded-full bg-slate-200 [&::-moz-progress-bar]:bg-indigo-500 [&::-webkit-progress-bar]:bg-slate-200 [&::-webkit-progress-value]:bg-indigo-500" />}
    {children}
  </article>;
}
export function StudyStats({ data, ready, now }: { data: StudyData; ready: boolean; now: number }) {
  const { t, locale } = useI18n();
  const modern = useV11();
  const number = new Intl.NumberFormat(locale === "zh" ? "zh-CN" : locale);
  const summary = studySummary(data, now);
  const exams = data.attempts.filter(attempt => attempt.status === "completed" && attempt.mode === "exam").length;
  const activeDays = new Set(data.activityDays);
  const activity = Array.from({ length: 7 }, (_, index) => jstDay(now - (6 - index) * 86_400_000));
  const correctShare = summary.unique ? summary.mastered / summary.unique * 100 : 0;
  const examShare = summary.completed ? exams / summary.completed * 100 : 0;
  const bar = "flex h-2.5 w-full overflow-hidden rounded-full bg-slate-200";
  const caption = "mt-2 text-xs leading-5 text-slate-500";
  const stats = [
    { label: "已练题目", value: summary.unique, unit: "题", graphic: <>
      <div className={bar} aria-hidden="true"><span className="bg-indigo-600" style={{ width: `${correctShare}%` }} /></div>
      <p className={caption}>{t("曾答对 {0} 题", { 0: summary.mastered })}</p>
    </> },
    { label: "完成练习 / 考试", value: summary.completed, unit: "次", graphic: <>
      <div className={bar} aria-hidden="true">{summary.completed > 0 && <div className="flex w-full justify-end bg-indigo-200"><div className="h-full bg-indigo-600" style={{ width: `${examShare}%` }} /></div>}</div>
      <p className={caption}>{t("练习 {0} · 考试 {1}", { 0: summary.completed - exams, 1: exams })}</p>
    </> },
    { label: "作答正确率", value: summary.accuracy, unit: "%", graphic: <div className="flex items-center gap-2">
      <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full" style={{ background: `conic-gradient(var(--accent-solid) ${summary.accuracy}%, var(--line) 0)` }}><span className="size-5 rounded-full bg-white" /></span>
      <span className="text-xs leading-5 text-slate-500">{t("答对 {0}/{1} 题", { 0: summary.correct, 1: summary.answered })}</span>
    </div> },
    { label: "连续学习", value: summary.streak, unit: "天", graphic: <>
      <div aria-hidden="true" className="grid grid-cols-7 gap-1">{activity.map(date => <span key={date} title={date} className={`h-2.5 rounded ${activeDays.has(date) ? "bg-indigo-600" : "bg-slate-200"}`} />)}</div>
      <p className={caption}>{t("近 7 天学习 {0} 天", { 0: activity.filter(date => activeDays.has(date)).length })}</p>
    </> },
  ];
  const icons = ["paper", "completed", "target", "streak"] as const;
  return <section aria-label={t("学习概况")} className={modern ? "jl-stat-grid" : "grid grid-cols-2 gap-3 sm:grid-cols-4"}>
    {stats.map(({ label, value, unit, graphic }, index) => <div key={label} className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3 sm:p-5">
      <p className="text-xs text-slate-500 sm:text-sm">{t(label)}{modern && <LibraryIcon symbol={icons[index]} />}</p>
      <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">{ready ? number.format(value) : "—"}<span className="ml-1.5 text-xs font-normal text-slate-500">{t(unit)}</span></p>
      {ready && <div className="mt-3">{graphic}</div>}
    </div>)}
  </section>;
}
