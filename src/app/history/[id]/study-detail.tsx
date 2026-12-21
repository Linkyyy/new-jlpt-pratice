"use client";

import LoadingSkeleton from "@/components/loading-skeleton";
import { useI18n } from "@/lib/i18n";

import ScoreReport from "@/components/score-report";
import { ResultReview, ResultScore, useResultView } from "../../(study)/result-report";
import { Icon } from "../../(study)/icons";
import { StudyDetailSkeleton } from "../../(study)/history/history-skeleton";
import Link, { useV11 } from "@/components/v11-link";
import { studyAttemptUrl, studyModeLabel, studyProgress, studyScore, useStudyHistory } from "@/lib/study-store";
import { attemptTitle, studyDate } from "@/components/study-dashboard";
import StudyAnswerSheet from "../study-answer-sheet";
import ProgressCard from "./progress-card";

export default function StudyDetail({ id }: { id: string }) {
  const modern = useV11();
  const view = useResultView();
  const { t, locale } = useI18n();
  const { data, ready, error } = useStudyHistory();
  const attempt = data.attempts.find(a => a.id === id);
  if (!ready) return modern ? <StudyDetailSkeleton /> : <LoadingSkeleton label="正在读取作答记录……" fullPage />;
  if (!attempt) return <main className="p-8"><p role="alert">{t(error ?? "当前浏览器没有这份记录。")}</p><Link href="/history" className="mt-5 inline-block text-indigo-600">{t("返回学习记录")}</Link></main>;
  const score = studyScore(attempt), completed = attempt.status === "completed";
  if (modern) {
    const progress = completed ? undefined : studyProgress(attempt);
    const action = completed ? "查看题目与解析" : attempt.status === "ready" ? "准备开始考试" : "继续作答";
    const exam = attempt.mode === "exam";
    const title = attemptTitle(exam && attempt.type === "all" ? { ...attempt, typeLabel: "整卷考试" } : attempt, t);
    return <main className="jl-results" aria-labelledby="results-title">
      <header className="jl-results-top">
        <Link href="/history"><Icon name="arrow"/><span>{t("返回学习记录")}</span></Link>
        <h1 id="results-title">{t(completed ? "成绩报告" : "作答详情")}</h1>
        <time>{studyDate(attempt.completedAt ?? attempt.updatedAt, locale)}</time>
      </header>
      <div className="jl-results-layout">
        {progress
          ? <ProgressCard title={title} attempt={attempt} progress={progress} score={score}/>
          : <ResultScore result={score} title={title} exam={exam ? attempt : undefined}/>}
        <div className="jl-results-actions">
          <Link className="jl-result-primary" href={studyAttemptUrl(attempt)}>{t(action)} <Icon name="arrow" size={18}/></Link>
        </div>
        <ResultReview view={view} result={score} progress={progress} headerAction={progress &&
          <span className="jl-progress-badge">{t(studyModeLabel(attempt))} · {t(attempt.status === "ready" ? "待开始" : "未完成")}</span>}>
          {filter => <StudyAnswerSheet key={attempt.id} attempt={attempt} resultFilter={filter}/>}
        </ResultReview>
      </div>
    </main>;
  }
  return <main className="min-h-screen bg-slate-50 px-4 py-6 text-slate-900 sm:p-8"><div className="mx-auto max-w-3xl">
    <div><Link href="/history" className="text-sm font-semibold text-indigo-600">{t("← 学习记录")}</Link></div>
    <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-8"><h1 className="text-xl font-bold">{attemptTitle(attempt, t)}</h1><p className="mt-2 text-sm text-slate-500">{studyDate(attempt.createdAt, locale)} · {t(studyModeLabel(attempt))} · {t(completed ? "已完成" : "未完成")}{t(attempt.timedOut ? " · 到时交卷" : "")}</p>
      {completed ? <><ScoreReport result={score} compactTips /><p className="mt-3 text-sm leading-6 text-slate-600">{t("答对 {0} 题，答错 {1} 题，未作答 {2} 题，共 {3} 题。", { 0: score.correct, 1: score.wrong, 2: score.unanswered, 3: score.total })}{score.pendingSubmitted > 0 && <> · {t("已作答但未计分 {0} 题", {0: score.pendingSubmitted})}</>}{score.gradedTotal > 0 && <> · {t("正确率")} {score.percent}%</>}</p></> : <p className="mt-6 text-slate-600">{t("已")}{t(attempt.mode === "exam" ? "选择" : "提交")} {attempt.mode === "exam" ? Object.keys(attempt.answers).length : score.answered} / {score.total} {t("题")}{t(attempt.mode === "exam" && attempt.deadline ? "，离开期间仍计时。" : "")}</p>}
      <Link href={studyAttemptUrl(attempt)} className="mt-6 inline-flex min-h-12 items-center rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white">{t(completed ? "查看题目与解析" : "继续作答")} →</Link>
    </section>
    <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-8" aria-label={t("逐题作答记录")}>
      <h2 className="font-bold">{t("作答足迹")}</h2>
      <StudyAnswerSheet key={attempt.id} attempt={attempt} />
    </section>
  </div></main>;
}
