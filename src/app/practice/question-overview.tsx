"use client";

import { useI18n } from "@/lib/i18n";

import { useMemo } from "react";
import { questionTrails, useStudyHistory } from "@/lib/study-store";
import type { PracticeQuestion, QuestionCategory } from "@/data/practice-question";
import { questionCategories } from "@/data/practice-question";
import type { PracticePaper } from "@/data/practice-papers";
import { isRandomPeriod } from "@/data/random-practice";
import { collectionOverviewGroups } from "../favorites/collection-practice";
import { sourcePaper } from "./article-questions";

export type QuestionStatus = "empty" | "draft" | "correct" | "incorrect" | "answered";
const statusLabels: Record<QuestionStatus, string> = { empty: "未作答", draft: "已选择，未提交", correct: "回答正确", incorrect: "回答错误", answered: "已作答" };

interface OverviewProps {
  paper: PracticePaper;
  currentIndex?: number;
  questionRange?: readonly [first: number, end: number];
  onSelect: (index: number) => void;
  getStatus: (question: PracticeQuestion) => QuestionStatus;
  label?: string;
  results?: boolean;
}

function problemGroup(question: PracticeQuestion): { key: string; label: string } {
  const instruction = question.instruction?.replace(/<[^>]*>/g, " ").normalize("NFKC") ?? "";
  const number = instruction.match(/問[題题]\s*(\d+)/)?.[1];
  return { key: `${sourcePaper(question)}:${number ?? "all"}`, label: number ? `问题${number}` : "练习题" };
}

export default function QuestionOverview({ paper, currentIndex, questionRange, onSelect, getStatus, label = "题目导航", results = false }: OverviewProps) {
  const { t } = useI18n();
  const { data } = useStudyHistory();
  const trails = useMemo(() => questionTrails(data), [data]);
  const collection = paper.source === "favorites";
  const collectionGroups = useMemo(() => collection ? collectionOverviewGroups(paper.questions, paper.level === "混合") : undefined,
    [collection, paper.questions, paper.level]);
  const showSourceNumber = !collection && !isRandomPeriod(paper.year);
  const firstIndex = questionRange?.[0] ?? 0;
  const questions = questionRange ? paper.questions.slice(firstIndex, questionRange[1]) : paper.questions;

  function renderNumber(question: PracticeQuestion, index: number) {
    const status = getStatus(question);
    const visited = (status === "empty" || status === "draft") && trails.has(question.id);
    return <button key={question.id} type="button" onClick={() => onSelect(index)} aria-current={currentIndex === index ? "step" : undefined} aria-label={t("第 {0} 题，{1}{2}", { 0: index + 1, 1: t(statusLabels[status]), 2: visited ? t("，曾练习") : "" })} title={t(`${showSourceNumber && question.sourceQuestionNumber != null ? `原题号 ${question.sourceQuestionNumber}` : ""}${visited ? " · 曾练习" : ""}`)} className={`relative question-number question-${status} ${currentIndex === index ? "question-current" : ""}`}>{index + 1}{visited && <span aria-hidden="true" className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-indigo-400" />}</button>;
  }

  const className = `question-overview${paper.randomSubtypes || collectionGroups ? " overview-stacked" : ""}${results ? " overview-results" : ""}`;
  if (collection && !collectionGroups) {
    return <nav data-question-overview aria-label={t(label)} className={className}>
      <div className="overview-numbers">{questions.map((question, index) => renderNumber(question, firstIndex + index))}</div>
    </nav>;
  }
  const categories = new Map<QuestionCategory, Map<string, { label: string; items: { question: PracticeQuestion; index: number }[] }>>();
  questions.forEach((question, index) => {
    if (!categories.has(question.category)) categories.set(question.category, new Map());
    const groups = categories.get(question.category)!;
    const subtype = collectionGroups?.get(question.id) ?? paper.randomSubtypes?.[question.id];
    const group = subtype ? { key: String(subtype.index), label: subtype.label } : problemGroup(question);
    if (!groups.has(group.key)) groups.set(group.key, { label: group.label, items: [] });
    groups.get(group.key)!.items.push({ question, index: firstIndex + index });
  });
  return (
    <nav data-question-overview aria-label={t(label)} className={className}>
      {questionCategories.map((category) => {
        const groups = categories.get(category);
        if (!groups) return null;
        return <section key={category} aria-label={t(`${category}题目`)} className="overview-category">
          <h3 className="overview-category-title">— {t(category)} —</h3>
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
