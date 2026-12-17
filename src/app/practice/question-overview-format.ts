import type { PracticePaper } from "@/data/practice-papers";
import type { PracticeQuestion } from "@/data/practice-question";
import { isRandomPeriod, sourceProblemNumber } from "@/data/random-practice";
import { collectionOverviewGroups } from "../favorites/collection-practice";
import { sourcePaper } from "./article-questions";

interface OverviewGroup {
  key: string;
  label: string;
  order?: number;
}

export interface QuestionOverviewFormat {
  groups: Readonly<Partial<Record<string, OverviewGroup>>> | null;
  stacked: boolean;
  showSourceNumber: boolean;
}

export function overviewProblemGroup(question: Pick<PracticeQuestion, "id" | "level" | "instruction">): OverviewGroup {
  const instruction = question.instruction?.replace(/<[^>]*>/g, " ").normalize("NFKC") ?? "";
  const number = instruction.match(/問[題题]\s*(\d+)/)?.[1];
  return { key: `${sourcePaper(question)}:${number ?? "all"}`, label: number ? `问题${number}` : "练习题" };
}

export function questionOverviewFormat(paper: Pick<PracticePaper, "source" | "level" | "year" | "questions" | "randomSubtypes">): QuestionOverviewFormat {
  const collection = paper.source === "favorites";
  const collectionGroups = collection ? collectionOverviewGroups(paper.questions, paper.level === "混合") : undefined;
  return {
    groups: collection && !collectionGroups ? null : Object.fromEntries(paper.questions.map(question => {
      const subtype = collectionGroups?.get(question.id) ?? paper.randomSubtypes?.[question.id];
      const group = subtype ? { key: String(subtype.index), label: subtype.label, order: subtype.index } : overviewProblemGroup(question);
      return [question.id, group];
    })),
    stacked: Boolean(paper.randomSubtypes || collectionGroups),
    showSourceNumber: !collection && !isRandomPeriod(paper.year),
  };
}

/** Follow the displayed order, including shuffled questions from different papers. */
export function firstInstructionIds(paper: PracticePaper) {
  const { groups } = questionOverviewFormat(paper);
  const seen = new Set<string>();
  const first = new Set<string>();
  for (const question of paper.questions) {
    if (!question.instruction?.trim()) continue;
    // Collections sorted by mistakes or recency may have a flat answer sheet.
    const group = groups?.[question.id]?.key ?? sourceProblemNumber(question) ?? "all";
    const key = `${question.level}:${question.category}:${group}`;
    if (seen.has(key)) continue;
    seen.add(key);
    first.add(question.id);
  }
  return first;
}
