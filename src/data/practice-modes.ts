import { questionCategories, type JLPTLevel, type QuestionCategory } from "./practice-question";

export const practiceModes = [
  { value: "practice", label: "练习模式", description: "逐题提交，即时反馈与解析；提交后锁定答案。" },
  { value: "exam", label: "考试模式", description: "交卷前可修改答案，交卷后统一判定。" },
] as const;

export type PracticeMode = (typeof practiceModes)[number]["value"];
export const examTimings = [
  { value: "timed", label: "限时" },
  { value: "untimed", label: "不限时" },
] as const;
export type ExamTiming = (typeof examTimings)[number]["value"];
export type ExamQuestionCounts = Partial<Record<QuestionCategory, number>>;
export const EXAM_BREAK_SECONDS = 30 * 60;

// Specialty practice assigns more time to grammar and reading. The combined
// written and listening limits match the JLPT totals.
// Reference question counts set the pace for shortened sets.
// https://www.jlpt.jp/e/guideline/testsections.html
const examSections: Record<JLPTLevel, Record<QuestionCategory, readonly [minutes: number, referenceQuestions: number]>> = {
  N1: { 词汇: [15, 25], 语法: [25, 19], 阅读: [70, 22], 听力: [55, 30] },
  N2: { 词汇: [15, 30], 语法: [25, 21], 阅读: [65, 20], 听力: [50, 30] },
  N3: { 词汇: [25, 35], 语法: [30, 22], 阅读: [45, 16], 听力: [40, 28] },
  N4: { 词汇: [20, 28], 语法: [25, 18], 阅读: [35, 10], 听力: [35, 28] },
  N5: { 词汇: [15, 25], 语法: [25, 16], 阅读: [20, 6], 听力: [30, 24] },
};

export function getExamDuration(level: JLPTLevel, counts: ExamQuestionCounts, scaleToQuestionCount: boolean): number {
  let minutes = 0;
  for (const category of questionCategories) {
    const count = counts[category] ?? 0;
    if (count === 0) continue;
    const [sectionMinutes, referenceQuestions] = examSections[level][category];
    minutes += scaleToQuestionCount ? sectionMinutes * count / referenceQuestions : sectionMinutes;
  }
  return Math.ceil(minutes) * 60;
}

// The original budget is needed to calculate elapsed time in legacy attempts.
export function getLegacyExamDuration(questionCount: number): number {
  return Math.ceil(questionCount * 100 / 60) * 60;
}

export function formatDuration(seconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  return `${Math.floor(safeSeconds / 60).toString().padStart(2, "0")}:${(safeSeconds % 60).toString().padStart(2, "0")}`;
}
