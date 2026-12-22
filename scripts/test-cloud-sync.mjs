import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { setImmediate as settle } from "node:timers/promises";
import vm from "node:vm";
import ts from "typescript";

const require = createRequire(import.meta.url);
const compiled = new Map();
const paper = {
  id: "N2-2026-vocabulary", level: "N2", year: "2026", typeLabel: "词汇",
  questions: ["q1", "q2"].map(id => ({ id, level: "N2", category: "词汇", correctOptionId: "A", options: [{ id: "A" }, { id: "B" }] })),
};
const ids = data => Array.from(data.favorites.entries, e => e.questionId).sort();

// Exercise the real client, validation, merge and storage code. Only the clock,
// DOM events, localStorage and the network are simulated.
function browser() {
  let time = Date.parse("2026-03-01T06:00:00Z"), sequence = 0;
  const timers = new Map(), storage = new Map(), modules = new Map();
  const localStorage = {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: key => storage.delete(key),
  };
  const window = Object.assign(new EventTarget(), { localStorage });
  const document = Object.assign(new EventTarget(), { visibilityState: "visible" });
  const navigator = { onLine: true };
  const env = {
    window, localStorage, document, navigator, Blob, AbortController, AbortSignal, Intl, URLSearchParams, Event, CustomEvent,
    Date: class extends Date {
      constructor(...args) { super(...(args.length ? args : [time])); }
      static now() { return time; }
    },
    setTimeout(fn, delay) { timers.set(++sequence, { at: time + delay, fn }); return sequence; },
    clearTimeout(id) { timers.delete(id); },
  };
  async function advance(delta) {
    const end = time + delta;
    await settle();
    for (;;) {
      const next = [...timers].sort((a, b) => a[1].at - b[1].at)[0];
      if (!next || next[1].at > end) break;
      timers.delete(next[0]);
      time = next[1].at;
      next[1].fn();
      await settle();
    }
    time = end;
  }
  const calls = [], sessions = [], records = new Map();
  let revision = 0, fault, hold;
  const server = {
    user: "alice",
    beforeUpload: null,
    publish(data) {
      records.set(this.user, { data: structuredClone(data), backup: { revision: "v" + ++revision, savedAt: time, bytes: 123 } });
    },
    get info() { return records.get(this.user)?.backup ?? null; },
    get data() { return records.get(this.user)?.data; },
    failOnce(status) { fault = status; },
    delayOnce() {
      const { promise, resolve } = Promise.withResolvers();
      hold = promise;
      return resolve;
    },
  };
  env.fetch = async (path, { method, body, keepalive }) => {
    const payload = body && JSON.parse(body);
    const action = path.endsWith("/auth") ? "check" : method === "POST" ? "upload" : "download";
    calls.push({ action, payload, keepalive });
    const resume = hold; hold = null;
    if (resume) await resume;
    if (!navigator.onLine) throw TypeError("Offline");
    const result = (status, json = {}) => ({ ok: status === 200, status, json: async () => structuredClone(json) });
    const status = fault; fault = null;
    if (status) return result(status);
    if (action === "check") return result(200, {
      configured: true, user: server.user ? { username: server.user } : null, backup: server.info,
    });
    if (!server.user) return result(401);
    if (action === "download") return path.endsWith("?account=" + server.user) ? result(200, records.get(server.user)) : result(409);
    if (server.beforeUpload) {
      const beforeUpload = server.beforeUpload;
      server.beforeUpload = null;
      beforeUpload();
    }
    if (payload.expectedUsername !== server.user || payload.expectedRevision !== (server.info?.revision ?? null)) return result(409);
    server.publish(payload.data);
    return result(200, { backup: server.info });
  };
  function load(name) {
    if (!name.startsWith("./")) return require(name);
    if (modules.has(name)) return modules.get(name);
    const exports = {};
    modules.set(name, exports);
    if (!compiled.has(name)) {
      const source = readFileSync(new URL(`../src/lib/${name}.ts`, import.meta.url), "utf8");
      compiled.set(name, ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      }).outputText);
    }
    vm.runInNewContext(compiled.get(name), { ...env, exports, require: load });
    return exports;
  }
  const { CloudSync, SYNC_KEY, clearSyncHistory } = load("./cloud-sync");
  const backup = load("./learning-backup"), favorites = load("./favorites-store"), study = load("./study-store");
  const local = () => structuredClone(backup.createLearningBackup().data);
  let sync;
  return {
    local, server, calls, sessions, window, document, navigator, advance, study, storage, SYNC_KEY, clearSyncHistory,
    anotherTab: () => new CloudSync(server.user, server.info, state => sessions.push(state)),
    get sync() { return sync; },
    get actions() { return calls.map(c => c.action); },
    get checkpoint() { return JSON.parse(localStorage.getItem(SYNC_KEY)); },
    async open(username = server.user) {
      sync?.stop();
      sync = new CloudSync(username, server.info, state => { sessions.push(state); sync.stop(); });
      sync.start();
      await settle();
    },
    favorite(id, remove = false) {
      assert.ok((remove ? favorites.removeFavorite(id) : favorites.saveFavorite(id, ["default"])).ok);
      sync?.observe();
    },
    create(mode = "practice") {
      const { attempt, error } = study.createStudyAttempt(paper, mode);
      assert.equal(error, null);
      sync.observe();
      return attempt;
    },
    answer(attempt, completed = false) {
      const answer = { selectedOptionId: "A", submitted: true };
      const result = study.updateStudyAttempt(attempt.id, {
        ...attempt, status: completed ? "completed" : "active", answers: completed ? { q1: answer, q2: answer } : { q1: answer },
      });
      assert.ok(result.ok, result.error);
      sync.observe();
    },
  };
}

test("login downloads a changed revision, reopening reuses it, manual refresh skips an unchanged upload", async () => {
  const e = browser(), remote = e.local();
  remote.display.locale = "ja";
  e.server.publish(remote);
  await e.open();
  assert.equal(e.local().display.locale, "ja");
  assert.equal(e.sync.snapshot().phase, "synced");
  assert.equal(e.checkpoint.revision, e.server.info.revision);
  await e.open();
  e.sync.now();
  await e.advance(600_000);
  assert.deepEqual(e.actions, ["download", "check"]);
  remote.display.locale = "en";
  e.server.publish(remote);
  e.sync.now(); await settle();
  assert.equal(e.local().display.locale, "en");
  assert.deepEqual(e.actions, ["download","check","check","download"]);
});

test("local study updates are immediate, multiple changes flush once at five minutes", async () => {
  const e = browser();
  await e.open();
  const attempt = e.create();
  await e.advance(120_000);
  e.answer(attempt);
  assert.equal(e.local().study.attempts[0].answers.q1.submitted, true);
  assert.equal(e.sync.snapshot().phase, "pending");
  await e.advance(179_999);
  assert.deepEqual(e.actions, []);
  await e.advance(1);
  assert.deepEqual(e.actions, ["upload"]);
  assert.equal(e.server.data.study.attempts[0].answers.q1.submitted, true);
  assert.equal(e.sync.snapshot().phase, "synced");
});

test("finishing practice or exam uploads all answers immediately", async () => {
  for (const mode of ["practice", "exam"]) {
    const e = browser();
    await e.open();
    e.answer(e.create(mode), true);
    await settle();
    assert.equal(e.server.data.study.attempts[0].status, "completed");
    await e.advance(600_000);
    assert.deepEqual(e.actions, ["upload"]);
  }
});

test("favorites debounce and undoing a change before flush does not write", async () => {
  const e = browser();
  await e.open();
  e.favorite("q1"); e.favorite("q2"); e.favorite("q1", true);
  await e.advance(29_999);
  assert.deepEqual(e.actions, []);
  await e.advance(1);
  assert.deepEqual(ids(e.server.data), ["q2"]);
  e.favorite("q3"); e.favorite("q3", true);
  await e.advance(60_000);
  assert.deepEqual(e.actions, ["upload"]);
  e.favorite("q2", true);
  await e.advance(30_000);
  assert.deepEqual(ids(e.server.data), []);
});

test("background and pagehide flush pending work once with keepalive, stopped listeners stay silent", async () => {
  const e = browser();
  await e.open();
  e.favorite("q1");
  e.document.visibilityState = "hidden";
  e.document.dispatchEvent(new Event("visibilitychange"));
  e.window.dispatchEvent(new Event("pagehide"));
  await settle();
  assert.deepEqual(e.actions, ["upload"]);
  assert.equal(e.calls[0].keepalive, true);
  e.sync.stop(); e.favorite("q2");
  e.window.dispatchEvent(new Event("pagehide"));
  await e.advance(600_000);
  assert.deepEqual(e.actions, ["upload"]);
  await e.open();
  assert.deepEqual(ids(e.server.data), ["q1", "q2"]);
});

test("offline changes and server failures retry without losing data", async () => {
  const e = browser();
  await e.open();
  e.navigator.onLine = false; e.favorite("q1");
  await e.advance(300_000);
  assert.equal(e.sync.snapshot().phase, "offline");
  assert.deepEqual(e.actions, []);
  e.navigator.onLine = true;
  e.window.dispatchEvent(new Event("online"));
  await settle();
  assert.deepEqual(ids(e.server.data), ["q1"]);
  e.server.failOnce(503);
  e.favorite("q2"); await e.advance(30_000);
  assert.equal(e.sync.snapshot().phase, "error");
  assert.deepEqual(ids(e.local()), ["q1", "q2"]);
  await e.advance(15_000);
  assert.deepEqual(ids(e.server.data), ["q1", "q2"]);
  assert.equal(e.sync.snapshot().phase, "synced");
});

test("409 resolves using fresh metadata and preserves an unfavorite and independent remote additions", async () => {
  const e = browser();
  e.favorite("q1");
  await e.open();
  e.favorite("q1", true); e.favorite("q2");
  const changed = structuredClone(e.server.data);
  changed.favorites.entries.push({ ...changed.favorites.entries[0], questionId: "q3" });
  e.server.publish(changed);
  await e.advance(30_000);
  assert.deepEqual(e.actions, ["upload", "upload", "check", "download", "upload"]);
  assert.equal(e.calls[1].payload.expectedRevision, "v1");
  assert.equal(e.calls.at(-1).payload.expectedRevision, "v2");
  assert.deepEqual(ids(e.server.data), ["q2", "q3"]);
  assert.deepEqual(ids(e.local()), ["q2", "q3"]);
});

test("edits made during a download and in-flight upload are not overwritten or marked clean", async () => {
  const e = browser(), remote = e.local();
  remote.display.locale = "ja"; e.server.publish(remote);
  const release = e.server.delayOnce();
  await e.open();
  e.favorite("q1");
  release(); await settle();
  assert.deepEqual(ids(e.server.data), ["q1"]);
  assert.equal(e.local().display.locale,"ja");
  const finish = e.server.delayOnce();
  e.favorite("q2"); await e.advance(30_000);
  e.favorite("q3"); finish(); await settle();
  assert.deepEqual(ids(e.server.data), ["q1","q2"]);
  assert.equal(e.sync.snapshot().phase, "pending");
  await e.advance(30_000);
  assert.deepEqual(ids(e.server.data), ["q1","q2","q3"]);
});

test("an expired session keeps local records without attempting further uploads", async () => {
  const e = browser();
  await e.open();
  e.favorite("q1"); e.server.user = null;
  await e.advance(600_000);
  assert.equal(e.sessions.length,1);
  assert.equal(e.sessions[0].user,null);
  assert.deepEqual(e.actions, ["upload"]);
  assert.deepEqual(ids(e.local()), ["q1"]);
});

test("switching accounts blocks implicit reads and uploads until explicit confirmation", async () => {
  const e = browser();
  e.favorite("private"); await e.open();
  e.server.user = "bob"; await e.open();
  assert.equal(e.sync.snapshot().phase,"switch");
  e.sync.now();
  await e.advance(300_000);
  assert.deepEqual(e.actions, ["upload"]);
  assert.equal(e.server.data,undefined);
  e.sync.confirmMerge(); await settle();
  assert.deepEqual(ids(e.server.data), ["private"]);
  assert.equal(e.checkpoint.username, "bob");
});

test("a response from a stopped session cannot update subsequent local state", async () => {
  const e = browser(), remote = e.local();
  remote.display.locale = "ja";
  e.server.publish(remote);
  const release = e.server.delayOnce();
  await e.open(); e.sync.stop(); release(); await settle();
  assert.equal(e.local().display.locale,"zh");
  assert.equal(e.checkpoint.revision,null);
});

test("pause persists, allows manual sync, then resuming uploads pending local changes", async () => {
  const e = browser();
  await e.open(); e.sync.setEnabled(false); e.favorite("q1");
  await e.open();
  e.window.dispatchEvent(new Event("pagehide"));
  await e.advance(300_000);
  assert.deepEqual(e.actions, []);
  assert.equal(e.sync.snapshot().enabled,false);
  e.sync.now(); await settle();
  assert.deepEqual(ids(e.server.data), ["q1"]);
  assert.equal(e.sync.snapshot().enabled,false);
  e.favorite("q2"); await e.advance(30_000);
  assert.deepEqual(ids(e.server.data), ["q1"]);
  e.sync.setEnabled(true); await settle();
  assert.deepEqual(ids(e.server.data), ["q1", "q2"]);
});

test("invalid cloud data and oversized uploads never replace local data or cause an automatic retry loop", async () => {
  const e = browser();
  e.favorite("q1"); e.server.publish({ bad:true });
  await e.open(); await e.advance(600_000);
  assert.equal(e.sync.snapshot().phase,"error");
  assert.deepEqual(e.actions, ["download"]);
  assert.deepEqual(ids(e.local()), ["q1"]);
  const f = browser();
  f.server.failOnce(413); f.favorite("q1"); await f.open(); await f.advance(600_000);
  assert.equal(f.sync.snapshot().phase,"error");
  assert.deepEqual(f.actions, ["upload"]);
  assert.deepEqual(ids(f.local()), ["q1"]);
});

test("local-only history deletion removes the checkpoint copy without deleting cloud history", async () => {
  const e = browser();
  await e.open();
  e.favorite("q1"); e.answer(e.create(), true); await settle();
  assert.equal(e.checkpoint.base.study.attempts.length, 1);
  e.sync.setEnabled(false);
  e.sync.stop();
  assert.ok(e.study.deleteStudyHistory(null).ok);
  e.clearSyncHistory();
  assert.equal(e.checkpoint.base.study.attempts.length,0);
  assert.equal(e.checkpoint.base.study.activityDays.length,0);
  assert.equal(e.checkpoint.revision,null);
  assert.deepEqual(ids(e.checkpoint.base),["q1"]);
  await e.open();
  assert.equal(e.sync.snapshot().phase,"paused");
  e.sync.now(); await settle();
  assert.equal(e.local().study.attempts.length,1);
  assert.equal(e.server.data.study.attempts.length,1);
  assert.equal(e.actions.filter(action => action === "upload").length,1);
});

test("a web lock serializes writes and the second tab skips its redundant upload", async () => {
  const e = browser();
  let queue = Promise.resolve();
  e.navigator.locks = { request: (name, options, operation) => {
    assert.equal(name,e.SYNC_KEY);
    queue = queue.then(() => options.signal.aborted ? undefined : operation());
    return queue;
  } };
  await e.open();
  const other = e.anotherTab();
  other.start(); await settle();
  e.favorite("q1"); other.observe();
  e.window.dispatchEvent(new Event("pagehide"));
  await e.advance(300_000);
  assert.deepEqual(e.actions,["upload"]);
  assert.equal(other.snapshot().phase,"synced");
  assert.deepEqual(ids(e.server.data),["q1"]);
  other.stop();
});

test("rate limits back off for five minutes while local edits continue", async () => {
  const e = browser();
  await e.open();
  e.server.failOnce(429);
  e.favorite("q1"); await e.advance(30_000);
  e.favorite("q2");
  e.window.dispatchEvent(new Event("pagehide"));
  await e.advance(299_999);
  assert.deepEqual(e.actions,["upload"]);
  await e.advance(1);
  assert.deepEqual(ids(e.server.data),["q1","q2"]);
});

test("a checkpoint owned by another tab blocks a stale download", async () => {
  const e = browser(), remote = e.local();
  remote.display.locale = "ja";
  e.server.publish(remote);
  const release = e.server.delayOnce();
  await e.open();
  e.storage.set(e.SYNC_KEY, JSON.stringify({...e.checkpoint, username:"bob"}));
  e.window.dispatchEvent(Object.assign(new Event("storage"), {key:e.SYNC_KEY}));
  release(); await settle();
  assert.equal(e.sync.snapshot().phase,"switch");
  assert.equal(e.local().display.locale,"zh");
  assert.equal(e.checkpoint.username,"bob");
});

test("if an item arrives in v2 and is removed in v3, a 409 retry must not resurrect it", async () => {
  const e = browser();
  e.favorite("original");
  await e.open();
  const v1 = structuredClone(e.server.data);
  e.favorite("local");
  const v2 = structuredClone(v1);
  v2.favorites.entries.push({ ...v1.favorites.entries[0], questionId: "temporary" });
  e.server.publish(v2);
  // This remote deletion races the conditional upload of our merged v2 + local.
  e.server.beforeUpload = () => e.server.publish(v1);
  e.sync.now(); await settle();
  assert.ok(e.actions.filter(action => action === "download").length >= 2);
  assert.equal(e.sync.snapshot().phase,"synced");
  assert.deepEqual(ids(e.local()),["local","original"]);
  assert.deepEqual(ids(e.server.data),["local","original"]);
  assert.equal(e.checkpoint.revision, e.server.info.revision);
});

test("missing browser keys recover their checkpoint records instead of clearing cloud data", async () => {
  const e = browser();
  await e.open();
  e.favorite("q1"); e.answer(e.create(), true); await settle();
  e.sync.stop();
  e.storage.delete(e.study.STUDY_STORAGE_KEY);
  assert.equal(e.local().study.attempts.length, 0);
  await e.open();
  assert.equal(e.local().study.attempts.length, 1);
  assert.deepEqual(ids(e.local()),["q1"]);
  assert.equal(e.server.data.study.attempts.length, 1);
  assert.deepEqual(e.actions, ["upload"]);
});
