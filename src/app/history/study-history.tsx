"use client";

import Link, { useV11 } from "@/components/v11-link";
import { LibraryArt, LibraryIcon } from "@/components/library-art";
import { levels } from "@/data/practice-question";
import LoadingSkeleton from "@/components/loading-skeleton";
import { useI18n } from "@/lib/i18n";

import { useState, useSyncExternalStore } from "react";
import { useStudyHistory } from "@/lib/study-store";
import { AttemptCard, StudyStats } from "@/components/study-dashboard";
import { StudyReportPreview } from "@/components/study-report";
import { useStudyClock } from "@/lib/use-study-clock";
import HistorySkeleton from "../(study)/history/history-skeleton";
import { StudyAnswerSheetDisclosure } from "./study-answer-sheet";

const twoColumnViewport = "(min-width: 48rem)";

function subscribeToViewport(listener: () => void) {
  const media = window.matchMedia(twoColumnViewport);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}

export default function StudyHistory() {
  const { t } = useI18n();
  const modern = useV11();
  const [level, setLevel] = useState("all");
  const [showRecent, setShowRecent] = useState(false);
  const { data, ready, error } = useStudyHistory();
  const now = useStudyClock(data);
  const [filter, setFilter] = useState("all");
  const [openAnswerSheets, setOpenAnswerSheets] = useState<ReadonlySet<string>>(() => new Set());
  const twoColumns = useSyncExternalStore(subscribeToViewport, () => window.matchMedia(twoColumnViewport).matches, () => false);
  const attempts = [...data.attempts].filter(a => (!modern || level === "all" || a.level === level) && (filter === "all" || filter === "active" && a.status !== "completed" || filter === "completed" && a.status === "completed" || a.mode === filter)).sort((a, b) => b.updatedAt - a.updatedAt);
  const columns = twoColumns && !modern ? [attempts.filter((_, index) => index % 2 === 0), attempts.filter((_, index) => index % 2 === 1)] : [attempts];

  function switchTab(recent: boolean) {
    setShowRecent(recent);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function setAnswerSheetOpen(attemptId: string, open: boolean) {
    setOpenAnswerSheets(previous => {
      if (previous.has(attemptId) === open) return previous;
      const next = new Set(previous);
      if (open) next.add(attemptId);
      else next.delete(attemptId);
      return next;
    });
  }

  const loading = modern && (!ready || !now);
  const feed = <>
    {modern && <div className="jl-history-toolbar">
      <h2><LibraryIcon symbol="paper" />{t("最近作答")} <span aria-live="polite">{attempts.length}</span></h2>
      <select aria-label={t("筛选等级")} value={level} onChange={event => setLevel(event.target.value)}>
        <option value="all">{t("全部等级")}</option>
        {levels.map(item => <option key={item}>{item}</option>)}
        {data.attempts.some(item => item.level === "混合") && <option value="混合">{t("混合")}</option>}
      </select>
    </div>}
    <nav aria-label={t("记录筛选")} className="flex flex-wrap gap-2">{[["all", "全部"], ["active", "未完成"], ["completed", "已完成"], ["practice", "练习"], ["exam", "考试"]].map(([value, label]) => <button data-feature="history.filter" key={value} aria-pressed={filter === value} onClick={() => setFilter(value)} className={`min-h-10 rounded-full px-4 text-sm font-semibold ${filter === value ? "bg-indigo-600 text-white" : "bg-white text-slate-600 border border-slate-200"}`}>{t(label)}</button>)}</nav>
    {!ready ? <LoadingSkeleton label="正在读取学习记录……" /> : attempts.length ? <div key={modern ? `${level}-${filter}` : undefined} className={modern ? "jl-history-cards" : "grid items-start gap-3 md:grid-cols-2"}>{columns.map((column, index) => (
      <div key={index} className="grid min-w-0 gap-3">
        {column.map(attempt => <AttemptCard key={attempt.id} attempt={attempt} showProgress>
          <StudyAnswerSheetDisclosure attempt={attempt} open={openAnswerSheets.has(attempt.id)} onOpenChange={open => setAnswerSheetOpen(attempt.id, open)} />
        </AttemptCard>)}
      </div>
    ))}</div> : <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center"><p className="text-slate-500">{t(data.attempts.length ? "暂时没有此类记录。" : "还没有学习记录，完成第一道题就能留下足迹。")}</p>{modern && data.attempts.length ? <button type="button" className="jl-clear-filter" onClick={() => { setLevel("all"); setFilter("all"); }}>{t("清除筛选")}</button> : <Link href="/" className="mt-5 inline-block font-semibold text-indigo-600">{t("去选择练习 →")}</Link>}</section>}
  </>;
  const report = <StudyReportPreview data={data} ready={ready} now={now} />;

  return <main className="min-h-screen bg-slate-50 px-4 py-5 text-slate-900 sm:p-8"><div className={modern ? "jl-history" : "mx-auto max-w-5xl space-y-4 sm:space-y-6"} data-recent={modern && showRecent || undefined}>
    {modern ? <header className="jl-library-heading">
      <h1>{t("学习记录")}</h1>
      <Link href="/history/reports"><LibraryIcon symbol="calendar" />{t("学习报告查询")}</Link>
    </header> : <header className="sr-only lg:not-sr-only">
      <Link href="/" className="hidden text-sm font-semibold text-indigo-600 lg:inline">{t("← 首页")}</Link>
      <h1 className="text-2xl font-bold lg:mt-3">{t("学习记录")}</h1>
    </header>}
    {error && <p role="alert" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">{t(error)}</p>}
    {modern && !loading && data.attempts.length > 0 &&
      <nav className="jl-history-switch" aria-label={t("学习记录")}>
        <button data-feature="history.overview" type="button" aria-pressed={!showRecent} onClick={() => switchTab(false)}><LibraryIcon symbol="stats" />{t("学习概况")}</button>
        <button data-feature="history.recent" type="button" aria-pressed={showRecent} onClick={() => switchTab(true)}><LibraryIcon symbol="paper" />{t("最近作答")}</button>
      </nav>}
    {!loading && (!modern || data.attempts.length > 0 || data.activityDays.length > 0) &&
      <StudyStats data={data} ready={ready && now > 0} now={now} />}
    {!modern ? <>{report}{feed}</> : loading ? <HistorySkeleton /> :
      data.attempts.length ? <div className="jl-history-workspace">
        {report}
        <section className="jl-history-feed">{feed}</section>
      </div> : <section className="jl-library-empty">
        <LibraryArt />
        <p>{t("还没有学习记录，完成第一道题就能留下足迹。")}</p>
        <Link href="/">{t("去选择练习 →")}</Link>
      </section>}
  </div></main>;
}
