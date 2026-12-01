import { questionCategories, type PracticeQuestion } from "@/data/practice-question";
import { drawQuestionGroups, questionPeriod, sourceProblemNumber } from "@/data/random-practice";
import type { QuestionInsight } from "@/lib/study-insights";
import { articleGroupKey } from "../practice/article-questions";
import type { CollectionView } from "./review-selection";

export const collectionPracticeOrders = [
  { value: "paper", label: "按题型顺序" },
  { value: "wrong", label: "错误次数最多" },
  { value: "recent", label: "最近作答时间" },
  { value: "due", label: "复习时间最早" },
  { value: "random", label: "随机练习" },
] as const;
export const collectionPracticeLimits = ["all", "10", "20", "30"] as const;
export type CollectionPracticeOrder = (typeof collectionPracticeOrders)[number]["value"];
export type CollectionPracticeLimit = (typeof collectionPracticeLimits)[number];

export function collectionPracticeOrder(view: CollectionView, value: unknown): CollectionPracticeOrder {
  return collectionPracticeOrders.find(order => order.value === value)?.value
    ?? (view === "mistakes" ? "wrong" : view === "due" ? "due" : "paper");
}

export function collectionPracticeLimit(order: CollectionPracticeOrder, value: unknown): CollectionPracticeLimit {
  return collectionPracticeLimits.find(limit => limit === value) ?? (order === "random" ? "20" : "all");
}

const unnumbered = Number.MAX_SAFE_INTEGER;

interface CollectionSection {
  category: PracticeQuestion["category"];
  level: PracticeQuestion["level"];
  number: number | undefined;
  groups: PracticeQuestion[][];
}

function questionSections(questions: readonly PracticeQuestion[]): CollectionSection[] {
  const grouped = new Map<string, PracticeQuestion[]>();
  const ordered = [...questions].sort((a, b) => (questionPeriod(a) ?? "").localeCompare(questionPeriod(b) ?? "")
    || (a.sourceQuestionNumber ?? 0) - (b.sourceQuestionNumber ?? 0)
    || a.id.localeCompare(b.id, undefined, { numeric: true }));
  for (const question of ordered) {
    const key = articleGroupKey(question);
    const group = grouped.get(key) ?? [];
    group.push(question);
    grouped.set(key, group);
  }
  const sections = new Map<string, CollectionSection>();
  for (const group of grouped.values()) {
    const { category, level } = group[0];
    const number = group.map(sourceProblemNumber).find(value => value !== undefined);
    const key = `${category}:${level}:${number ?? ""}`;
    const section = sections.get(key) ?? { category, level, number, groups: [] };
    section.groups.push(group);
    sections.set(key, section);
  }
  return [...sections.values()].sort((a, b) => questionCategories.indexOf(a.category) - questionCategories.indexOf(b.category)
    || (a.number ?? unnumbered) - (b.number ?? unnumbered) || a.level.localeCompare(b.level));
}

export function selectCollectionQuestions(
  pool: readonly PracticeQuestion[],
  insights: ReadonlyMap<string, QuestionInsight>,
  order: CollectionPracticeOrder,
  limit: CollectionPracticeLimit,
  seed: string,
): PracticeQuestion[] {
  const target = limit === "all" ? Infinity : Number(limit);
  const sections = questionSections(pool);
  if (order === "random") return drawQuestionGroups(sections, seed, target);

  let groups = sections.flatMap(section => section.groups);
  if (order !== "paper") {
    const ranked = groups.map(group => {
      let wrong = 0, recent = 0, due = Infinity;
      for (const question of group) {
        const insight = insights.get(question.id);
        if (!insight) continue;
        wrong = Math.max(wrong, insight.wrongCount);
        recent = Math.max(recent, insight.lastAnsweredAt);
        if (insight.wrongCount > 0) due = Math.min(due, insight.dueAt);
      }
      return { group, wrong, recent, due };
    });
    if (order === "wrong") ranked.sort((a, b) => b.wrong - a.wrong || b.recent - a.recent);
    if (order === "recent") ranked.sort((a, b) => b.recent - a.recent);
    if (order === "due") ranked.sort((a, b) => a.due - b.due || b.wrong - a.wrong);
    groups = ranked.map(({ group }) => group);
  }
  const selected: PracticeQuestion[] = [];
  for (const group of groups) {
    selected.push(...group);
    if (selected.length >= target) break;
  }
  return selected;
}

/** Section labels are shown only when they can render the stored sequence as-is. */
export function collectionOverviewGroups(questions: readonly PracticeQuestion[], mixedLevels: boolean) {
  const byQuestionId = new Map<string, { index: number; label: string }>();
  questionSections(questions).forEach(({ level, number, groups }, index) => {
    const label = number === undefined ? "练习题" : `问题${number}`;
    for (const group of groups) for (const question of group) {
      byQuestionId.set(question.id, { index, label: mixedLevels ? `${level} · ${label}` : label });
    }
  });
  let previous = -1;
  for (const question of questions) {
    const section = byQuestionId.get(question.id)!;
    if (section.index < previous) return undefined;
    previous = section.index;
  }
  return byQuestionId;
}
