import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const require = createRequire(import.meta.url);
const source = file => fs.readFileSync(new URL("../" + file, import.meta.url), "utf8");
const compiled = new Map();
const origin = "https://jlpt.example";
const day = 86400000;
const imported = "imported:201407:N3:3:8363:73";
const original = "N5-2026-词汇-1";
const ungraded = "imported:201007:N1:4:6445:91";
const questions = [
  [imported, "N3", "阅读", "201407", "C", 73],
  [original, "N5", "词汇", "2026", "A", null],
  [ungraded, "N1", "听力", "201007", null, 91],
].map(([id, level, category, year, correctOptionId, sourceQuestionNumber]) => ({
  year, source: id === original ? "original" : "imported",
  question: { id, level, category, correctOptionId, sourceQuestionNumber,
    options: (id === ungraded ? ["A", "B", "C"] : ["A", "B", "C", "D"]).map(id => ({ id })) },
}));
const answer = (questionId = imported, selectedOptionId = "C", mode = "practice", attemptId = randomUUID()) =>
  ({ attemptId, questionId, mode, selectedOptionId });

function environment() {
  const db = new DatabaseSync(":memory:");
  db.exec(source("migrations/0001-cloud-backup.sql"));
  let now = Date.parse("2026-02-28T14:59:50Z");
  class Clock extends Date { static now() { return now; } }
  const env = { CLOUDFLARE_ACCOUNT_ID: "local", CLOUDFLARE_D1_DATABASE_ID: "local", CLOUDFLARE_D1_API_TOKEN: "private-test-token", FEEDBACK_ADMIN_USERS: "test_admin" };
  const modules = {};
  let online = true;
  function load(name) {
    if (name === "bank-frequency.server") return {};
    if (name === "@/data/imported-papers.server") return { loadFavoriteQuestions: async ids => questions.filter(row => ids.includes(row.question.id)) };
    if (modules[name]) return modules[name];
    if (!compiled.has(name)) {
      const compilerOptions = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 };
      compiled.set(name, ts.transpileModule(source("src/lib/" + name + ".ts"), { compilerOptions }).outputText);
    }
    const exports = modules[name] = {};
    vm.runInNewContext(compiled.get(name), {
      exports, require: id => id.startsWith("node:") ? require(id) : load(id.replace(/^\.\//, "")),
      process: { env }, Date: Clock, URL, Response, Request, Buffer, Uint8Array, AbortSignal,
      fetch: async (_, options) => {
        if (!online) return Response.json({ success: false }, { status: 503 });
        const { sql, params } = JSON.parse(options.body);
        const results = db.prepare(sql).all(...params);
        return Response.json({ success: true, result: [{ success: true, results }] });
      },
    });
    return exports;
  }
  function user(username) {
    const id = randomUUID(), token = Buffer.from(id.slice(0, 32)).toString("base64url");
    db.prepare("INSERT INTO cloud_users VALUES(?, ?, 'unused', ?)").run(id, username, now);
    db.prepare("INSERT INTO cloud_sessions VALUES(?, ?, ?)").run(createHash("sha256").update(token).digest("hex"), id, now + 90 * day);
    return "jlpt-cloud-session=" + token;
  }
  const api = load("analytics.server"), admin = user("test_admin");
  const visitor = randomUUID();
  const request = (data, headers = {}) => new Request(origin + "/api/analytics", {
    method: "POST", headers: { origin, "content-type": "application/json", ...headers }, body: JSON.stringify(data),
  });
  const send = (body, headers) => api.recordAnalytics(request(body, headers));
  const batch = fields => ({ id: randomUUID(), visitor, at: now, views: { home: 1 }, clicks: { "home.start": 2 }, answers: [], ...fields });
  const get = (days = 7, cookie = admin) => api.analyticsReport(new Request(origin + "/api/analytics?days=" + days, { headers: { cookie } }));
  const report = async days => {
    const res = await get(days);
    assert.equal(res.status, 200);
    assert.match(res.headers.get("cache-control"), /no-store/);
    return res.json();
  };
  const rows = () => db.prepare("SELECT * FROM analytics_batches").all();
  return { db, user, batch, send, get, report, rows, advance(ms) { now += ms; }, connect(value) { online = value; } };
}

test("admin required, empty windows are zero filled, auto-setup matches the rerunnable migration", async () => {
  const e = environment();
  assert.equal((await e.get(7, "")).status, 401);
  assert.equal((await e.get(7, e.user("learner"))).status, 403);
  assert.equal((await e.get("30 OR 1")).status, 400);
  assert.equal((await e.get(31)).status, 400);
  const stats = await e.report(7);
  assert.equal(stats.daily.length, 7);
  assert.equal(stats.from, "2026-02-22");
  assert.equal(stats.to, "2026-02-28");
  assert.equal(stats.totals.views, 0);
  assert.equal(stats.totals.visitors, 0);
  assert.deepEqual(stats.questions, []);
  const migration = source("migrations/0003-analytics.sql");
  e.db.exec(migration);
  const ddl = e.db.prepare("SELECT sql FROM sqlite_schema WHERE name='analytics_batches'").get().sql;
  assert.equal(ddl, migration.trim().replace("IF NOT EXISTS ", "").replace(/;$/, ""));
});

test("one batch one row, retry and repeated synced attempts do not inflate answers, data is minimized", async () => {
  const e = environment();
  const first = answer();
  const event = e.batch({
    username: "private-name", searchText: "private-search",
    answers: [{ ...first, description: "private-note", correct: false }, first, answer(original, "B", "exam", "study-xyz-aa"), answer(ungraded, "A", "exam")],
  });
  for (let i = 0; i < 2; i++) assert.equal((await e.send(event)).status, 200);
  assert.equal(e.rows().length, 1);
  const persisted = JSON.stringify(e.rows());
  for (const secret of [event.id, event.visitor, first.attemptId, "study-xyz-aa", "private-", "selectedOptionId", "correctOptionId"]) assert.ok(!persisted.includes(secret), secret);
  e.advance(1000);
  const second = e.batch({ visitor: randomUUID(), views: { practice: 1 }, clicks: { "practice.submit": 1 }, answers: [{ ...first, selectedOptionId: "D" }, answer(imported, "A")] });
  assert.equal((await e.send(second)).status, 200);
  const report = await e.report(1);
  assert.deepEqual(report.totals, { visitors: 2, views: 2, clicks: 3, completed: 4, correct: 1, incorrect: 2, ungraded: 1, practice: 2, exam: 2 });
  assert.deepEqual(report.questions[0], { questionId: imported, level: "N3", category: "阅读", period: "201407", source: "imported",
    questionNumber: 73, visitors: 2, completed: 2, correct: 1, incorrect: 1, ungraded: 0, practice: 2, exam: 0 });
  assert.equal(report.questions.find(row => row.questionId === ungraded).ungraded, 1);
  assert.equal(report.questions.find(row => row.questionId === original).incorrect, 1);
  assert.deepEqual(report.features[0], { key: "home.start", count: 2, visitors: 1 });
  assert.deepEqual(report.pages.find(row => row.key === "home"), { key: "home", count: 1, visitors: 1 });
  assert.ok(!JSON.stringify(report).includes(e.rows()[0].visitor));
});

test("JST day rollover, delayed delivery, interval-level unique visitors, and retention", async () => {
  const e = environment(), yesterday = e.batch({ answers: [answer()] });
  e.advance(20000);
  assert.equal((await e.send(yesterday)).status, 200);
  assert.equal((await e.send(e.batch())).status, 200);
  const today = await e.report(1);
  assert.equal(today.to, "2026-03-01");
  assert.equal(today.totals.completed, 0);
  const weekly = await e.report();
  assert.equal(weekly.totals.visitors, 1);
  assert.equal(weekly.features[0].visitors, 1);
  assert.equal(weekly.features[0].count, 4);
  assert.equal(weekly.daily.at(-2).completed, 1);
  assert.equal(weekly.daily.at(-1).views, 1);
  e.advance(29 * day);
  assert.equal((await e.report(30)).totals.views, 1);
  assert.equal(e.rows().length, 1);
  e.advance(day);
  assert.equal((await e.report(30)).totals.views, 0);
  assert.equal(e.rows().length, 0);
});

test("a retired question or removed option cannot invalidate the rest of a queued batch", async () => {
  const e = environment();
  const removed = [answer("imported:201407:N3:3:9999:73"), answer(ungraded, "D")];
  assert.equal((await e.send(e.batch({ answers: [...removed, answer()] }))).status, 200);
  assert.equal((await e.send(e.batch({ answers: removed }))).status, 200);
  assert.equal((await e.send(e.batch({ views: {}, clicks: {}, answers: removed }))).status, 400);
  const report = await e.report();
  assert.equal(report.totals.views, 2);
  assert.equal(report.totals.clicks, 4);
  assert.equal(report.totals.completed, 1);
  assert.deepEqual(report.questions.map(row => row.questionId), [imported]);
});

test("reject cross-origin, invalid metric and answer formats, forged dates, and oversized or empty payloads", async () => {
  const e = environment();
  assert.equal((await e.send(e.batch(), { origin: "https://external.example" })).status, 403);
  assert.equal((await e.send(e.batch(), { "content-type": "text/plain" })).status, 415);
  assert.equal((await e.send(e.batch({ extra: "x".repeat(50000) }))).status, 413);
  for (const fields of [
    { visitor: "private-name" }, { id: "secret" }, { views: { unknown: 1 } }, { clicks: { constructor: 1 } },
    { views: {}, clicks: {} }, { views: { home: 0 } }, { clicks: { "home.start": 1001 } }, { clicks: { "home.start": 1.5 } },
    { at: e.batch().at - 8 * day }, { at: e.batch().at + 3600000 },
    { answers: [answer("unknown")] },
    { answers: [answer(original, "E")] }, { answers: [answer(original, "A", "other")] },
    { answers: [answer(imported, "A", "exam", "private-info")] }, { answers: Array(201).fill(answer()) },
  ]) assert.equal((await e.send(e.batch(fields))).status, 400, JSON.stringify(fields).slice(0, 160));
  assert.equal((await e.report()).totals.views, 0);
  assert.equal(e.rows().length, 0);
});

test("the fixed burst guard blocks repeated anonymous writes", async () => {
  const e = environment();
  for (let i = 0; i < 30; i++) assert.equal((await e.send(e.batch())).status, 200);
  const denied = await e.send(e.batch());
  assert.equal(denied.status, 429);
  assert.ok(Number(denied.headers.get("retry-after")) > 0);
  assert.equal(e.rows().length, 30);
});

test("a failed first D1 connection can be retried without a process restart", async () => {
  const e = environment();
  e.connect(false);
  const response = await e.send(e.batch());
  assert.equal(response.status, 503);
  assert.ok(!(await response.text()).includes("private-test-token"));
  e.connect(true);
  assert.equal((await e.send(e.batch())).status, 200);
  assert.equal(e.rows().length, 1);
});
