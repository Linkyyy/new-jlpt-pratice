"use client";

import { useI18n } from "@/lib/i18n";
import { translatePeriod } from "@/lib/i18n/translate";

import ScoreReport from "@/components/score-report";
import QuestionTypeReport from "@/components/question-type-report";
import { calculatePracticeScore } from "@/lib/practice-scoring";
import Link, { useV11 } from "@/components/v11-link";
import { ResultReview, ResultScore, type useResultView } from "../(study)/result-report";
import { Icon } from "../(study)/icons";
import QuestionOverview, { submittedQuestionStatus, type ResultFilter } from "./question-overview";
import { useState, type RefObject } from "react";
import { saveFavorites, useFavorites } from "@/lib/favorites-store";
import { plainQuestionText } from "@/data/grammar-answers";
import { optionLabel, type OptionId } from "@/data/practice-question";
import type { PracticePaper } from "@/data/practice-papers";
import { formatDuration } from "@/data/practice-modes";
import { collectionReturnHref } from "../favorites/review-selection";

export type SelectedAnswers = Partial<Record<string, OptionId>>;

interface SessionResultsProps {
  paper: PracticePaper;
  answers: SelectedAnswers;
  view: ReturnType<typeof useResultView>;
  saveError: string | null;
  headingRef: RefObject<HTMLHeadingElement | null>;
  onReview: (index: number) => void;
  onRestart: () => void;
  exam?: { elapsedSeconds: number; timedOut: boolean };
}

export default function SessionResults({ paper, answers, view, saveError, headingRef, onReview, onRestart, exam }: SessionResultsProps) {
  const { t } = useI18n();
  const modern = useV11();
  const { data, ready, error: storageError } = useFavorites();
  const [favoriteMessage, setFavoriteMessage] = useState("");
  const [favoriteError, setFavoriteError] = useState<string | null>(null);
  const wrongIds = paper.questions.filter((question) => question.correctOptionId !== null && answers[question.id] !== undefined && answers[question.id] !== question.correctOptionId).map((question) => question.id);
  const savedIds = new Set(data.entries.map(entry => entry.questionId));
  const unsavedWrong = wrongIds.filter(id => !savedIds.has(id));

  function favoriteWrongQuestions() {
    const result = saveFavorites(wrongIds);
    if (!result.ok) { setFavoriteError(result.error); return; }
    setFavoriteError(null);
    setFavoriteMessage(`已新增收藏 ${result.addedCount ?? 0} 道错题，已有收藏保持不变。`);
  }

  const result = calculatePracticeScore({ ...paper, fullPaper: paper.source !== "favorites" && paper.id.endsWith("-all") }, answers);
  const { total, correct, unanswered } = result;
  const wrong = total - correct - unanswered - result.pendingSubmitted;

  if (modern) {
    const collection = paper.source === "favorites";
    const period = translatePeriod(paper.periodLabel ?? `${paper.year} 原创版`, paper.source, t);
    const first = wrong ? paper.questions.findIndex(q => q.id === wrongIds[0])
      : unanswered ? paper.questions.findIndex(q => answers[q.id] === undefined) : 0;
    const saved = ready && !storageError && unsavedWrong.length === 0;
    const saveLabel = t(saved ? "错题已全部收藏" : "一键收藏错题（{0}）", {0: unsavedWrong.length});
    const save = wrong > 0 && <button type="button" className="jl-result-save" onClick={favoriteWrongQuestions}
      disabled={!ready || !!storageError || saved} aria-label={saveLabel}
      title={t("新收藏放入默认收藏夹，已收藏题目保留原有收藏夹。未作答题目不计入错题收藏。")}>
      <Icon name={saved ? "check" : "bookmark"} size={17}/>
      <span>{t(saved ? "已收藏" : "收藏错题")}</span>
    </button>;
    return <main className="jl-results" aria-labelledby="results-title">
      <header className="jl-results-top">
        <Link href={collection ? collectionReturnHref(paper.id) : "/"}>
          <Icon name="arrow"/><span>{t(collection ? "返回收藏题库" : "返回首页")}</span>
        </Link>
        <h1 id="results-title" ref={headingRef} tabIndex={-1}>
          <Icon name="check"/>{t(exam ? "考试已交卷" : "练习已完成")}
        </h1>
        <Link href="/history"><Icon name="chart" size={18}/><span>{t("学习记录")}</span></Link>
      </header>
      {saveError && <p role="alert">{t(saveError)} {t("当前作答尚未保存，请勿关闭页面。")}</p>}
      <div className="jl-results-layout">
        <ResultScore result={result} title={`${t(paper.level)} · ${period} · ${t(exam && paper.typeLabel === "整卷练习" ? "整卷考试" : paper.typeLabel)}`}
          source={t(paper.sourceLabel ?? "原创模拟题库")} excluded={paper.excludedCount} exam={exam}/>
        <ResultReview view={view} result={result} headerAction={save} analysis={result.gradedTotal > 0 &&
          <QuestionTypeReport paper={paper} answers={answers} onReview={onReview} />}>
          {filter => filter === "incorrect" || filter === "empty" || total <= 5
            ? <ReviewList paper={paper} answers={answers} filter={filter} onReview={onReview}/>
            : <QuestionOverview paper={paper} onSelect={onReview} label="逐题回顾" results resultFilter={filter}
              getStatus={question => submittedQuestionStatus(question.correctOptionId, answers[question.id])}/>}
        </ResultReview>
        <div className="jl-results-actions">
          <button data-feature="result.restart" type="button" onClick={onRestart}>
            <Icon name="back" size={18}/>{t(exam ? "重新考试" : collection ? "再练一遍" : "重新练习")}
          </button>
          <button data-feature="result.review" type="button" className="jl-result-primary" onClick={() => onReview(first)}>
            {t(wrong ? "回顾错题" : unanswered ? "回顾未答题" : "查看解析")} <Icon name="arrow" size={18}/>
          </button>
        </div>
      </div>
      {(favoriteError || storageError) && <p role="alert">{t(favoriteError ?? storageError)}</p>}
      {favoriteMessage && <p className="sr-only" role="status">{t(favoriteMessage)}</p>}
    </main>;
  }

  return (
    <section aria-labelledby="results-title" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
      <h1 ref={headingRef} tabIndex={-1} id="results-title" className="scroll-mt-6 text-2xl font-bold outline-none">{t(exam ? "考试已交卷" : "练习已完成")}</h1>
      <p className="mt-2 text-sm text-slate-500">{t(paper.level)} · {translatePeriod(paper.periodLabel ?? `${paper.year} 原创版`, paper.source, t)} · {t(paper.sourceLabel ?? "原创模拟题库")} · {t(paper.typeLabel)} · {t(exam ? "考试模式" : "练习模式")}</p>
      {exam && <p role="status" className="mt-4 rounded-xl bg-indigo-50 p-4 text-sm leading-6 text-indigo-800">{t(exam.timedOut ? "时间已到，已自动交卷。未作答题目按未得分计算。" : "已提交整份试卷，答案已锁定。")} {t("作答用时：{0}", { 0: formatDuration(exam.elapsedSeconds) })}</p>}
      <ScoreReport result={result} />
      <p className="mt-4 text-sm leading-6 text-slate-600">{t("答对 {0} 题，答错 {1} 题，未作答 {2} 题，共 {3} 题。", { 0: correct, 1: wrong, 2: unanswered, 3: total })}{result.pendingSubmitted > 0 && <> · {t("已作答但未计分 {0} 题", {0: result.pendingSubmitted})}</>}{result.gradedTotal > 0 && <> · {t("正确率")} {result.percent}%</>}</p>
      <QuestionTypeReport paper={paper} answers={answers} onReview={onReview} />
      <div className="mt-5">
        <button data-feature="result.save" type="button" onClick={favoriteWrongQuestions} disabled={!ready || storageError !== null || unsavedWrong.length === 0} className="min-h-11 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-50">{t(wrongIds.length === 0 ? "暂无错题可收藏" : unsavedWrong.length === 0 ? "错题已全部收藏" : `一键收藏错题（${unsavedWrong.length}）`)}</button>
        <p className="mt-2 text-xs leading-6 text-slate-500">{t("新收藏放入默认收藏夹，已收藏题目保留原有收藏夹。未作答题目不计入错题收藏。")}</p>
        <p role="status" className="mt-1 text-sm text-slate-600">{t(favoriteMessage)}</p>
        {(favoriteError || storageError) && <p role="alert" className="mt-1 text-sm text-rose-700">{t(favoriteError ?? storageError)}</p>}
      </div>
      <h2 className="mt-7 font-bold">{t("逐题回顾")}</h2>
      <p className="mt-2 text-xs leading-6 text-slate-500">{t("绿色为答对，红色为答错，灰色为未作答。点击题号查看答案与解析。")}</p>
      <QuestionOverview paper={paper} onSelect={onReview} label="逐题回顾" results getStatus={(question) => submittedQuestionStatus(question.correctOptionId, answers[question.id])} />
      <div className="mt-7 flex flex-col gap-3 sm:flex-row">
        <button data-feature="result.restart" type="button" onClick={onRestart} className="min-h-12 rounded-xl bg-indigo-600 px-6 py-3 font-semibold text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-600">{t(exam ? "重新考试" : paper.source === "favorites" ? "再练一遍" : "重新练习")}</button>
        <Link href={paper.source === "favorites" ? collectionReturnHref(paper.id) : "/"} className="min-h-12 rounded-xl border border-slate-300 bg-white px-5 py-3 text-center text-sm font-semibold text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-600">{t(paper.source === "favorites" ? "返回收藏题库" : "选择其他练习")}</Link>
        <Link href="/history" className="min-h-12 rounded-xl px-5 py-3 text-center text-sm font-semibold text-indigo-600 hover:bg-indigo-50">{t("查看学习记录")}</Link>
      </div>
    </section>
  );
}

function ReviewList({ paper, answers, filter, onReview }: Pick<SessionResultsProps, "paper" | "answers" | "onReview"> & {filter: ResultFilter}) {
  const { t } = useI18n();
  return <nav className="jl-review-list" aria-label={t("逐题回顾")}>
    {paper.questions.map((question, index) => {
      const selected = answers[question.id];
      const status = submittedQuestionStatus(question.correctOptionId, selected);
      if (filter !== "all" && status !== filter) return null;
      const prompt = plainQuestionText(question.prompt, question.richText).slice(0, 140);
      return <button data-feature="result.review" key={question.id} type="button" onClick={() => onReview(index)}>
        <b data-tone={status}>{index + 1}</b>
        <span>
          <strong lang={prompt ? "ja" : undefined}>{prompt || t("第 {0} 题 · {1}", {0: index + 1, 1: t(question.category)})}</strong>
          <small>{t(question.category)}
            <span data-tone={status}>{selected ? t("你的选择：") + optionLabel(question, selected) : t("未作答")}</span>
            {question.correctOptionId && <span>{t("正确答案：")}{optionLabel(question, question.correctOptionId)}</span>}
          </small>
        </span>
        <Icon name="next" size={17}/>
      </button>;
    })}
  </nav>;
}
