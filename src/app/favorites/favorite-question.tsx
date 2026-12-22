"use client";

import LoadingSkeleton from "@/components/loading-skeleton";
import { useI18n } from "@/lib/i18n";

import Link, { useV11 } from "@/components/v11-link";
import { useState } from "react";
import QuestionActions from "@/components/question-actions";
import QuestionBody from "@/components/question-body";
import QuestionExplanation from "@/components/question-explanation";
import IntensiveListening from "@/components/intensive-listening";
import RichContent from "@/components/rich-content";
import { formatPeriod } from "@/data/bank-catalog";
import type { CatalogQuestion } from "@/data/practice-papers";
import type { CollectionView } from "./review-selection";

export function favoriteTitle(item: CatalogQuestion) {
  const q = item.question, number = q.sourceQuestionNumber ?? q.id.match(/(\d+)$/)?.[1];
  return `${q.level} · ${formatPeriod(item.year)} · ${q.category}${number != null ? ` · ${q.sourceQuestionNumber != null ? "原题号" : "题号"} ${number}` : ""}`;
}

interface FavoriteQuestionProps {
  questionId: string;
  item?: CatalogQuestion;
  folderName: string;
  loading: boolean;
  onOpen?: () => void;
  current: boolean;
  onBack: () => void;
  collectionView: CollectionView;
  wrongCount?: number;
}

export default function FavoriteQuestion({ questionId, item, folderName, loading, onOpen, current, onBack, collectionView, wrongCount }: FavoriteQuestionProps) {
  const { t } = useI18n();
  const modern = useV11();
  const [showExplanation, setShowExplanation] = useState(false);
  const q = item?.question;
  const preview = Boolean(onOpen);
  const lookup = !preview && showExplanation;
  const explanation = q && <>
    <p className="text-sm font-semibold">{t("正确答案：")}{q.correctOptionId === null ? t("待补充") : q.options.find(option => option.id === q.correctOptionId)?.label ?? q.correctOptionId}</p>
    <QuestionExplanation question={q} lookup={lookup} />
  </>;
  return <article data-question-id={questionId} data-ja-lookup-disabled={preview || undefined} className="favorite-question relative rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
    <header>
      <div className="mb-2 flex items-center justify-between gap-2">
        {onOpen ? <button data-feature="collection.detail" type="button" data-open-question aria-current={current || undefined} onClick={onOpen}
          className="min-h-11 text-sm font-semibold text-indigo-600">{t("查看详情 →")}</button>
          : <button data-feature="collection.favorites" type="button" onClick={onBack} className="min-h-11 text-sm font-semibold text-indigo-600">{t("← 返回一览")}</button>}
        <QuestionActions questionId={questionId} question={q} />
      </div>
      <h2 tabIndex={-1} className="favorite-detail-title text-sm font-semibold leading-6 text-slate-700 outline-none">{t(item ? favoriteTitle(item) : loading ? "正在读取收藏题目" : "收藏的题目暂不可用")}</h2>
      <p className="mt-1 text-xs leading-5 wrap-anywhere text-slate-400">{folderName}{modern && !folderName && item ? t(item.source === "imported" ? "用户提供题库" : "原创模拟题库") : t(item && ` · ${item.source === "imported" ? "用户提供题库" : "原创模拟题库"}`)}</p>
      {wrongCount !== undefined && <p className="mt-2 text-xs text-rose-600">{t("答错 {count} 次", { count: wrongCount })}</p>}
    </header>
    {!q && loading ? <LoadingSkeleton label="正在读取收藏题目" variant="question" /> : !q ? <p className="mt-4 break-words text-sm leading-7 text-slate-500">{questionId}{t("。收藏记录已保留，可通过星标管理收藏。")}</p> : <>
      <QuestionBody question={q} withPen={false} lookup={lookup} reviewing={showExplanation}>
        <ol lang="ja" className="mt-4 grid gap-2">{q.options.map(option => <li key={option.id} data-correct={modern && showExplanation && option.id === q.correctOptionId || undefined} className="flex items-start gap-2 rounded-xl border border-slate-200 px-3 py-3"><span className="pt-0.5 text-sm font-semibold text-slate-500">{option.label ?? option.id}.</span><RichContent text={option.text} html={q.richText} lookup={lookup} inkPart={`option-${option.id}`} className="question-text flex-1" />{modern && showExplanation && option.id === q.correctOptionId && <span className="jl-right-option">{t("正确答案")}</span>}</li>)}</ol>
        {showExplanation && q.category === "听力" && <IntensiveListening />}
        <details open={showExplanation} onToggle={event => {
          const panel = event.currentTarget;
          setShowExplanation(panel.open);
          if (modern && panel.open && window.matchMedia("(max-width: 1023px)").matches &&
            panel.getBoundingClientRect().top > window.innerHeight / 2) {
            panel.scrollIntoView({ block: "start", behavior: "instant" });
          }
        }} className="mt-4 rounded-xl bg-slate-50 p-4"><summary data-feature="practice.explanation" className="cursor-pointer text-sm font-semibold text-indigo-700">{t("查看答案与解析")}</summary><div className="mt-3">{explanation}</div></details>
      </QuestionBody>
      <div className="mt-4 flex flex-wrap items-center gap-4"><Link href={`/favorites/practice?${new URLSearchParams({ view: collectionView, question: q.id, ...(collectionView !== "favorites" ? { fresh: "1" } : {}) })}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-indigo-600">{t("练习本题 →")}</Link></div>
    </>}
  </article>;
}
