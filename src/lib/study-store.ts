"use client";

import { useSyncExternalStore } from "react";
import { calculatePracticeScore } from "./practice-scoring";
import { withoutStudyHistory } from "./study-history-data";
import { isStudyData } from "./backup-validation";
import { readUserPreferences } from "./user-preferences";
export { isStudyData } from "./backup-validation";
import type { AnalyticsAnswer } from "./analytics";
import type { JLPTLevel, OptionId, QuestionCategory } from "@/data/practice-question";
import type { PracticePaper, QuestionType } from "@/data/practice-papers";
import type { ExamTiming, PracticeMode } from "@/data/practice-modes";

export const STUDY_STORAGE_KEY = "jlpt-practice.study.v1";
export interface StudyQuestion {
  readonly id: string;
  readonly level: JLPTLevel;
  readonly category: QuestionCategory;
  readonly correctOptionId: OptionId | null;
  readonly optionIds: readonly OptionId[];
  readonly sourceQuestionNumber?: number | null;
}
export interface StudyAnswer { readonly selectedOptionId: OptionId; readonly submitted: boolean; readonly submittedAt?: number }
const examStageOrder = { written: 0, break: 1, listening: 2 } as const;
export type ExamStage = keyof typeof examStageOrder;
export interface StudyAttempt {
  readonly id: string;
  readonly paperId: string;
  readonly source: "original" | "imported" | "favorites";
  readonly level: JLPTLevel | "混合";
  readonly year: string;
  readonly type: QuestionType;
  readonly typeLabel: string;
  readonly periodLabel: string;
  readonly mode: PracticeMode;
  readonly examTiming?: ExamTiming;
  readonly examStage?: ExamStage;
  readonly createdAt: number;
  readonly updatedAt: number;
  readonly completedAt: number | null;
  readonly questions: readonly StudyQuestion[];
  readonly answers: Readonly<Partial<Record<string, StudyAnswer>>>;
  readonly status: "ready" | "active" | "completed";
  readonly questionIndex: number;
  readonly deadline: number | null;
  readonly examDurationSeconds?: number;
  readonly examStartedAt?: number;
  readonly elapsedSeconds: number;
  readonly timedOut: boolean;
  readonly fontSize: number;
  readonly mobileFontSize?: number;
  readonly mobilePassageFontSize?: number;
}
export interface StudyData { readonly version: 1; readonly attempts: readonly StudyAttempt[]; readonly activityDays: readonly string[] }
interface StudySnapshot { readonly data: StudyData; readonly ready: boolean; readonly error: string | null }
export type StudyResult = { ok: true } | { ok: false; error: string };
export type StudyPatch = Pick<StudyAttempt,
  "status" | "questionIndex" | "examStage" | "deadline" | "examDurationSeconds" | "examStartedAt" | "elapsedSeconds" | "timedOut" | "fontSize" | "mobileFontSize" | "mobilePassageFontSize"
> & { answers: StudyAttempt["answers"] };

const empty: StudyData = { version: 1, attempts: [], activityDays: [] };
const serverSnapshot: StudySnapshot = { data: empty, ready: false, error: null };
let cachedRaw: string | null | undefined;
let cachedSnapshot = serverSnapshot;
const listeners = new Set<() => void>();
const types = ["all", "vocabulary", "grammar", "reading", "listening"];
export function studyDay(time = Date.now()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit" }).format(time);
}
export function readStudySnapshot(): StudySnapshot {
  if (typeof window === "undefined") return serverSnapshot;
  try {
    const raw = window.localStorage.getItem(STUDY_STORAGE_KEY);
    if (raw === cachedRaw && cachedSnapshot.ready && !cachedSnapshot.error) return cachedSnapshot;
    const data: unknown = raw === null ? empty : JSON.parse(raw);
    if (!isStudyData(data)) throw new Error("Invalid study records");
    cachedRaw = raw;
    cachedSnapshot = { data, ready: true, error: null };
  } catch {
    if (!cachedSnapshot.ready || !cachedSnapshot.error) cachedSnapshot = { data: cachedSnapshot.data, ready: true, error: "无法读取本地学习记录，原数据未覆盖。请检查浏览器存储权限，并先备份现有数据。" };
  }
  return cachedSnapshot;
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => { if (event.key === STUDY_STORAGE_KEY || event.key === null) { cachedRaw = undefined; listener(); } };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(listener); window.removeEventListener("storage", onStorage); };
}
export function useStudyHistory() { return useSyncExternalStore(subscribe, readStudySnapshot, () => serverSnapshot); }
export function refreshStudyHistory() { cachedRaw = undefined; readStudySnapshot(); listeners.forEach(listener => listener()); }
function commit(update: (data: StudyData) => StudyData): StudyResult {
  const snapshot = readStudySnapshot();
  if (snapshot.error) return { ok: false, error: snapshot.error };
  try {
    const data = update(snapshot.data);
    if (data === snapshot.data) return { ok: true };
    if (!isStudyData(data)) return { ok: false, error: "学习记录无效，原数据未修改。" };
    window.localStorage.setItem(STUDY_STORAGE_KEY, JSON.stringify(data));
    cachedRaw = undefined;
    readStudySnapshot();
    listeners.forEach(listener => listener());
    return { ok: true };
  } catch { return { ok: false, error: "学习记录保存失败，请检查浏览器存储权限或空间。已有记录未修改。" }; }
}
export function createStudyAttempt(paper: PracticePaper, mode: PracticeMode, examTiming: ExamTiming = "timed") {
  const now = Date.now();
  const preferences = readUserPreferences().data.practice;
  const attempt: StudyAttempt = {
    id: globalThis.crypto?.randomUUID?.() ?? `study-${now.toString(36)}-${Math.random().toString(36).slice(2)}`,
    paperId: paper.id, source: paper.source ?? "original", level: paper.level, year: paper.year,
    type: (types.find(t => paper.id.endsWith(`-${t}`)) ?? "all") as QuestionType,
    typeLabel: paper.typeLabel, periodLabel: paper.periodLabel ?? `${paper.year} 原创版`, mode,
    ...(mode === "exam" ? { examTiming } : {}),
    createdAt: now, updatedAt: now, completedAt: null, status: mode === "exam" ? "ready" : "active",
    questionIndex: 0, answers: {}, deadline: null, elapsedSeconds: 0, timedOut: false, fontSize: preferences.fontSize, mobileFontSize: preferences.mobileFontSize,
    mobilePassageFontSize: preferences.mobilePassageFontSize,
    questions: paper.questions.map(q => ({ id: q.id, level: q.level, category: q.category, correctOptionId: q.correctOptionId, optionIds: q.options.map(o => o.id), sourceQuestionNumber: q.sourceQuestionNumber })),
  };
  const result = commit(data => ({ ...data, attempts: [...data.attempts, attempt] }));
  return { attempt, error: result.ok ? null : result.error };
}
// Save new listening keys alongside the next progress update. Restored random
// papers can be reordered, so join by question ID and verify the option order.
function withNewListeningKeys(attempt: StudyAttempt, paper?: PracticePaper) {
  if (!paper || paper.id !== attempt.paperId || !attempt.questions.some(q => q.correctOptionId === null)) return attempt.questions;
  const current = new Map(paper.questions.map(q => [q.id, q]));
  return attempt.questions.map(saved => {
    if (saved.category !== "听力" || saved.correctOptionId !== null || attempt.answers[saved.id]?.submitted) return saved;
    const question = current.get(saved.id);
    if (!question?.correctOptionId || question.category !== saved.category || question.level !== saved.level
      || question.options.map(option => option.id).join() !== saved.optionIds.join()) return saved;
    return { ...saved, correctOptionId: question.correctOptionId };
  });
}

// Observe only successful, local draft → submitted transitions. Restoring a
// backup or receiving changes from another tab must not replay earlier answers.
const submissionListeners = new Set<(answers: AnalyticsAnswer[]) => void>();
export function subscribeSubmissions(listener: (answers: AnalyticsAnswer[]) => void) {
  submissionListeners.add(listener);
  return () => { submissionListeners.delete(listener); };
}
export function updateStudyAttempt(id: string, patch: StudyPatch, paper?: PracticePaper): StudyResult {
  const snapshot = readStudySnapshot();
  const current = snapshot.data.attempts.find(a => a.id === id);
  if (snapshot.error) return { ok: false, error: snapshot.error };
  if (!current) return { ok: false, error: "找不到可保存的本地学习记录。请返回首页重新开始。" };
  if (current.status === "completed") {
    if (Object.entries(patch.answers).some(([key, value]) => value?.selectedOptionId !== current.answers[key]?.selectedOptionId || value?.submitted !== current.answers[key]?.submitted)) return { ok: false, error: "这次作答已交卷，历史成绩不可修改。" };
    return { ok: true };
  }
  if (current.examStage && (!patch.examStage || examStageOrder[patch.examStage] < examStageOrder[current.examStage]
    || current.examStage === patch.examStage && patch.status === "active"
      && (current.deadline !== patch.deadline || current.examStartedAt !== patch.examStartedAt))) {
    return { ok: false, error: "考试进度已在其他页面更新，请刷新后继续。" };
  }
  if ((current.examStage === "break" || current.examStage === "listening") && current.questions.some(question => {
    const answer = patch.answers[question.id];
    return question.category !== "听力" && answer !== undefined && answer.selectedOptionId !== current.answers[question.id]?.selectedOptionId;
  })) return { ok: false, error: "笔试已提交，请刷新后继续。" };
  if (current.mode === "practice" && Object.entries(patch.answers).some(([key, answer]) => current.answers[key]?.submitted && answer && (answer.selectedOptionId !== current.answers[key]?.selectedOptionId || !answer.submitted))) return { ok: false, error: "这道题已在其他页面提交，请刷新以同步记录。" };
  const submitted: AnalyticsAnswer[] = [];
  const saved = commit(data => {
    const latest = data.attempts.find(a => a.id === id)!;
    if (latest.status === "completed") return data;
    const now = Math.max(Date.now(), latest.updatedAt);
    const answers = { ...latest.answers };
    for (const [key, answer] of Object.entries(patch.answers)) {
      if (answer && !(latest.mode === "practice" && answers[key]?.submitted)) answers[key] = {
        selectedOptionId: answer.selectedOptionId, submitted: answer.submitted,
        ...(answer.submitted ? { submittedAt: answers[key]?.submittedAt ?? now } : {}),
      };
    }
    const next: StudyAttempt = { ...latest, ...patch, questions: withNewListeningKeys(latest, paper), answers, updatedAt: now, completedAt: patch.status === "completed" ? now : null };
    if (submissionListeners.size && (next.mode === "practice" || next.status === "completed")) {
      for (const question of next.questions) {
        const answer = next.answers[question.id];
        if (answer?.submitted && !latest.answers[question.id]?.submitted) {
          submitted.push({ attemptId: next.id, mode: next.mode, questionId: question.id, selectedOptionId: answer.selectedOptionId });
        }
      }
    }
    const meaningful = Object.keys(patch.answers).length > 0 || patch.status === "completed";
    return { ...data, attempts: data.attempts.map(a => a.id === id ? next : a), activityDays: meaningful ? [...new Set([...data.activityDays, studyDay()])].sort() : data.activityDays };
  });
  if (saved.ok && submitted.length) {
    for (const listener of submissionListeners) listener(submitted);
  }
  return saved;
}
export function matchesStudyPaper(attempt: StudyAttempt, paper: PracticePaper, mode: PracticeMode): boolean {
  return attempt.paperId === paper.id && attempt.mode === mode && attempt.questions.length === paper.questions.length && attempt.questions.every((q, i) => {
    const next = paper.questions[i];
    return q.id === next.id && q.correctOptionId === next.correctOptionId && q.optionIds.join() === next.options.map(o => o.id).join();
  });
}
export function latestStudyAttempt(data: StudyData, paperId?: string, mode?: PracticeMode) {
  return [...data.attempts].filter(a => a.status === "active" && (!paperId || a.paperId === paperId) && (!mode || a.mode === mode)).sort((a, b) => b.updatedAt - a.updatedAt)[0];
}
export function studyAttemptUrl(attempt: StudyAttempt, questionId?: string) {
  if (attempt.source === "favorites") {
    const params = new URLSearchParams({ attempt: attempt.id });
    if (questionId) params.set("question", questionId);
    return `/favorites/practice?${params}`;
  }
  const params = new URLSearchParams({ source: attempt.source, level: attempt.level, year: attempt.year, type: attempt.type, mode: attempt.mode, attempt: attempt.id });
  if (attempt.examTiming === "untimed") params.set("timing", "untimed");
  if (questionId) params.set("question", questionId);
  return `/practice?${params}`;
}
export function studyModeLabel(attempt: StudyAttempt) {
  if (attempt.mode === "practice") return "练习";
  return attempt.examTiming === "untimed" ? "不限时考试" : "限时考试";
}
// Practice drafts don't count until submitted. Exam selections count toward
// progress immediately, without revealing grades before submission.
export function studyProgress(attempt: StudyAttempt) {
  const sections = new Map<QuestionCategory, { category: QuestionCategory; done: number; total: number }>();
  let done = 0, draft = 0;
  for (const { id, category } of attempt.questions) {
    const section = sections.get(category) ?? { category, done: 0, total: 0 };
    const answer = attempt.answers[id];
    section.total++;
    if (answer && (attempt.mode === "exam" || answer.submitted)) {
      section.done++;
      done++;
    } else if (answer) draft++;
    sections.set(category, section);
  }
  const total = attempt.questions.length;
  return { mode: attempt.mode, total, done, draft, empty: total - done - draft, sections: [...sections.values()] };
}
export type StudyProgress = ReturnType<typeof studyProgress>;

export function studyScore(attempt: StudyAttempt) {
  const answers: Partial<Record<string, OptionId>> = {};
  let answered = 0;
  for (const q of attempt.questions) {
    const a = attempt.answers[q.id];
    if (a?.submitted) { answered++; answers[q.id] = a.selectedOptionId; }
  }
  const result = calculatePracticeScore({ ...attempt, fullPaper: attempt.source !== "favorites" && attempt.type === "all" }, answers);
  const gradedAnswered = answered - result.pendingSubmitted;
  return { ...result, answered, gradedAnswered, wrong: gradedAnswered - result.correct };
}

export function questionTrails(data: StudyData) {
  const trails = new Map<string, { correct: boolean | null; everCorrect: boolean; count: number; level: JLPTLevel; category: QuestionCategory }>();
  for (const attempt of [...data.attempts].sort((a, b) => a.createdAt - b.createdAt)) for (const q of attempt.questions) {
    const answer = attempt.answers[q.id];
    if (!answer?.submitted) continue;
    const prior = trails.get(q.id), correct = q.correctOptionId === null ? null : answer.selectedOptionId === q.correctOptionId;
    trails.set(q.id, { correct, everCorrect: Boolean(correct || prior?.everCorrect), count: (prior?.count ?? 0) + 1, level: q.level, category: q.category });
  }
  return trails;
}
export function studySummary(data: StudyData, now?: number) {
  const trails = questionTrails(data), completed = data.attempts.filter(a => a.status === "completed");
  let correct = 0, answered = 0;
  for (const a of data.attempts) { const score = studyScore(a); correct += score.correct; answered += score.gradedAnswered; }
  const days = new Set(data.activityDays);
  let cursor = days.size ? Date.parse(`${studyDay(now ?? Date.now())}T00:00:00+09:00`) : 0, streak = 0;
  if (!days.has(studyDay(cursor))) cursor -= 86400000;
  while (days.has(studyDay(cursor))) { streak++; cursor -= 86400000; }
  let bestStreak = 0, run = 0, previous = 0;
  for (const day of [...days].sort()) { const time = Date.parse(day); run = time - previous === 86400000 ? run + 1 : 1; bestStreak = Math.max(bestStreak, run); previous = time; }
  return { unique: trails.size, mastered: [...trails.values()].filter(q => q.everCorrect).length, completed: completed.length, correct, answered, accuracy: answered ? Math.round(correct / answered * 100) : 0, streak, bestStreak };
}
export function importStudyData(value: unknown): StudyResult {
  if (!isStudyData(value)) return { ok: false, error: "备份格式无效，原记录未修改。" };
  return commit(data => mergeStudyData(data, value));
}
export function mergeStudyData(data: StudyData, value: StudyData): StudyData {
  const attempts = new Map(data.attempts.map(a => [a.id, a]));
  for (const a of value.attempts) { const old = attempts.get(a.id); if (!old || old.status !== "completed" && a.updatedAt > old.updatedAt) attempts.set(a.id, a); }
  return { version: 1, attempts: [...attempts.values()], activityDays: [...new Set([...data.activityDays, ...value.activityDays])].sort() };
}

export function deleteStudyHistory(attemptId: null, expected?: StudyData): StudyResult {
  if (attemptId !== null) return { ok: false, error: "仅支持确认后清空全部做题记录。" };
  const snapshot = readStudySnapshot();
  if (!snapshot.ready || snapshot.error) return { ok: false, error: snapshot.error ?? "正在读取学习记录……" };
  if (expected && JSON.stringify(snapshot.data) !== JSON.stringify(expected)) return { ok: false, error: "本地记录已在其他页面更新，请重新确认删除。" };
  return commit(data => withoutStudyHistory(data));
}
