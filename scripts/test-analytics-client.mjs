import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const require = createRequire(import.meta.url);
const cache = new Map();
const prefix = "jlpt-practice.metrics.batch.";
const makeStorage = () => Object.create({
  getItem(key) { return this[key] ?? null; },
  setItem(key, value) { this[key] = value; },
  removeItem(key) { delete this[key]; },
});
function client(storage = makeStorage()) {
  const loaded = new Map(), calls = [];
  const navigator = { onLine: true };
  const document = new EventTarget(), window = Object.assign(new EventTarget(), { localStorage: storage });
  let now = Date.parse("2026-05-01T14:59:58Z"), status = 200;
  function load(id) {
    if (!id.startsWith("./")) return require(id);
    if (loaded.has(id)) return loaded.get(id);
    if (!cache.has(id)) {
      const source = readFileSync(new URL("../src/lib/" + id + ".ts", import.meta.url), "utf8");
      const compilerOptions = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 };
      cache.set(id, ts.transpileModule(source, { compilerOptions }).outputText);
    }
    const exports = {};
    loaded.set(id, exports);
    vm.runInNewContext(cache.get(id), {
      window, document, localStorage: storage, navigator, crypto, URLSearchParams, Intl,
      exports, require: load, AbortController, setTimeout, clearTimeout,
      Date: class extends Date { static now() { return now; } },
      fetch: async (path, opts) => {
        calls.push({ path, ...opts, data: JSON.parse(opts.body) });
        if (status === 0) throw new Error("Offline");
        return { status, ok: status === 200 };
      },
    });
    return exports;
  }
  return {
    api: load("./analytics-client"), tracker: load("./analytics-tracker"), store: load("./study-store"),
    calls, storage, navigator, document, batches: () => Object.keys(storage).filter(key => key.startsWith(prefix)),
    tick(ms) { now += ms; }, respond(code) { status = code; },
  };
}
const questionId = "N5-2026-词汇-1";
const answer = { questionId, mode: "practice", attemptId: crypto.randomUUID(), selectedOptionId: "B" };

test("classifies routes without keeping search terms, paths, or admin activity", async () => {
  const c = client();
  const params = new URLSearchParams("mode=exam&q=private");
  assert.equal(c.tracker.pageKey("/feedback/analytics", params), null);
  assert.equal(c.tracker.pageKey("/old/practice", params), "exam");
  assert.equal(c.tracker.pageKey("/history/private", params), "detail");
  c.api.trackPage("detail");
  c.api.trackClick("home.start");
  c.api.trackClick("home.start");
  c.api.trackClick("private");
  c.api.trackPage("constructor");
  c.api.trackSubmissions([answer, { ...answer, questionId: "private" }, { ...answer, notes: "private" }]);
  assert.equal(c.calls.length, 0);
  await c.api.flushAnalytics();
  assert.equal(c.calls.length, 1);
  const request = c.calls[0];
  assert.equal(request.path, "/api/analytics");
  assert.equal(request.credentials, "omit");
  assert.equal(request.referrerPolicy, "origin");
  assert.doesNotMatch(request.body, /private|constructor/);
  assert.deepEqual(request.data.views, { detail: 1 });
  assert.deepEqual(request.data.clicks, { "home.start": 2 });
  assert.deepEqual(request.data.answers, [answer]);
  assert.equal(c.batches().length, 0);
});

test("retries immutable batches across reloads while a second tab cannot steal an open one", async () => {
  const a = client();
  a.api.trackClick("practice.submit");
  const b = client(a.storage);
  await b.api.flushAnalytics(false);
  assert.equal(b.calls.length, 0);
  a.respond(503);
  await a.api.flushAnalytics();
  b.api.trackPage("home");
  await b.api.flushAnalytics(false);
  assert.equal(b.calls[0].body, a.calls[0].body);
  await b.api.flushAnalytics();
  assert.equal(b.calls.length, 2);
  assert.notEqual(b.calls[1].data.id, a.calls[0].data.id);
  assert.equal(b.calls[1].data.visitor, a.calls[0].data.visitor);
  assert.equal(b.batches().length, 0);
});

test("offline batches are split at JST midnight, kept bounded, and expire", async () => {
  const c = client();
  c.navigator.onLine = false;
  c.api.trackPage("practice");
  c.tick(3000);
  c.api.trackSubmissions(Array.from({length:201}, () => answer));
  await c.api.flushAnalytics();
  assert.equal(c.calls.length, 0);
  assert.equal(c.batches().length, 4);
  c.navigator.onLine = true;
  await c.api.flushAnalytics();
  assert.deepEqual(c.calls.map(r => r.data.answers.length), [0,100,100,1]);
  c.respond(0);
  for (let i = 0; i < 15; i++) {
    c.api.trackPage("classic");
    await c.api.flushAnalytics();
  }
  assert.equal(c.batches().length, 12);
  c.tick(7 * 86400000);
  await c.api.flushAnalytics();
  assert.equal(c.batches().length, 0);
});

test("opting out erases anonymous data only and browser-level privacy signals are respected", async () => {
  const c = client();
  c.storage.setItem("study", "kept");
  c.navigator.globalPrivacyControl = true;
  c.api.trackPage("practice");
  assert.equal(c.batches().length, 0);
  c.navigator.globalPrivacyControl = false;
  c.api.trackPage("practice");
  assert.equal(c.batches().length, 1);
  c.api.setAnalyticsEnabled(false);
  c.api.trackSubmissions([answer]);
  await c.api.flushAnalytics();
  assert.equal(c.calls.length, 0);
  assert.equal(c.batches().length, 0);
  assert.equal(c.storage.getItem("jlpt-practice.metrics.visitor"), null);
  assert.equal(c.storage.getItem("study"), "kept");
  assert.equal(client(c.storage).api.analyticsEnabled(), false);
});

test("only newly committed practice answers and completed exam answers count, never restores or failed writes", async () => {
  const c = client();
  const paper = {
    id: "N5-2026-vocabulary", year: "2026", level: "N5", typeLabel: "词汇",
    questions: [{id: questionId, category: "词汇", level:"N5", correctOptionId:"A", options:[{id:"A"},{id:"B"}]}],
  };
  const record = (attempt, status, submitted) => c.store.updateStudyAttempt(attempt.id, {
    answers: { [questionId]: {selectedOptionId:"B", submitted} }, status, questionIndex:0,
    deadline:null, elapsedSeconds:0, timedOut:false, fontSize:18,
    ...(attempt.mode === "exam" ? { examStartedAt: attempt.createdAt } : {}),
  });
  c.store.subscribeSubmissions(c.api.trackSubmissions);
  const practice = c.store.createStudyAttempt(paper,"practice").attempt;
  assert.ok(record(practice,"active",false).ok);
  assert.equal(c.batches().length, 0);
  assert.ok(record(practice,"active",true).ok);
  assert.ok(record(practice,"completed",true).ok);
  const exam = c.store.createStudyAttempt(paper,"exam","untimed").attempt;
  assert.ok(record(exam,"active",false).ok);
  await c.api.flushAnalytics();
  assert.deepEqual(c.calls[0].data.answers, [{...answer, attemptId: practice.id}]);
  assert.ok(record(exam,"completed",true).ok);
  assert.ok(c.store.importStudyData(c.store.readStudySnapshot().data).ok);
  await c.api.flushAnalytics();
  assert.deepEqual(c.calls[1].data.answers, [{...answer, mode:"exam", attemptId: exam.id}]);
  const failing = c.store.createStudyAttempt(paper,"practice").attempt;
  c.storage.setItem = () => { throw new Error("Full"); };
  assert.equal(record(failing,"active",true).ok,false);
  await c.api.flushAnalytics();
  assert.equal(c.calls.length, 2);
});

test("device IDs are persisted only after sign-in and kept separate from UV and anonymous usage", async () => {
  const c = client(), key = "jlpt-practice.metrics.login-device";
  c.navigator.doNotTrack = "1";
  assert.equal(c.api.loginDeviceHeaders()["X-JLPT-Device"], undefined);
  c.navigator.doNotTrack = "0";
  c.navigator.maxTouchPoints = 5;
  c.navigator.userAgent = "Macintosh";
  const headers = c.api.loginDeviceHeaders(), id = headers["X-JLPT-Device"];
  assert.equal(headers["X-JLPT-Touch-Mac"], "1");
  assert.equal(c.storage.getItem(key), null);
  c.api.confirmLoginDevice(id);
  assert.equal(c.storage.getItem(key), id);
  const otherTab = client(c.storage);
  assert.equal(otherTab.api.loginDeviceHeaders()["X-JLPT-Device"], id);
  c.api.trackPage("home");
  await c.api.flushAnalytics();
  assert.notEqual(c.calls[0].data.visitor, id);
  assert.ok(!JSON.stringify(c.calls[0]).includes(id));
  c.api.setAnalyticsEnabled(false);
  otherTab.api.confirmLoginDevice(id);
  assert.equal(c.storage.getItem(key), null);
  assert.equal(otherTab.api.loginDeviceHeaders()["X-JLPT-Device"], undefined);
  c.api.setAnalyticsEnabled(true);
  assert.notEqual(c.api.loginDeviceHeaders()["X-JLPT-Device"], id);
});

test("a long-lived signed-in tab rechecks only on use after a JST day change or opt-in", async () => {
  const c = client();
  let calls = 0;
  const stop = c.api.watchLoginActivity(async () => { calls++; });
  c.document.dispatchEvent(new Event("click"));
  c.tick(3000);
  c.document.hidden = true;
  c.document.dispatchEvent(new Event("visibilitychange"));
  assert.equal(calls, 0);
  c.document.hidden = false;
  c.document.dispatchEvent(new Event("visibilitychange"));
  c.document.dispatchEvent(new Event("keydown"));
  assert.equal(calls, 1);
  c.api.setAnalyticsEnabled(false);
  c.tick(86400000);
  c.document.dispatchEvent(new Event("click"));
  assert.equal(calls, 1);
  c.api.setAnalyticsEnabled(true);
  assert.equal(calls, 2);
  stop();
  c.tick(86400000);
  c.document.dispatchEvent(new Event("click"));
  assert.equal(calls, 2);
});
