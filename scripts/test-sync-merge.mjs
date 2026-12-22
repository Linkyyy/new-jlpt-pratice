import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const require = createRequire(import.meta.url);
const compiled = new Map();
function environment() {
  const raw = new Map(), modules = new Map();
  let writes = 0, fail = 0;
  const window = { localStorage: {
    getItem: key => raw.get(key) ?? null,
    removeItem: key => raw.delete(key),
    setItem(key, value) {
      if (++writes === fail) throw Error("Quota exceeded");
      raw.set(key, value);
    },
  } };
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
    vm.runInNewContext(compiled.get(name), { exports, require: load, window, Intl, Date, URLSearchParams });
    return exports;
  }
  return { ...load("./learning-backup"), ...load("./sync-merge"), ...load("./backup-validation"),
    raw, count: () => writes, failWrite: offset => { fail = writes + offset; } };
}

const { mergeSyncBackup, sameBackup, isLearningBackup, createLearningBackup } = environment();
const blank = () => structuredClone(createLearningBackup().data);
const day = "2026-03-12", time = Date.parse(day + "T01:00:00Z");
const favorite = (questionId, ...folderIds) => ({ questionId, folderIds: folderIds.length ? folderIds : ["default"], savedAt: day });
const answer = (selectedOptionId, submitted = true) =>
  ({ selectedOptionId, submitted, ...(submitted ? { submittedAt: time } : {}) });
const attempt = (id, fields = {}) => ({
  id, paperId: "demo", source: "original", level: "N1", year: "2026", type: "all", typeLabel: "全部", periodLabel: "2026",
  mode: "practice", createdAt: time, updatedAt: time, completedAt: null, status: "active", answers: {}, questionIndex: 0,
  deadline: null, elapsedSeconds: 0, timedOut: false, fontSize: 18, questions: ["词汇", "听力"].map((category, i) =>
    ({ id: "q" + i, level: "N1", category, optionIds: ["A","B"], correctOptionId: "A" })),
  ...fields,
});
const term = {
  kind: "word", label: "店", reading: "みせ", pos: "名词", key: JSON.stringify(["word","店","みせ","名词"]),
  meaning: "", usage: "", savedAt: time, updatedAt: time, reviewedAt: null, reviews: 0, status: "pending", groupIds: ["default"],
};

function merge(a, b, base = null) {
  const original = JSON.stringify([a, b, base]);
  assert.ok(isLearningBackup(a) && isLearningBackup(b) && (!base || isLearningBackup(base)));
  const result = structuredClone(mergeSyncBackup(a, b, base));
  assert.ok(isLearningBackup(result));
  assert.equal(original, JSON.stringify([a, b, base]));
  return result;
}

test("timestamps and JSON key order do not trigger uploads, but actual settings changes do", () => {
  const a = blank(), b = structuredClone(a);
  b.exportedAt = "2000-01-01";
  b.preferences.practice = Object.fromEntries(Object.entries(a.preferences.practice).reverse());
  b.display.unused = undefined;
  assert.ok(sameBackup(a, b) && sameBackup(b, a));
  assert.ok(sameBackup(merge(a, b), b));
  b.display.dayColors["7"] = "sky";
  assert.equal(sameBackup(a, b), false);
});

test("first login unions independent records, respects cloud preferences and supports legacy snapshots", () => {
  const a = blank(), b = blank();
  a.favorites.entries.push(favorite("new"));
  a.study.attempts.push(attempt("A"));
  b.study.attempts.push(attempt("B"));
  a.terms.entries.push(term);
  a.display.locale = "ja";
  b.preferences.practice.fontSize = 21;
  b.display.locale = "en";
  const merged = merge(a, b);
  assert.equal(merged.display.locale, "en");
  assert.equal(merged.preferences.practice.fontSize, 21);
  assert.deepEqual(merged.study.attempts.map(at => at.id), ["B", "A"]);
  assert.deepEqual(merged.favorites, a.favorites);
  assert.ok(sameBackup(merge(a, merged), merged));
  delete b.terms; delete b.preferences; delete b.display;
  const legacy = merge(a, b);
  assert.deepEqual(legacy.display, a.display);
  assert.deepEqual(legacy.terms, a.terms);
  assert.deepEqual(legacy.preferences, a.preferences);
});

test("unfavorite and removed folder memberships survive concurrent folder edits and additions", () => {
  const base = blank();
  base.favorites.folders.push({id:"one", name:"课后"}, {id:"two", name:"待定"});
  base.favorites.entries.push(favorite("drop"), favorite("move", "default","one"), favorite("keep","two"));
  const a = structuredClone(base), b = structuredClone(base);
  a.favorites.entries.shift();
  a.favorites.entries[0].folderIds = ["one"];
  a.favorites.folders[1].name = "错题";
  a.favorites.folders.push({id:"three", name:"语法"});
  b.favorites.folders.pop();
  b.favorites.folders.push({id:"other", name:"语法"});
  b.favorites.entries[1].folderIds.push("other");
  b.favorites.entries[2].folderIds = ["default"];
  b.favorites.entries.push(favorite("added", "other"));
  for (const m of [merge(a, b, base), merge(b, a, base)]) {
    assert.equal(m.favorites.folders.length, 3);
    assert.equal(m.favorites.folders.find(f => f.id === "one").name, "错题");
    const id = m.favorites.folders.find(f => f.name === "语法").id;
    const entries = Object.fromEntries(m.favorites.entries.map(e => [e.questionId, e.folderIds]));
    assert.deepEqual(entries, { move: ["one", id], keep: ["default"], added: [id] });
  }
});

test("answers on different devices combine, submitted answers beat newer drafts, completed scores stay fixed", () => {
  const base = blank();
  base.study.attempts.push(attempt("session"));
  const a = structuredClone(base), b = structuredClone(base);
  const local = a.study.attempts[0], remote = b.study.attempts[0];
  local.answers.q0 = answer("A");
  remote.answers.q0 = answer("B", false);
  remote.answers.q1 = answer("B");
  remote.questions[1].correctOptionId = null;
  local.updatedAt += 10;
  const merged = merge(a, b, base).study.attempts[0];
  assert.deepEqual(merged.answers, { q0: answer("A"), q1: answer("B") });
  assert.equal(merged.questions[1].correctOptionId, null);
  remote.answers.q0 = answer("B");
  remote.status = "completed"; remote.completedAt = remote.updatedAt;
  assert.deepEqual(merge(a, b, base).study.attempts[0], remote);
  assert.deepEqual(merge(b, a, base).study.attempts[0], remote);
});

test("one-sided exam edits survive later navigation, but cannot change an already submitted section", () => {
  const base = blank();
  base.study.attempts.push(attempt("exam", {
    mode: "exam", deadline: time + 60000, examStage: "written", answers: { q0: answer("B",false) },
  }));
  const a = structuredClone(base), b = structuredClone(base);
  a.study.attempts[0].answers.q0 = answer("A", false);
  b.study.attempts[0].updatedAt += 1;
  assert.equal(merge(a, b, base).study.attempts[0].answers.q0.selectedOptionId, "A");
  a.study.attempts[0].updatedAt += 100;
  Object.assign(b.study.attempts[0], { examStage: "break", questionIndex: 1 });
  assert.deepEqual(merge(a, b, base).study.attempts[0], b.study.attempts[0]);
});

test("cleared attempts and days stay cleared, independent new attempts survive including a shared study day", () => {
  const base = blank();
  base.study.attempts.push(attempt("old"));
  base.study.activityDays.push(day);
  const a = structuredClone(base), b = blank();
  a.study.attempts[0].answers.q0 = answer("A");
  assert.deepEqual(merge(a, b, base).study, b.study);
  a.study.attempts.push(attempt("new", { answers: { q1: answer("B") } }));
  const m = merge(b, a, base);
  assert.deepEqual(m.study.attempts.map(t => t.id), ["new"]);
  assert.deepEqual(m.study.activityDays, [day]);
  assert.ok(sameBackup(merge(m, m, base), m));
});

test("term review, grouping changes and tombstones are retained", () => {
  const base = blank();
  base.terms.entries.push(term);
  const a = structuredClone(base), b = structuredClone(base);
  Object.assign(a.terms.entries[0], { status: "mastered", reviews: 1, reviewedAt: time + 1, updatedAt: time + 1 });
  b.terms.groups = [{id:"food",name:"食品",updatedAt:time+2}];
  Object.assign(b.terms.entries[0], { groupIds: ["food"], updatedAt: time + 2 });
  const m = merge(a,b,base);
  assert.deepEqual(m.terms.entries[0].groupIds, ["food"]);
  assert.equal(m.terms.entries[0].reviews, 1);
  assert.equal(m.terms.entries[0].status, "mastered");
  b.terms.entries = [];
  b.terms.removed = [{ key: term.key, updatedAt: time + 3 }];
  assert.equal(merge(a,b,base).terms.entries.length, 0);
  assert.equal(merge(a,b).terms.entries.length, 0);
});

test("settings merge at field and design granularity, protecting valid random paper selections", () => {
  const base = blank();
  base.preferences.home.type = "grammar";
  const a = structuredClone(base), b = structuredClone(base);
  a.preferences.home.year = "random";
  b.preferences.home.type = "all";
  a.preferences.practice.fontSize = 24;
  b.preferences.practice.swipeEnabled = false;
  a.display.modes["2"] = "green";
  b.display.modes["7"] = "dark";
  a.display.locale = "en"; b.display.locale = "ja";
  const m = merge(a,b,base);
  assert.equal(m.preferences.home.year,b.preferences.home.year);
  assert.equal(m.preferences.practice.fontSize,24);
  assert.equal(m.preferences.practice.swipeEnabled,false);
  assert.equal(m.display.locale,"ja");
  assert.equal(m.display.modes["2"],"green");
  assert.equal(m.display.modes["7"],"dark");
});

test("sync writes the exact snapshot, including removals, without redundant mutations", () => {
  const e = environment(), before = blank(), after = blank();
  before.favorites.entries.push(favorite("q1"));
  before.study.attempts.push(attempt("history"));
  before.terms.entries.push(term);
  assert.ok(e.applySyncBackup(before).ok);
  assert.ok(e.applySyncBackup(after).ok);
  const writes = e.count();
  assert.ok(sameBackup(e.createLearningBackup().data, after));
  assert.ok(e.applySyncBackup(after).ok);
  assert.equal(e.count(),writes);
  assert.equal(e.applySyncBackup({ ...before, study: {} }).ok,false);
  assert.equal(e.count(),writes);
});

test("a quota failure at any key rolls the entire sync back to the original storage bytes", () => {
  for (let failAt = 1; failAt <= 5; failAt++) {
    const e = environment(), before = blank(), after = blank();
    before.favorites.entries.push(favorite("q1"));
    before.study.attempts.push(attempt("history"));
    before.terms.entries.push(term);
    before.preferences.practice.fontSize = 24;
    before.display.locale = "ja";
    assert.ok(e.applySyncBackup(before).ok);
    const raw = [...e.raw];
    e.failWrite(failAt);
    assert.equal(e.applySyncBackup(after).ok, false);
    assert.deepEqual([...e.raw],raw);
    assert.ok(sameBackup(e.createLearningBackup().data,before));
  }
});
