"use client";

import { useRef, useState, type ReactNode } from "react";
import { formatDuration } from "@/data/practice-modes";
import { useI18n } from "@/lib/i18n";
import type { PracticeScoreResult } from "@/lib/practice-scoring";
import type { StudyProgress } from "@/lib/study-store";
import type { ResultFilter } from "../practice/question-overview";
import { Icon } from "./icons";

type ScoreProps = {
  result: PracticeScoreResult;
  title: string;
  source?: string;
  excluded?: number;
  exam?: { elapsedSeconds: number; timedOut: boolean };
};

function resultDuration(seconds: number) {
  if (seconds < 3600) return formatDuration(seconds);
  return Math.floor(seconds / 3600) + ":" + formatDuration(seconds % 3600);
}

export function ResultMetrics({ items }: { items: readonly (readonly [string, string, string | number])[] }) {
  const { t } = useI18n();
  return <dl className="jl-score-metrics" data-count={items.length}>
    {items.map(([tone, label, value]) => <div key={tone} data-tone={tone}>
      <dt>{t(label)}</dt><dd>{value}</dd>
    </div>)}
  </dl>;
}

export function ResultScore({ result, title, source, excluded, exam }: ScoreProps) {
  const { t } = useI18n();
  const info = useRef<HTMLDialogElement>(null);
  const { correct, unanswered, total, pendingSubmitted, gradedTotal, pendingAnswers } = result;
  const wrong = total - correct - unanswered - pendingSubmitted;
  const metrics = [
    ["accuracy", "正确率", gradedTotal ? result.percent + "%" : "—"],
    ["correct", "答对", correct],
    ["incorrect", "答错", wrong],
    ["empty", "未答", unanswered],
  ] as const;

  return <section className="jl-score" aria-label={t("成绩报告")}>
    <div className="jl-score-sky">
      <h2>{title}</h2>
      <button data-feature="result.estimate" type="button" aria-label={t("估分说明")} aria-haspopup="dialog" onClick={() => info.current?.showModal()}>
        {t("练习估分")} <Icon name="help" size={16} />
      </button>
      {pendingAnswers > 0
        ? <strong className="jl-score-pending">{t(gradedTotal ? "部分题目未计分" : "未计分")}</strong>
        : <p aria-label={t("得分 {0}/{1}", { 0: result.score, 1: result.maxScore })}>
          <strong>{result.score}</strong><span>/ {result.maxScore}</span>
        </p>}
    </div>
    <ResultMetrics items={metrics}/>
    {exam && <div className="jl-score-time" role="status">
      <span><Icon name="time" size={17}/>{t("作答用时：{0}", { 0: resultDuration(exam.elapsedSeconds) })}</span>
      {!exam.timedOut && <span>{t("答案已锁定")}</span>}
    </div>}
    {exam?.timedOut && <p className="jl-score-notice" role="status">{t("时间已到，已自动交卷。未作答题目按未得分计算。")}</p>}
    {pendingAnswers > 0 && <p className="jl-score-notice">{gradedTotal
      ? t("本次共 {1} 题，其中 {0} 题计分，答对 {2} 题。", {0: gradedTotal, 1: total, 2: correct})
      : t("这次作答未计分。点击题号可查看原文和解析。")}</p>}
    {result.sections.length > 1 && <div className="jl-score-sections" role="group" aria-label={t("分项估分")}>
      <h3><Icon name="chart" size={19}/>{t("分项估分")}</h3>
      {result.sections.map(section => {
        const scored = section.available && !section.pendingAnswers;
        return <div key={section.id} className="jl-score-row">
          <div>
            <span>{t(section.label === "语言知识（词汇·语法）" ? "词汇与语法" : section.label)}</span>
            <strong>{scored ? section.score : "—"} <small>/ {section.maxScore}</small></strong>
          </div>
          {scored
            ? <progress aria-label={t(section.label)} value={section.score} max={section.maxScore}/>
            : <small>{t(!section.available ? "本卷未覆盖" : section.pendingAnswers === section.total ? "未计分" : "部分题目未计分")}</small>}
        </div>;
      })}
    </div>}
    {result.missingSections && <p className="jl-score-notice">{t("本卷缺少部分题型，未覆盖部分不补分；整卷仍按 180 分计，完成全部题型后再比较成绩。")}</p>}
    {!!excluded && <p className="jl-score-notice">{t(exam ? "{0} 题因资源缺失未计入本次考试。" : " {0} 题因资源缺失未计入本次练习。", {0: excluded})}</p>}
    <dialog ref={info} aria-labelledby="jl-score-info" data-centered className="jl-score-info mobile-drawer"
      onClick={event => { if (event.target === event.currentTarget) info.current?.close(); }}>
      <div>
        <header><h2 id="jl-score-info">{t("估分说明")}</h2>
          <button type="button" aria-label={t("关闭")} onClick={() => info.current?.close()}><Icon name="close"/></button>
        </header>
        <p>{t("本站将词汇、语法各按 30 分估算，阅读、听力各 60 分，按各题型答对比例计算，未作答不计分。JLPT 官方采用量尺评分，此处为练习估分，不代表官方成绩或合格判定。")}</p>
        {source && <p>{t("题目来源：{0}", {0: source})}</p>}
      </div>
    </dialog>
  </section>;
}

// Keep the selected filter when a learner opens an explanation and comes back.
export function useResultView() {
  const [filter, setFilter] = useState<ResultFilter>("all");
  const [showAnalysis, setShowAnalysis] = useState(false);
  return {filter, setFilter, showAnalysis, setShowAnalysis};
}

export function ResultReview({ result, progress, headerAction, analysis, view, children }: {
  progress?: StudyProgress;
  view: ReturnType<typeof useResultView>;
  result: PracticeScoreResult;
  headerAction?: ReactNode;
  analysis?: ReactNode;
  children: (filter: ResultFilter) => ReactNode;
}) {
  const { t } = useI18n();
  const { filter, setFilter, showAnalysis, setShowAnalysis } = view;
  const panel = useRef<HTMLElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  function switchView(next: ResultFilter | "analysis") {
    setShowAnalysis(next === "analysis");
    if (next !== "analysis") setFilter(next);
    scroll.current?.scrollTo(0, 0);
    // On phones the controls stick to the window while the list scrolls past.
    const section = panel.current;
    if (section && section.getBoundingClientRect().top < 0) section.scrollIntoView({block: "start"});
  }
  const { total, correct, unanswered, pendingSubmitted } = result;
  const title = t(progress ? "作答足迹" : "逐题回顾");
  const counts = progress?.mode === "exam" ? [
    ["all", "全部", total],
    ["answered", "已作答", progress.done],
    ["empty", "未答", progress.empty],
  ] as const : [
    ["all", "全部", total],
    ["incorrect", "答错", total - correct - unanswered - pendingSubmitted],
    ["draft", "待提交", progress?.draft ?? 0],
    ["empty", "未答", progress?.empty ?? unanswered],
    ["correct", "答对", correct],
    ["answered", "未计分", pendingSubmitted],
  ] as const;

  const blankPractice = progress?.mode === "practice" && progress.empty === total;
  const sections = progress?.sections ?? result.sections;
  return <section ref={panel} className="jl-result-review" data-long={(total > 50 && sections.length > 1) || undefined} aria-label={title}>
    <div className="jl-review-head">
      <header>
        {analysis ? <div className="jl-result-switch">
          <button data-feature="result.review" type="button" aria-pressed={!showAnalysis} onClick={() => switchView(filter)}>{t("逐题回顾")}</button>
          <button data-feature="result.analysis" type="button" aria-pressed={showAnalysis} onClick={() => switchView("analysis")}>{t("题型分析")}</button>
        </div> : <h2>{title}</h2>}
        {headerAction}
      </header>
      {blankPractice ? <p className="jl-result-hint">
        <Icon name="tools" size={16}/>{t("点击题号，即可从该题开始练习。")}
      </p> : !showAnalysis && <div className="jl-result-filters" role="group" aria-label={t("筛选")}>
        {counts.map(([key, label, count]) => count > 0 && <button type="button" key={key}
          data-tone={key} aria-pressed={filter === key} onClick={() => switchView(key)}>
          {t(label)}<strong>{count}</strong>
        </button>)}
      </div>}
    </div>
    <div ref={scroll} className="jl-result-scroll" key={showAnalysis ? "analysis" : "review"}>
      {showAnalysis ? analysis : children(filter)}
    </div>
  </section>;
}
