import type { PracticeQuestion } from "./practice-question";
import type { PracticePaper } from "./practice-papers";
import { articleGroupKey, sourcePaper } from "../app/practice/article-questions";
import { classifyFrequencySubtype, officialFrequencySubtypes } from "../lib/frequency-subtypes.mjs";

export const RANDOM_PERIOD = "random";
export const RANDOM_QUESTION_TARGET = 20;

/** Generate only on an explicit start/restart, never during rendering or prefetch. */
export function createRandomPeriod(): string {
  return `random-v3-${globalThis.crypto.randomUUID().replaceAll("-", "")}`;
}

/** Older seeds still use the original draw so their saved questions and positions can be restored. */
export function isRandomPeriod(period: string): boolean {
  return period === RANDOM_PERIOD || /^random-(?:v[23]-)?[a-f0-9]{32}$/.test(period);
}

export function questionPeriod(question: Pick<PracticeQuestion, "id">): string | undefined {
  return question.id.match(/^imported:(\d{6}):/)?.[1] ?? question.id.match(/^N[1-5]-(\d{4})-/)?.[1];
}

function randomGenerator(seed: string): () => number {
  let state = 2166136261;
  for (const character of seed) state = Math.imul(state ^ character.charCodeAt(0), 16777619);
  return () => {
    state = (state + 0x6D2B79F5) | 0;
    let value = Math.imul(state ^ state >>> 15, 1 | state);
    value ^= value + Math.imul(value ^ value >>> 7, 61 | value);
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: Iterable<T>, random: () => number): T[] {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const next = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[next]] = [shuffled[next], shuffled[index]];
  }
  return shuffled;
}

type QuestionGroup = PracticeQuestion[];
type Subtype = { id: string; label: string; problemNumber?: number };
type SubtypeGroups = { subtype: Subtype; groups: QuestionGroup[] };
const categoryKeys = { 词汇: "vocabulary", 语法: "grammar", 阅读: "reading", 听力: "listening" } as const;
const subtypeOrder = new Map(officialFrequencySubtypes.map(({ id }, index) => [id, index]));
const compareSubtypes = (a: SubtypeGroups, b: SubtypeGroups) =>
  (subtypeOrder.get(a.subtype.id) ?? subtypeOrder.size) - (subtypeOrder.get(b.subtype.id) ?? subtypeOrder.size);

function legacyQuestionSubtype(question: PracticeQuestion, instruction: string, number?: string): Subtype | undefined {
  const subtype = classifyFrequencySubtype(question, instruction, categoryKeys[question.category], number);
  return subtypeOrder.has(subtype.id) ? subtype : undefined;
}

function normalizedInstruction(question: PracticeQuestion): string {
  return (question.instruction ?? "").replace(/<[^>]*>|&nbsp;|&#160;/gi, " ").normalize("NFKC");
}

function problemDigits(instruction: string): string | undefined {
  return instruction.match(/[問问][題题]\s*(\d+)/)?.[1];
}

function positiveProblemNumber(number?: string): number | undefined {
  const value = Number(number);
  return Number.isSafeInteger(value) && value > 0 ? value : undefined;
}

export function sourceProblemNumber(question: PracticeQuestion): number | undefined {
  return positiveProblemNumber(problemDigits(normalizedInstruction(question)));
}

function numberedProblem(question: PracticeQuestion, _instruction: string, number?: string): Subtype | undefined {
  const problemNumber = positiveProblemNumber(number);
  if (problemNumber !== undefined) {
    return { id: `${question.category}:${problemNumber}`, label: `问题${problemNumber}`, problemNumber };
  }
}

function groupBySubtype(groups: readonly QuestionGroup[], classify: typeof legacyQuestionSubtype): SubtypeGroups[] {
  const types = groups.map(group => {
    for (const question of group) {
      const instruction = normalizedInstruction(question);
      const subtype = classify(question, instruction, problemDigits(instruction));
      if (subtype) return subtype;
    }
  });
  const buckets = new Map<string, SubtypeGroups>();
  groups.forEach((group, index) => {
    let subtype = types[index];
    const previous = types[index - 1];
    // A missing heading can inherit its subtype when both neighbors in the same paper agree.
    if (!subtype && previous && previous.id === types[index + 1]?.id) {
      const paper = sourcePaper(group[0]);
      if (sourcePaper(groups[index - 1][0]) === paper && sourcePaper(groups[index + 1][0]) === paper) {
        subtype = previous;
      }
    }
    subtype ??= { id: `${group[0].category}-other`, label: "练习题" };
    const bucket = buckets.get(subtype.id) ?? { subtype, groups: [] };
    bucket.groups.push(group);
    buckets.set(subtype.id, bucket);
  });
  return [...buckets.values()];
}

type QuestionSection = { readonly groups: readonly QuestionGroup[] };

function chooseBalancedGroups<T extends QuestionSection>(buckets: readonly T[], target: number, limit: number, random: () => number): T[] {
  type Allocation = { sections: T[]; cost: number };
  let totals = new Map<number, Allocation>([[0, { sections: [], cost: 0 }]]);
  for (const bucket of shuffle(buckets, random)) {
    // Find the reachable question counts without splitting any passage or recording.
    const choices = new Map<number, QuestionGroup[]>([[0, []]]);
    for (const group of shuffle(bucket.groups, random)) {
      for (const [count, selected] of [...choices]) {
        const next = count + group.length;
        if (next <= limit && !choices.has(next)) choices.set(next, [...selected, group]);
      }
    }
    const combined = new Map<number, Allocation>();
    for (const [total, allocation] of totals) {
      for (const [count, selected] of choices) {
        const next = total + count;
        if (next > limit) continue;
        // For a fixed total, prefer broader coverage, then minimize variance between subtypes.
        const coverage = allocation.sections.length + Number(count > 0);
        const cost = allocation.cost + count ** 2;
        const prior = combined.get(next);
        if (prior && (prior.sections.length > coverage || prior.sections.length === coverage && prior.cost <= cost)) continue;
        const sections = count > 0 ? [...allocation.sections, { ...bucket, groups: selected }] : allocation.sections;
        combined.set(next, { sections, cost });
      }
    }
    totals = combined;
  }
  // The total can exceed the target by at most the size of one group minus one.
  for (let count = target; count <= limit; count++) {
    const allocation = totals.get(count);
    if (allocation) return allocation.sections;
  }
  throw new Error("No valid random practice allocation");
}

/** Draw whole question groups and emit them in the caller's section order. */
export function drawQuestionGroups(sections: readonly QuestionSection[], seed: string, target = Infinity): PracticeQuestion[] {
  const random = randomGenerator(seed);
  let total = 0, largest = 0;
  const ordered = sections.map((section, index) => {
    for (const group of section.groups) {
      total += group.length;
      largest = Math.max(largest, group.length);
    }
    return { groups: section.groups, index };
  });
  if (total <= target) return ordered.flatMap(section => shuffle(section.groups, random).flat());
  const selected = chooseBalancedGroups(ordered, target, Math.min(total, target + largest - 1), random);
  return selected.sort((a, b) => a.index - b.index).flatMap(({ groups }) => groups.flat());
}

export function selectRandomPractice(pool: readonly PracticeQuestion[], seed: string, target = RANDOM_QUESTION_TARGET): Pick<PracticePaper, "questions" | "randomSubtypes"> {
  if (!seed || !Number.isSafeInteger(target) || target < 1) throw new Error("Invalid random practice selection");
  const groups = new Map<string, QuestionGroup>();
  const seen = new Set<string>();
  for (const question of pool) {
    if (seen.has(question.id)) continue;
    seen.add(question.id);
    const key = JSON.stringify([questionPeriod(question) ?? question.level, articleGroupKey(question)]);
    const group = groups.get(key) ?? [];
    group.push(question);
    groups.set(key, group);
  }
  const questionGroups = [...groups.values()];
  const problems = groupBySubtype(questionGroups, numberedProblem).sort((a, b) =>
    (a.subtype.problemNumber ?? Number.MAX_SAFE_INTEGER) - (b.subtype.problemNumber ?? Number.MAX_SAFE_INTEGER));
  let questions: PracticeQuestion[];
  if (/^random-[a-f0-9]{32}$/.test(seed)) {
    questions = [];
    for (const group of shuffle(groups.values(), randomGenerator(seed))) {
      questions.push(...group);
      if (questions.length >= target) break;
    }
  } else {
    // Reproduce the previous draw exactly for v2 snapshots. Display uses source problem numbers for every version.
    const legacy = seed.startsWith("random-v2-");
    const buckets = legacy ? groupBySubtype(questionGroups, legacyQuestionSubtype).sort(compareSubtypes) : problems;
    questions = drawQuestionGroups(buckets, seed, target);
  }
  const selectedIds = new Set(questions.map(question => question.id));
  const sections = problems.flatMap(({ subtype, groups }) => {
    const ids = groups.flat().map(question => question.id).filter(id => selectedIds.has(id));
    return ids.length ? [{ label: subtype.label, ids }] : [];
  });
  return {
    questions,
    randomSubtypes: Object.fromEntries(sections.flatMap(({ label, ids }, index) => ids.map(id => [id, { index, label }]))),
  };
}

export function orderPracticeQuestions(paper: PracticePaper): PracticePaper {
  const subtypes = paper.randomSubtypes;
  if (!subtypes) return paper;
  // Legacy snapshots still match the original draw. Only the practice view is grouped.
  const questions = [...paper.questions].sort((a, b) => subtypes[a.id].index - subtypes[b.id].index);
  return { ...paper, questions };
}
