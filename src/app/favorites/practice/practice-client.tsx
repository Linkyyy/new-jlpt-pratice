"use client";

import LoadingSkeleton from "@/components/loading-skeleton";
import { useI18n } from "@/lib/i18n";

import { useEffect, useRef, useState } from "react";
import Link from "@/components/v11-link";
import { useSearchParams } from "next/navigation";
import { useFavorites } from "@/lib/favorites-store";
import type { CatalogQuestion, PracticePaper } from "@/data/practice-papers";
import { isCatalogQuestion, isRecord } from "@/data/question-validation";
import StudySession from "@/app/practice/study-session";
import { useStudyHistory } from "@/lib/study-store";
import { buildQuestionInsights, type QuestionInsight } from "@/lib/study-insights";
import { useStudyClock } from "@/lib/use-study-clock";
import { collectionEntries, collectionPracticeIds, collectionPracticeView, collectionView, type CollectionView } from "../review-selection";
import { collectionPracticeLimit, collectionPracticeOrder, collectionPracticeOrders, selectCollectionQuestions, type CollectionPracticeLimit, type CollectionPracticeOrder } from "../collection-practice";

interface Selection {
  category: string;
  level: string;
  view: CollectionView;
  order: CollectionPracticeOrder;
  limit: CollectionPracticeLimit;
  attemptId: string | null;
  requestedQuestionId: string | null;
}

export default function FavoritePracticeClient() {
  const params = useSearchParams();
  const { data, ready, error } = useFavorites();
  const history = useStudyHistory();
  const now = useStudyClock(history.data);
  if (!ready || !history.ready || !now) return <LoadingSkeleton label="正在读取收藏……" variant="question" fullPage />;
  const attemptId = params.get("attempt");
  const saved = history.data.attempts.find(a => a.id === attemptId && a.source === "favorites");
  if (attemptId && !saved) return <Feedback message={history.error ?? "找不到这次收藏题练习记录，请从学习记录重新选择。"} />;
  const view = saved ? collectionPracticeView(saved.paperId) : collectionView(params.get("view"));
  if (error && !saved) return <Feedback message={error} />;
  if (history.error && view !== "favorites" && !saved) return <Feedback message={history.error} />;

  const folderId = params.get("folder") ?? "all";
  const category = params.get("category") ?? "all";
  const level = params.get("level") ?? "all";
  const order = collectionPracticeOrder(view, params.get("order"));
  const limit = collectionPracticeLimit(order, params.get("limit"));
  const insights = saved ? new Map<string, QuestionInsight>() : buildQuestionInsights(history.data, now);
  const ids = saved ? saved.questions.map(q => q.id) :
    collectionPracticeIds(collectionEntries(data, insights, view, now), view, folderId, params.get("question") ?? undefined);
  const folderName = saved?.periodLabel ?? (view === "mistakes" ? "错题本" : view === "due" ? "待复习" : folderId === "all" ? "全部收藏夹" : data.folders.find(folder => folder.id === folderId)?.name ?? "所选收藏夹");
  const baseLabel = view === "mistakes" ? "错题练习" : view === "due" ? "间隔复习" : category === "all" ? "收藏题练习" : `${category}收藏练习`;
  const orderLabel = collectionPracticeOrders.find(item => item.value === order)!.label;
  const typeLabel = saved?.typeLabel ?? (params.has("order") ? `${baseLabel} · ${orderLabel}` : baseLabel);
  return <SelectedFavorites key={params.toString()} initialIds={ids} initialInsights={insights} folderName={folderName}
    paperId={saved?.paperId ?? `${view}-practice`} typeLabel={typeLabel} requestedQuestionId={saved ? params.get("question") : null}
    {...{ category, level, view, order, limit, attemptId }} />;
}

function Feedback({ message, retry }: { message: string; retry?: () => void }) {
  const { t } = useI18n();
  return <main className="min-h-screen bg-slate-50 p-6 text-slate-900"><section className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-6"><h1 className="text-xl font-bold">{t("收藏题练习")}</h1><p role="status" className="mt-4 leading-7 text-slate-600">{t(message)}</p><div className="mt-5 flex flex-wrap gap-4">{retry && <button type="button" onClick={retry} className="min-h-11 px-3 font-semibold text-indigo-600">{t("重新加载")}</button>}<Link href="/favorites" className="inline-flex min-h-11 items-center font-semibold text-indigo-600">{t("返回收藏题库")}</Link></div></section></main>;
}

function SelectedFavorites({ initialIds, initialInsights, folderName, category, level, attemptId, requestedQuestionId, view, order, limit, paperId, typeLabel }: Selection & {
  initialIds: readonly string[];
  initialInsights: ReadonlyMap<string, QuestionInsight>;
  folderName: string;
  paperId: string;
  typeLabel: string;
}) {
  // Snapshot the selected IDs so editing a favorite never changes a running exercise.
  const [{ ids, insights }] = useState({ ids: initialIds, insights: initialInsights });
  const [label] = useState(folderName);
  const seed = useRef("");
  const [state, setState] = useState<{ paper?: PracticePaper; message?: string }>({});
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      if (ids.length === 0) { setState({ message: view === "favorites" ? "当前选择下没有收藏题目，请先收藏题目或调整筛选。" : "当前选择下没有可复习的题目，请返回调整筛选。" }); return; }
      if (!attemptId && order === "random" && !seed.current) seed.current = globalThis.crypto?.randomUUID?.() ?? String(Math.random());
      try {
        const catalog = new Map<string, CatalogQuestion>();
        for (let offset = 0; offset < ids.length; offset += 100) {
          const response = await fetch("/api/practice/favorites", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: ids.slice(offset, offset + 100) }), signal: controller.signal });
          if (response.status === 401) { setState({ message: "暗号验证已失效，请刷新页面重新输入暗号。" }); return; }
          if (!response.ok) throw new Error("Loading failed");
          const body: unknown = await response.json();
          if (!isRecord(body) || !Array.isArray(body.questions) || !body.questions.every(isCatalogQuestion)) throw new Error("Invalid question data");
          for (const item of body.questions) catalog.set(item.question.id, item);
        }
        if (controller.signal.aborted) return;
        const pool = ids.flatMap(id => {
          const question = catalog.get(id)?.question;
          return question && (attemptId || (category === "all" || question.category === category) && (level === "all" || question.level === level)) ? [question] : [];
        });
        if (!pool.length) { setState({ message: "当前选择下没有可复习的题目，请返回调整筛选。" }); return; }
        const questions = attemptId ? pool : selectCollectionQuestions(pool, insights, order, limit, seed.current);
        const levels = new Set(questions.map((question) => question.level));
        const paper: PracticePaper = { id: paperId, level: levels.size === 1 ? questions[0].level : "混合", year: "favorites", periodLabel: label, typeLabel, source: "favorites", sourceLabel: view === "favorites" ? "收藏题库" : "复习题库", questions, excludedCount: ids.length - catalog.size };
        setState({ paper });
      } catch { if (!controller.signal.aborted) setState({ message: "收藏题目加载失败，收藏记录未修改，请重试。" }); }
    }
    void load();
    return () => controller.abort();
  }, [ids, insights, label, category, level, retry, attemptId, view, order, limit, paperId, typeLabel]);
  if (state.paper) return <StudySession paper={state.paper} mode="practice" requestedQuestion={requestedQuestionId !== null}
    initialQuestionIndex={requestedQuestionId === null ? 0 : state.paper.questions.findIndex(question => question.id === requestedQuestionId)} />;
  if (!state.message) return <LoadingSkeleton label="正在准备所选收藏题目……" variant="question" fullPage />;
  return <Feedback message={state.message} retry={() => { setState({}); setRetry((value) => value + 1); }} />;
}
