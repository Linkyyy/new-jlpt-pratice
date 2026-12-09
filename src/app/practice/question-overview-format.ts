import type { PracticePaper } from "@/data/practice-papers";
import type { PracticeQuestion } from "@/data/practice-question";
import { isRandomPeriod } from "@/data/random-practice";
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
