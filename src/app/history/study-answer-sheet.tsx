"use client";

import { useEffect, useState } from "react";
import { useStudyRouter, useV11 } from "@/components/v11-link";
import LoadingSkeleton from "@/components/loading-skeleton";
import type { OptionId, PracticeQuestion } from "@/data/practice-question";
import { isCatalogQuestion, isRecord } from "@/data/question-validation";
import { isRandomPeriod } from "@/data/random-practice";
import { useI18n } from "@/lib/i18n";
import { studyAttemptUrl, type StudyAttempt } from "@/lib/study-store";
import { HistorySheetSkeleton } from "../(study)/history/history-skeleton";
import { QuestionOverviewGrid, submittedQuestionStatus, type ResultFilter } from "../practice/question-overview";
import { questionOverviewFormat, type QuestionOverviewFormat } from "../practice/question-overview-format";

function savedFormat(attempt: StudyAttempt): QuestionOverviewFormat {
  const grouped = attempt.source !== "favorites" && !isRandomPeriod(attempt.year);
  return { groups: grouped ? {} : null, stacked: false, showSourceNumber: grouped };
}

async function loadFormat(attempt: StudyAttempt, signal: AbortSignal): Promise<QuestionOverviewFormat> {
  if (attempt.source !== "favorites") {
    const query = new URLSearchParams({ source: attempt.source, level: attempt.level, year: attempt.year, type: attempt.type });
    const response = await fetch(`/api/practice/overview?${query}`, { signal });
    if (!response.ok) throw new Error("Unable to load the answer sheet");
    const format: QuestionOverviewFormat = await response.json();
    if (isRandomPeriod(attempt.year) && attempt.questions.some(question => format.groups?.[question.id]?.order === undefined)) return savedFormat(attempt);
    return format;
  }

  const ids = attempt.questions.map(question => question.id);
  const catalog = new Map<string, PracticeQuestion>();
  for (let offset = 0; offset < ids.length; offset += 100) {
    const response = await fetch("/api/practice/favorites", {
      method: "POST", headers: { "Content-Type": "application/json" }, signal,
      body: JSON.stringify({ ids: ids.slice(offset, offset + 100) }),
    });
    if (!response.ok) throw new Error("Unable to load the collected questions");
    const body: unknown = await response.json();
    if (!isRecord(body) || !Array.isArray(body.questions) || !body.questions.every(isCatalogQuestion)) throw new Error("Invalid question data");
    for (const { question } of body.questions) catalog.set(question.id, question);
  }
  const questions = ids.flatMap(id => catalog.get(id) ?? []);
  return questions.length === ids.length ? questionOverviewFormat({ ...attempt, questions }) : savedFormat(attempt);
}

function displayedChoice(questionId: string, optionId: OptionId): string {
  return questionId.startsWith("imported:") ? String(optionId.charCodeAt(0) - 64) : optionId;
}

export default function StudyAnswerSheet({ attempt, resultFilter }: { attempt: StudyAttempt; resultFilter?: ResultFilter }) {
  const { t } = useI18n();
  const router = useStudyRouter();
  const modern = useV11();
  // The compact results grid only needs the saved order. Old random sets
  // still need the subtype order recovered by loadFormat.
  const useSavedOrder = !!resultFilter && !isRandomPeriod(attempt.year);
  const [loaded, setFormat] = useState<QuestionOverviewFormat | null>(null);
  const format = useSavedOrder ? savedFormat(attempt) : loaded;
  useEffect(() => {
    if (useSavedOrder) return;
    const controller = new AbortController();
    loadFormat(attempt, controller.signal).then(value => {
      if (!controller.signal.aborted) setFormat(value);
    }, () => {
      if (!controller.signal.aborted) setFormat(savedFormat(attempt));
    });
    return () => controller.abort();
  }, [attempt, useSavedOrder]);

  const complete = attempt.status === "completed";
  const progressMode = resultFilter && !complete ? attempt.mode : undefined;
  const legend = complete && !resultFilter && <p className="mt-2 text-xs leading-6 text-slate-500">{t("绿色为答对，红色为答错，灰色为未作答。点击题号查看答案与解析。")}</p>;
  if (!format) return modern ? <>
    {legend}
    <HistorySheetSkeleton count={attempt.questions.length} grouped={resultFilter ? false : !!savedFormat(attempt).groups} />
  </> : <LoadingSkeleton label="正在读取作答记录……" />;
  const { groups } = format;
  // Older random draws were saved before the practice view sorted the subtypes.
  const questions = groups && isRandomPeriod(attempt.year)
    ? [...attempt.questions].sort((a, b) => (groups[a.id]?.order ?? 0) - (groups[b.id]?.order ?? 0)) : attempt.questions;
  return <>
    {legend}
    <QuestionOverviewGrid resultFilter={resultFilter} progressMode={progressMode} questions={questions} format={format} label="作答足迹" results
      currentIndex={progressMode && attempt.status === "active"
        ? questions.findIndex(q => q.id === attempt.questions[attempt.questionIndex]?.id) : undefined}
      onSelect={index => router.push(studyAttemptUrl(attempt, questions[index].id))}
      getStatus={question => {
        const answer = attempt.answers[question.id];
        if (answer && progressMode === "exam") return "answered";
        if (answer && !answer.submitted) return attempt.mode === "exam" ? "answered" : "draft";
        return submittedQuestionStatus(question.correctOptionId, answer?.selectedOptionId);
      }}
      getDescription={question => {
        const answer = attempt.answers[question.id];
        if (!answer) return "";
        const selection = t("你的选择：") + displayedChoice(question.id, answer.selectedOptionId);
        return progressMode !== "exam" && answer.submitted && question.correctOptionId !== null
          ? `${selection} ${t("· 正确答案：")}${displayedChoice(question.id, question.correctOptionId)}` : selection;
      }} />
  </>;
}

export function StudyAnswerSheetDisclosure({ attempt, open, onOpenChange }: { attempt: StudyAttempt; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useI18n();
  return <details open={open} onToggle={event => {
    const details = event.currentTarget;
    onOpenChange(details.open);
    // When opening the last visible row, bring the questions into the feed
    // without moving the report or the document.
    const feed = details.closest<HTMLElement>(".jl-history-cards");
    if (details.open && !open && feed) requestAnimationFrame(() => {
      if (!details.open || feed.scrollHeight <= feed.clientHeight) return;
      const row = details.closest("article") ?? details;
      feed.scrollTop += row.getBoundingClientRect().top - feed.getBoundingClientRect().top;
    });
  }} className="mt-3 border-t border-slate-200 pt-2">
    <summary data-feature="history.sheet" className="cursor-pointer rounded py-2 text-sm font-semibold text-indigo-600">{t("答题卡")}</summary>
    {open && <StudyAnswerSheet attempt={attempt} />}
  </details>;
}
