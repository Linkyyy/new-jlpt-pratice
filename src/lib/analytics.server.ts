import { createHash } from "node:crypto";
import { loadFavoriteQuestions } from "@/data/imported-papers.server";
import type { AnalyticsAnswer, AnalyticsQuestion, AnalyticsReport, AnalyticsTotals } from "./analytics";
import { features, pages, type Feature, type Page } from "./analytics-features";
import { isRecord } from "./backup-validation";
import { cloudJson, CloudServiceError, handleCloudRequest, queryCloudDatabase, requireCloudSameOrigin } from "./cloud-backup.server";
import { isFeedbackQuestionId } from "./question-feedback";
import { feedbackInput, requireFeedbackAdmin } from "./question-feedback.server";
import { checkApiRateLimit } from "./request-limits";

const dayMs = 86400000;
const jstDay = (ms: number) => Math.floor((ms + 9 * 3600000) / dayMs);
const dateLabel = (day: number) => new Date(day * dayMs).toISOString().slice(0, 10);
const digest = (text: string) => createHash("sha256").update(text).digest("base64url").slice(0, 22);
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

// Also provided in migrations/0003-analytics.sql for offline setup. The primary
// key clusters rows by day without a second index or one write per click.
const createTable = `CREATE TABLE IF NOT EXISTS analytics_batches (
  day INTEGER NOT NULL,
  batch TEXT NOT NULL,
  visitor TEXT NOT NULL,
  received INTEGER NOT NULL,
  views INTEGER NOT NULL,
  clicks INTEGER NOT NULL,
  counters TEXT NOT NULL,
  answers TEXT NOT NULL,
  PRIMARY KEY (day, batch)
) WITHOUT ROWID`;
let setup: Promise<unknown> | undefined;
let nextSweep = 0;
async function prepare(now: number) {
  setup ??= queryCloudDatabase(createTable).catch(error => { setup = undefined; throw error; });
  await setup;
  if (now >= nextSweep) {
    nextSweep = now + 15 * 60000;
    // Limit the cleanup transaction and use the same day index as the report.
    await queryCloudDatabase(`DELETE FROM analytics_batches WHERE (day, batch) IN (
      SELECT day, batch FROM analytics_batches WHERE day < ? ORDER BY day, batch LIMIT 250
    )`, [jstDay(now) - 29]);
  }
}

function invalid(): never {
  throw new CloudServiceError(400, "统计数据格式无效。");
}
function collectCounts(input: unknown, labels: Record<string, string>, prefix: string, counters: Record<string, number>) {
  if (!isRecord(input)) invalid();
  let total = 0;
  for (const [key, value] of Object.entries(input)) {
    if (!Object.hasOwn(labels, key) || typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > 1000) invalid();
    counters[prefix + key] = value;
    total += value;
  }
  return total;
}

function isAnswer(value: unknown): value is AnalyticsAnswer {
  return isRecord(value) && typeof value.attemptId === "string" &&
    (uuid.test(value.attemptId) || /^study-[a-z0-9]{1,16}-[a-z0-9]{1,16}$/.test(value.attemptId)) &&
    isFeedbackQuestionId(value.questionId) && (value.mode === "practice" || value.mode === "exam") &&
    typeof value.selectedOptionId === "string" && /^[ABCD]$/.test(value.selectedOptionId);
}

// Short tuples avoid repeating six field names for each submitted question.
// Keep the canonical metadata at submission time even if the bank changes later.
type QuestionInfo = [
  questionId: string, level: string, category: string, source: AnalyticsQuestion["source"],
  period: string, questionNumber: number | null,
];

async function gradeAnswers(input: unknown) {
  if (!Array.isArray(input) || input.length > 200 || !input.every(isAnswer)) invalid();
  const answers: Record<string, [number, number, QuestionInfo]> = {};
  if (!input.length) return answers;
  const records = await loadFavoriteQuestions([...new Set(input.map(answer => answer.questionId))]);
  const byId = new Map(records.map(item => [item.question.id, item]));
  for (const answer of input) {
    const item = byId.get(answer.questionId);
    // An offline batch can refer to a retired question or an option removed
    // by a bank update. Drop just that submission, keeping the other metrics.
    if (!item || !item.question.options.some(option => option.id === answer.selectedOptionId)) continue;
    const { id, level, category, sourceQuestionNumber, correctOptionId } = item.question;
    // Only keep the outcome. The submitted option and answer key never enter D1.
    const score = correctOptionId === null ? -1 : Number(correctOptionId === answer.selectedOptionId);
    const key = digest(`answer:${answer.attemptId}:${id}`);
    answers[key] ??= [score, Number(answer.mode === "exam"), [
      id, level, category, item.source ?? "original", item.year, sourceQuestionNumber ?? null,
    ]];
  }
  return answers;
}

export function recordAnalytics(request: Request) {
  return handleCloudRequest(async () => {
    requireCloudSameOrigin(request);
    const denied = checkApiRateLimit(request, { scope: "analytics", limit: 30, windowSeconds: 60 });
    if (denied) return denied;
    const { id, visitor, at, views, clicks, answers } = await feedbackInput(request, 48 * 1024);
    const now = Date.now();
    if (typeof id !== "string" || !uuid.test(id) || typeof visitor !== "string" || !uuid.test(visitor)
      || typeof at !== "number" || !Number.isSafeInteger(at) || at < now - 7 * dayMs || at > now + 5 * 60000) invalid();
    const visitorKey = digest("visitor:" + visitor);
    const limited = checkApiRateLimit(request, { scope: "analytics-visitor", key: visitorKey, limit: 120, windowSeconds: 3600 });
    if (limited) return limited;
    const counters: Record<string, number> = {};
    const viewCount = collectCounts(views, pages, "p:", counters);
    const clickCount = collectCounts(clicks, features, "f:", counters);
    const grades = await gradeAnswers(answers);
    if (!viewCount && !clickCount && !Object.keys(grades).length) invalid();
    await prepare(now);
    await queryCloudDatabase(`INSERT INTO analytics_batches (day, batch, visitor, received, views, clicks, counters, answers)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(day, batch) DO NOTHING`, [
      jstDay(at), digest("batch:" + id), visitorKey, now, viewCount, clickCount, JSON.stringify(counters), JSON.stringify(grades),
    ]);
    return cloudJson({ ok: true });
  });
}

// Return only aggregate rows from D1. Count distinct browsers across the
// entire interval independently of the daily counts.
const usageSql = `WITH activity AS (
  SELECT day, visitor, views, clicks, counters FROM analytics_batches WHERE day BETWEEN ? AND ?
)
SELECT 'total' AS kind, NULL AS label, COUNT(DISTINCT visitor) AS visitors, SUM(views) AS views, SUM(clicks) AS clicks FROM activity
UNION ALL
SELECT 'day', day, COUNT(DISTINCT visitor), SUM(views), SUM(clicks) FROM activity GROUP BY day
UNION ALL
SELECT 'key', metric.key, COUNT(DISTINCT visitor), SUM(metric.value), 0
FROM activity, json_each(activity.counters) AS metric GROUP BY metric.key`;

// A retry normally hits the batch primary key. This second safeguard handles
// the same submission being sent in separate batches or on another device.
const scoresSql = `WITH ranked AS (
  SELECT b.day, b.visitor, a.value AS answer,
    ROW_NUMBER() OVER (PARTITION BY a.key ORDER BY b.received, b.batch) AS position
  FROM analytics_batches b, json_each(b.answers) a
  WHERE b.day BETWEEN ? AND ? AND b.answers <> '{}'
), accepted AS (
  SELECT day, visitor, json_extract(answer, '$[0]') AS score, json_extract(answer, '$[1]') AS exam,
    json_extract(answer, '$[2]') AS info
  FROM ranked WHERE position = 1
)
SELECT day, NULL AS info, COUNT(*) AS completed, SUM(score=1) AS correct, SUM(score=0) AS incorrect, SUM(exam) AS exam, 0 AS visitors
FROM accepted GROUP BY day
UNION ALL
SELECT NULL, MAX(info), COUNT(*), SUM(score=1), SUM(score=0), SUM(exam), COUNT(DISTINCT visitor)
FROM accepted GROUP BY json_extract(info, '$[0]')`;

type UsageRow = { kind: "total" | "day" | "key"; label: string | number | null; visitors: number; views: number | null; clicks: number | null };
type ScoreRow = { day: number | null; info: string | null; completed: number; correct: number; incorrect: number; exam: number; visitors: number };

const emptyTotals = (): AnalyticsTotals => ({
  visitors: 0, views: 0, clicks: 0, completed: 0, correct: 0, incorrect: 0, ungraded: 0, practice: 0, exam: 0,
});

export function analyticsReport(request: Request) {
  return handleCloudRequest(async () => {
    const denied = checkApiRateLimit(request, { scope: "analytics-report", limit: 20, windowSeconds: 60 });
    if (denied) return denied;
    await requireFeedbackAdmin(request);
    const interval = new URL(request.url).searchParams.get("days") ?? "7";
    if (!["1", "7", "30"].includes(interval)) throw new CloudServiceError(400, "统计时间范围无效。");
    const now = Date.now(), days = Number(interval), last = jstDay(now), first = last - days + 1;
    await prepare(now);
    const [activity, scores] = await Promise.all([
      queryCloudDatabase<UsageRow>(usageSql, [first, last]),
      queryCloudDatabase<ScoreRow>(scoresSql, [first, last]),
    ]);
    const report: AnalyticsReport = {
      days, from: dateLabel(first), to: dateLabel(last), totals: emptyTotals(), features: [], pages: [], questions: [],
      daily: Array.from({ length: days }, (_, i) => ({ day: dateLabel(first + i), ...emptyTotals() })),
    };
    for (const row of activity) {
      if (row.kind === "key") {
        const label = String(row.label), key = label.slice(2);
        const counts = { count: row.views ?? 0, visitors: row.visitors };
        if (label.startsWith("p:") && Object.hasOwn(pages, key)) report.pages.push({ key: key as Page, ...counts });
        if (label.startsWith("f:") && Object.hasOwn(features, key)) report.features.push({ key: key as Feature, ...counts });
      } else {
        const target = row.kind === "day" ? report.daily[Number(row.label) - first] : report.totals;
        Object.assign(target, { visitors: row.visitors, views: row.views ?? 0, clicks: row.clicks ?? 0 });
      }
    }
    for (const { day, info, visitors, completed, correct, incorrect, exam } of scores) {
      const counts = { completed, correct, incorrect, ungraded: completed - correct - incorrect, exam, practice: completed - exam };
      if (day !== null) {
        Object.assign(report.daily[day - first], counts);
        for (const key of Object.keys(counts) as (keyof typeof counts)[]) report.totals[key] += counts[key];
      } else if (info) {
        const [questionId, level, category, source, period, questionNumber] = JSON.parse(info) as QuestionInfo;
        report.questions.push({ questionId, level, category, source, period, questionNumber, visitors, ...counts });
      }
    }
    report.features.sort((a, b) => b.count - a.count);
    report.pages.sort((a, b) => b.count - a.count);
    report.questions.sort((a, b) => b.completed - a.completed || a.questionId.localeCompare(b.questionId));
    return cloudJson(report);
  });
}
