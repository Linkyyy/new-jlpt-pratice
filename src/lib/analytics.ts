import type { OptionId } from "@/data/practice-question";
import type { LoginReport } from "./login-analytics";
import type { Feature, Page } from "./analytics-features";

export type AnalyticsAnswer = {
  attemptId: string;
  questionId: string;
  mode: "practice" | "exam";
  selectedOptionId: OptionId;
};

export type AnalyticsBatch = {
  id: string;
  visitor: string;
  at: number;
  views: Partial<Record<Page, number>>;
  clicks: Partial<Record<Feature, number>>;
  answers: AnalyticsAnswer[];
};

type AnswerCounts = {
  completed: number;
  correct: number;
  incorrect: number;
  ungraded: number;
  practice: number;
  exam: number;
};

export type AnalyticsTotals = AnswerCounts & {
  visitors: number;
  views: number;
  clicks: number;
};

export type AnalyticsQuestion = AnswerCounts & {
  questionId: string;
  level: string;
  category: string;
  source: "original" | "imported";
  period: string;
  questionNumber: number | null;
  visitors: number;
};

export type AnalyticsReport = {
  login: LoginReport | null;
  days: number;
  from: string;
  to: string;
  totals: AnalyticsTotals;
  daily: (AnalyticsTotals & { day: string })[];
  pages: { key: Page; count: number; visitors: number }[];
  features: { key: Feature; count: number; visitors: number }[];
  questions: AnalyticsQuestion[];
};
