"use client";

import LoadingSkeleton from "@/components/loading-skeleton";
import { useI18n } from "@/lib/i18n";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useStudyHistory } from "@/lib/study-store";
import { AttemptCard, StudyStats } from "@/components/study-dashboard";
import { StudyReportPreview } from "@/components/study-report";
import { useStudyClock } from "@/lib/use-study-clock";
import { StudyAnswerSheetDisclosure } from "./study-answer-sheet";

const twoColumnViewport = "(min-width: 48rem)";

function subscribeToViewport(listener: () => void) {
  const media = window.matchMedia(twoColumnViewport);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}

export default function StudyHistory() {
  const { t } = useI18n();
  const { data, ready, error } = useStudyHistory();
  const now = useStudyClock(data);
  const [filter, setFilter] = useState("all");
  const [openAnswerSheets, setOpenAnswerSheets] = useState<ReadonlySet<string>>(() => new Set());
  const twoColumns = useSyncExternalStore(subscribeToViewport, () => window.matchMedia(twoColumnViewport).matches, () => false);
  const attempts = [...data.attempts].filter(a => filter === "all" || filter === "active" && a.status !== "completed" || filter === "completed" && a.status === "completed" || a.mode === filter).sort((a, b) => b.updatedAt - a.updatedAt);
  const columns = twoColumns ? [attempts.filter((_, index) => index % 2 === 0), attempts.filter((_, index) => index % 2 === 1)] : [attempts];

  function setAnswerSheetOpen(attemptId: string, open: boolean) {
    setOpenAnswerSheets(previous => {
      if (previous.has(attemptId) === open) return previous;
      const next = new Set(previous);
      if (open) next.add(attemptId);
      else next.delete(attemptId);
      return next;
    });
  }

  return <main className="min-h-screen bg-slate-50 px-4 py-5 text-slate-900 sm:p-8"><div className="mx-auto max-w-5xl space-y-4 sm:space-y-6">
    <header className="sr-only lg:not-sr-only">
      <Link href="/" className="hidden text-sm font-semibold text-indigo-600 lg:inline">{t("← 首页")}</Link>
      <h1 className="text-2xl font-bold lg:mt-3">{t("学习记录")}</h1>
    </header>
    {error && <p role="alert" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">{t(error)}</p>}
    <StudyStats data={data} ready={ready && now > 0} now={now} />
    <StudyReportPreview data={data} ready={ready} now={now} kind="week" />
    <StudyReportPreview data={data} ready={ready} now={now} kind="month" />
    <nav aria-label={t("记录筛选")} className="flex flex-wrap gap-2">{[["all", "全部"], ["active", "未完成"], ["completed", "已完成"], ["practice", "练习"], ["exam", "考试"]].map(([value, label]) => <button key={value} aria-pressed={filter === value} onClick={() => setFilter(value)} className={`min-h-10 rounded-full px-4 text-sm font-semibold ${filter === value ? "bg-indigo-600 text-white" : "bg-white text-slate-600 border border-slate-200"}`}>{t(label)}</button>)}</nav>
    {!ready ? <LoadingSkeleton label="正在读取学习记录……" /> : attempts.length ? <div className="grid items-start gap-3 md:grid-cols-2">{columns.map((column, index) => (
      <div key={index} className="grid min-w-0 gap-3">
        {column.map(attempt => <AttemptCard key={attempt.id} attempt={attempt} showProgress>
          <StudyAnswerSheetDisclosure attempt={attempt} open={openAnswerSheets.has(attempt.id)} onOpenChange={open => setAnswerSheetOpen(attempt.id, open)} />
        </AttemptCard>)}
      </div>
    ))}</div> : <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center"><p className="text-slate-500">{t(data.attempts.length ? "暂时没有此类记录。" : "还没有学习记录，完成第一道题就能留下足迹。")}</p><Link href="/" className="mt-5 inline-block font-semibold text-indigo-600">{t("去选择练习 →")}</Link></section>}
  </div></main>;
}
