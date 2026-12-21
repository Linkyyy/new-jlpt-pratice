"use client";

import Link, { useStudyRouter, useV11 } from "@/components/v11-link";
import { useSearchParams } from "next/navigation";
import { useMemo, type FormEvent } from "react";
import LoadingSkeleton from "@/components/loading-skeleton";
import { StudyReport } from "@/components/study-report";
import { useI18n } from "@/lib/i18n";
import { getStudyReportPair, jstDay, parseStudyDate, type StudyPeriod } from "@/lib/study-insights";
import { useStudyHistory } from "@/lib/study-store";
import { useStudyClock } from "@/lib/use-study-clock";

const dateClass = "min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700";
const firstDate = "1970-01-01";

function reportHref(period: StudyPeriod, date?: number) {
  return `/history/reports?period=${period}${date === undefined ? "" : `&date=${jstDay(date)}`}`;
}

function PeriodStep({ href, label, previous = false }: { href?: string; label: string; previous?: boolean }) {
  const classes = "inline-flex min-h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-indigo-700 hover:border-indigo-200 hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 disabled:border-slate-100 disabled:bg-slate-50 disabled:text-slate-400";
  const arrow = <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={previous ? "order-first" : "order-last"}>
    <path d={previous ? "m15 5-7 7 7 7" : "m9 5 7 7-7 7"} />
  </svg>;
  const content = <>{label}{arrow}</>;
  return href ? <Link href={href} scroll={false} className={classes}>{content}</Link> : <button type="button" disabled className={classes}>{content}</button>;
}

export default function StudyReportArchive() {
  const { t } = useI18n();
  const modern = useV11();
  const router = useStudyRouter();
  const search = useSearchParams();
  const { data, ready, error } = useStudyHistory();
  const now = useStudyClock(data);
  const kind = search.get("period") === "month" ? "month" : "week";
  const weekly = kind === "week";
  const requestedDate = parseStudyDate(search.get("date"));
  const minimum = parseStudyDate(firstDate)!;
  const date = requestedDate === null || requestedDate < minimum ? now : Math.min(requestedDate, now);
  const { current: report, previous } = useMemo(() => getStudyReportPair(data, now, kind, date), [data, now, kind, date]);
  const dateValue = (time: number) => jstDay(time).slice(0, weekly ? 10 : 7);
  const fieldLabel = t(weekly ? "选择周内任一天" : "选择月份");
  const showPrevious = previous.nextStart > minimum;
  const showNext = report.nextStart <= now;

  function searchPeriod(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const field = event.currentTarget.elements.namedItem("date") as HTMLInputElement;
    const selected = parseStudyDate(weekly ? field.value : `${field.value}-01`);
    if (selected === null || selected < minimum || selected > now) {
      field.setCustomValidity(t("请选择有效的日期或月份。"));
      field.reportValidity();
      return;
    }
    router.push(reportHref(kind, selected), { scroll: false });
  }

  return <main className="min-h-screen bg-slate-50 px-4 py-5 text-slate-900 sm:p-8">
    <div className="mx-auto max-w-5xl space-y-4">
      {modern ? <header className="jl-library-heading">
        <h1>{t("学习报告查询")}</h1>
        <Link href="/history">{t("← 学习记录")}</Link>
      </header> : <header>
        <Link href="/history" className="inline-flex min-h-11 items-center text-sm font-semibold text-indigo-600 hover:underline">{t("← 学习记录")}</Link>
        <h1 className="sr-only">{t("学习报告查询")}</h1>
      </header>}
      {error && <p role="alert" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">{t(error)}</p>}
      {ready && now ? <>
        <section aria-label={t("报告时间范围")} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
          <nav aria-label={t("报告类型")} className="grid w-full grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
            {(["week", "month"] as const).map(value => <Link key={value} href={reportHref(value, date)} scroll={false} aria-current={kind === value ? "page" : undefined}
              className="inline-flex min-h-11 items-center justify-center rounded-lg px-2 text-center text-sm font-semibold text-slate-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-500 aria-[current=page]:bg-indigo-600 aria-[current=page]:text-white">
              {t(value === "week" ? "学习周报" : "学习月报")}
            </Link>)}
          </nav>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <form key={`${kind}-${dateValue(date)}`} onSubmit={searchPeriod} className="flex min-w-0 flex-wrap items-end gap-2">
              <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-slate-600">
                {fieldLabel}
                <input type={weekly ? "date" : "month"} name="date" required min={weekly ? firstDate : firstDate.slice(0, 7)} max={dateValue(now)}
                  placeholder={weekly ? "YYYY-MM-DD" : "YYYY-MM"} defaultValue={dateValue(date)} className={`${dateClass} min-w-0 max-w-full`}
                  onInput={event => event.currentTarget.setCustomValidity("")} />
              </label>
              <button className="min-h-11 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700">{t("查询")}</button>
            </form>
            <nav aria-label={t("切换报告期间")} className={modern ? "jl-period-steps" : "flex w-full gap-2 sm:w-auto"}>
              {modern && showNext && <Link href={reportHref(kind)} className={dateClass + " inline-flex items-center justify-center text-indigo-700"} scroll={false}>{t(weekly ? "本周" : "本月")}</Link>}
              <PeriodStep previous href={showPrevious ? reportHref(kind, Math.max(previous.start, minimum)) : undefined} label={t(weekly ? "上周" : "上月")} />
              <PeriodStep href={showNext ? reportHref(kind, report.nextStart) : undefined} label={t(weekly ? "下周" : "下月")} />
            </nav>
          </div>
        </section>
        <StudyReport kind={kind} ready report={report} />
      </> : <LoadingSkeleton label="正在读取学习记录……" />}
    </div>
  </main>;
}
