"use client";

import { useI18n } from "@/lib/i18n";

import { Icon } from "../(study)/icons";
import { useV11 } from "@/components/v11-link";
import { useMemo } from "react";
import { questionTrails, useStudyHistory } from "@/lib/study-store";
import { questionCategories, type OptionId, type PracticeQuestion, type QuestionCategory } from "@/data/practice-question";
import type { PracticePaper } from "@/data/practice-papers";
import { overviewProblemGroup, questionOverviewFormat, type QuestionOverviewFormat } from "./question-overview-format";

export type QuestionStatus = "empty" | "draft" | "correct" | "incorrect" | "answered";
export type ResultFilter = "all" | QuestionStatus;
const statusLabels: Record<QuestionStatus, string> = { empty: "未作答", draft: "已选择，未提交", correct: "回答正确", incorrect: "回答错误", answered: "已作答" };

export function submittedQuestionStatus(correctOptionId: OptionId | null, selectedOptionId: OptionId | undefined): QuestionStatus {
  if (selectedOptionId === undefined) return "empty";
  if (correctOptionId === null) return "answered";
  return selectedOptionId === correctOptionId ? "correct" : "incorrect";
}

type OverviewQuestion = Pick<PracticeQuestion, "id" | "level" | "category" | "sourceQuestionNumber" | "correctOptionId">;
interface OverviewGridProps<Question extends OverviewQuestion> {
  questions: readonly Question[];
  format: QuestionOverviewFormat;
  currentIndex?: number;
  questionRange?: readonly [first: number, end: number];
  onSelect: (index: number) => void;
  getStatus: (question: Question) => QuestionStatus;
  getDescription?: (question: Question) => string;
  label?: string;
  results?: boolean;
  resultFilter?: ResultFilter;
  progressMode?: "practice" | "exam";
}

export default function QuestionOverview({ paper, ...props }: Omit<OverviewGridProps<PracticeQuestion>, "questions" | "format"> & { paper: PracticePaper }) {
  const format = useMemo(() => questionOverviewFormat(paper), [paper]);
  return <QuestionOverviewGrid questions={paper.questions} format={format} {...props} />;
}

export function QuestionOverviewGrid<Question extends OverviewQuestion>({ questions: allQuestions, format, currentIndex, questionRange, onSelect, getStatus, getDescription, label = "题目导航", results = false, resultFilter, progressMode }: OverviewGridProps<Question>) {
  const { t } = useI18n();
  const modern = useV11();
  const { data } = useStudyHistory();
  const trails = useMemo(() => questionTrails(data), [data]);
  const firstIndex = questionRange?.[0] ?? 0;
  const questions = questionRange ? allQuestions.slice(firstIndex, questionRange[1]) : allQuestions;

  // A review set often contains only previously seen questions. State it once
  // rather than putting a visually identical history dot on every number.
  const allSeen = modern && questions.length > 1 && questions.every(q => trails.has(q.id));

  function renderNumber(question: Question, index: number) {
    const status = getStatus(question);
    const visited = (!resultFilter || progressMode) && (status === "empty" || status === "draft") && trails.has(question.id);
    const description = getDescription?.(question);
    const accessibleName = t("第 {0} 题，{1}{2}", { 0: index + 1, 1: t(statusLabels[status]), 2: visited ? t("，曾练习") : "" });
    const title = t(`${format.showSourceNumber && question.sourceQuestionNumber != null ? `原题号 ${question.sourceQuestionNumber}` : ""}${visited ? " · 曾练习" : ""}`);
    return <button key={question.id} type="button" onClick={() => onSelect(index)} aria-current={currentIndex === index ? "step" : undefined} aria-label={description ? `${accessibleName} · ${description}` : accessibleName}
      title={[title, description].filter(Boolean).join(" · ")} className={`relative question-number question-${status} ${currentIndex === index ? "question-current" : ""}`}>
      {index + 1}
      {modern && (status === "correct" || status === "incorrect") && (
        <span aria-hidden="true" className="jl-result-mark"><Icon name={status === "correct" ? "check" : "close"} size={10}/></span>
      )}
      {visited && !allSeen && <span aria-hidden="true" className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-indigo-400" />}
    </button>;
  }

  const className = `question-overview${format.stacked ? " overview-stacked" : ""}${results ? " overview-results" : ""}`;
  const { groups: questionGroups } = format;
  if (resultFilter) {
    // Filter after numbering so even a sparse view opens the original question.
    const items = questions.map((question, index) => ({ question, index: firstIndex + index, status: getStatus(question) }));
    return <nav data-question-overview aria-label={t(label)} className={className}>
      {questionCategories.map(category => {
        const group = items.filter(item => item.question.category === category);
        const visible = resultFilter === "all" ? group : group.filter(item => item.status === resultFilter);
        if (!visible.length) return null;
        const graded = group.filter(item => item.question.correctOptionId !== null);
        const summary = progressMode
          ? t(progressMode === "exam" ? "已选择 {0}/{1} 题" : "已提交 {0}/{1} 题", {
              0: group.filter(item => item.status !== "empty" && item.status !== "draft").length, 1: group.length,
            })
          : graded.length ? t("答对 {0}/{1} 题", {0: graded.filter(item => item.status === "correct").length, 1: graded.length}) : "";
        return <section key={category} className="overview-category">
          <h3 className="overview-category-title">{t(category)}{summary && <small>{summary}</small>}</h3>
          <div className="overview-numbers">{visible.map(item => renderNumber(item.question, item.index))}</div>
        </section>;
      })}
    </nav>;
  }
  const historyNote = !results && allSeen && <p className="jl-sheet-history"><Icon name="back" size={14}/>{t("全部题目均曾练习")}</p>;
  if (modern && !questionGroups && questions.length > 20) {
    const blockSize = 20;
    return <nav data-question-overview aria-label={t(label)} className={className}>
      {historyNote}
      {Array.from({ length: Math.ceil(questions.length / blockSize) }, (_, part) => {
        const offset = part * blockSize;
        const start = firstIndex + offset;
        const items = questions.slice(offset, offset + blockSize);
        const end = start + items.length;
        const current = currentIndex !== undefined && currentIndex >= start && currentIndex < end;
        return <section className="jl-sheet-block" key={start} data-current={current || undefined}
          aria-label={t("第 {0} 至 {1} 题", { 0: start + 1, 1: end })}>
          <h3>{start + 1} – {end}</h3>
          <div className="overview-numbers">
            {items.map((q, i) => renderNumber(q, start + i))}
          </div>
        </section>;
      })}
    </nav>;
  }
  if (!questionGroups) {
    return <nav data-question-overview aria-label={t(label)} className={className}>
      {historyNote}
      <div className="overview-numbers">{questions.map((question, index) => renderNumber(question, firstIndex + index))}</div>
    </nav>;
  }
  const categories = new Map<QuestionCategory, Map<string, { label: string; items: { question: Question; index: number }[] }>>();
  questions.forEach((question, index) => {
    if (!categories.has(question.category)) categories.set(question.category, new Map());
    const groups = categories.get(question.category)!;
    const savedGroup = Object.hasOwn(questionGroups, question.id) ? questionGroups[question.id] : undefined;
    const group = savedGroup ?? overviewProblemGroup(question);
    if (!groups.has(group.key)) groups.set(group.key, { label: group.label, items: [] });
    groups.get(group.key)!.items.push({ question, index: firstIndex + index });
  });
  return (
    <nav data-question-overview aria-label={t(label)} className={className}>
      {historyNote}
      {questionCategories.map((category) => {
        const groups = categories.get(category);
        if (!groups) return null;
        return <section key={category} aria-label={t(`${category}题目`)} className="overview-category">
          <h3 className="overview-category-title">{modern ? t(category) : <>— {t(category)} —</>}</h3>
          {[...groups.entries()].map(([key, group]) => <div key={key} className="overview-group">
            <p className="overview-group-label">{t(group.label)}</p>
            <div className="overview-numbers">
              {group.items.map(({ question, index }) => renderNumber(question, index))}
            </div>
          </div>)}
        </section>;
      })}
    </nav>
  );
}
