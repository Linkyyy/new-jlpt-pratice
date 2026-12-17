import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";
import test from "node:test";
import ts from "typescript";

const require = createRequire(import.meta.url), key = "jlpt-practice.preferences.v1";
const compile = name => ts.transpileModule(fs.readFileSync(new URL(`../src/lib/${name}.ts`, import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const terms = {}; vm.runInNewContext(compile("term-study-data"), {exports: terms});
const validation = {}; vm.runInNewContext(compile("backup-validation"), { exports: validation, require: name => name === "./term-study-data" ? terms : require(name) });
const compiled = compile("user-preferences");
function environment(initial) {
  let raw = initial ?? null, writes = 0, fail = false;
  const api = {};
  vm.runInNewContext(compiled, { exports: api, require: name => name === "./backup-validation" ? validation : require(name), window: { localStorage: {
    getItem: name => name === key ? raw : null,
    setItem: (name, value) => { assert.equal(name, key); if (fail) throw new Error("Quota"); writes++; raw = value; },
  } } });
  return { api, raw: () => raw, writes: () => writes, fail: value => { fail = value; } };
}
test("defaults are read-only and chosen home selections, including random, survive reload", () => {
  const e = environment();
  assert.equal(e.api.readUserPreferences().ready, true);
  assert.equal(e.writes(), 0);
  assert.equal(e.api.setUserPreferences("home", { source: "original", level: "N3", year: "random", type: "reading", mode: "exam", examTiming: "untimed" }), true);
  const reloaded = environment(e.raw());
  assert.deepEqual(JSON.parse(JSON.stringify(reloaded.api.readUserPreferences().data.home)), { source: "original", level: "N3", year: "random", type: "reading", mode: "exam", examTiming: "untimed" });
  assert.equal(reloaded.writes(), 0);
});
test("practice and favorite settings persist independently without overwriting selection", () => {
  const e = environment();
  e.api.setUserPreferences("home", { level: "N1", year: "202412" });
  e.api.setUserPreferences("practice", { swipeEnabled: false, buttonsEnabled: false, keyboardEnabled: false, instantFeedback: true, fontSize: 24, mobileFontSize: 20, playbackRate: 1.25 });
  e.api.setUserPreferences("favorites", { mode: "cards", fontSize: 22, sort: "paper", mistakesSort: "recent" });
  const data = environment(e.raw()).api.readUserPreferences().data;
  assert.equal(data.home.level, "N1"); assert.equal(data.home.year, "202412");
  assert.equal(data.practice.swipeEnabled, false); assert.equal(data.practice.instantFeedback, true);
  assert.equal(data.practice.fontSize, 24); assert.equal(data.practice.mobileFontSize, 20); assert.equal(data.practice.playbackRate, 1.25);
  assert.equal(data.favorites.mode, "cards"); assert.equal(data.favorites.sort, "paper"); assert.equal(data.favorites.dueSort, "due");
});
test("mobile passage size is optional and independent of ordinary question text", () => {
  const e = environment();
  assert.equal(e.api.readUserPreferences().data.practice.mobilePassageFontSize, undefined);
  assert.equal(e.api.setUserPreferences("practice", { mobilePassageFontSize: 15 }), true);
  const restored = environment(e.raw()).api.readUserPreferences().data.practice;
  assert.equal(restored.mobilePassageFontSize, 15);
  assert.equal(restored.mobileFontSize, 16);
  for (const invalid of [13, 29, 17.5, "18", null]) {
    assert.equal(e.api.setUserPreferences("practice", { mobilePassageFontSize: invalid }), false);
  }
});
test("home section switches are optional for older preferences and persist independently", () => {
  const e = environment();
  assert.equal(validation.isUserPreferences(e.api.readUserPreferences().data), true);
  assert.equal(e.api.setUserPreferences("home", { showStudySuggestions: false }), true);
  assert.equal(e.api.setUserPreferences("home", { showRecentAttempts: false }), true);
  const reloaded = environment(e.raw());
  assert.equal(reloaded.api.setUserPreferences("home", { showStudySuggestions: true }), true);
  const { home } = environment(reloaded.raw()).api.readUserPreferences().data;
  assert.equal(home.showStudySuggestions, true);
  assert.equal(home.showRecentAttempts, false);
  assert.equal(reloaded.api.setUserPreferences("home", { showRecentAttempts: "false" }), false);
});
test("the floating pen defaults on and older preferences can turn it off and back on", () => {
  const defaults = environment().api.defaultPreferences;
  assert.equal(defaults.practice.passagePenEnabled, true);
  const old = JSON.parse(JSON.stringify(defaults));
  delete old.practice.passagePenEnabled;
  old.practice.fontSize = 22;
  assert.equal(validation.isUserPreferences(old), true);
  const saved = environment(JSON.stringify(old));
  assert.equal(saved.api.setUserPreferences("practice", { passagePenEnabled: false }), true);
  const restored = environment(saved.raw());
  assert.equal(restored.api.readUserPreferences().data.practice.passagePenEnabled, false);
  assert.equal(restored.api.readUserPreferences().data.practice.fontSize, 22);
  assert.equal(restored.api.setUserPreferences("practice", { passagePenEnabled: "false" }), false);
  assert.equal(restored.api.setUserPreferences("practice", { passagePenEnabled: true }), true);
  assert.equal(environment(restored.raw()).api.readUserPreferences().data.practice.passagePenEnabled, true);
});
test("dictionary lookup defaults on and saves the opt-out in practice preferences", () => {
  const defaults = environment().api.defaultPreferences;
  assert.equal(defaults.practice.dictionaryLookupEnabled, true);
  const old = JSON.parse(JSON.stringify(defaults));
  delete old.practice.dictionaryLookupEnabled;
  assert.equal(validation.isUserPreferences(old), true);
  const saved = environment(JSON.stringify(old));
  assert.equal(saved.api.setUserPreferences("practice", { dictionaryLookupEnabled: false }), true);
  assert.equal(environment(saved.raw()).api.readUserPreferences().data.practice.dictionaryLookupEnabled, false);
  assert.equal(saved.api.setUserPreferences("practice", { dictionaryLookupEnabled: "false" }), false);
});

test("lookup level follows each question by default and persists independently of the lookup switch", () => {
  const old = structuredClone(environment().api.defaultPreferences);
  assert.equal(old.practice.dictionaryLookupLevel, "question");
  delete old.practice.dictionaryLookupLevel;
  assert.equal(validation.isUserPreferences(old), true);
  const saved = environment(JSON.stringify(old));
  for (const level of ["N1", "N2", "N3", "N4", "N5", "question"]) {
    assert.equal(saved.api.setUserPreferences("practice", { dictionaryLookupLevel: level }), true);
    saved.api.setUserPreferences("practice", { dictionaryLookupEnabled: false });
    saved.api.setUserPreferences("practice", { dictionaryLookupEnabled: true });
    assert.equal(environment(saved.raw()).api.readUserPreferences().data.practice.dictionaryLookupLevel, level);
  }
  for (const invalid of ["N6", "n5", "", ["N1"], null]) {
    assert.equal(saved.api.setUserPreferences("practice", { dictionaryLookupLevel: invalid }), false);
    old.practice.dictionaryLookupLevel = invalid;
    assert.equal(validation.isUserPreferences(old), false);
  }
});

test("retired listening layouts are ignored without losing playback settings or rewriting storage on read", () => {
  const defaults = environment().api.defaultPreferences;
  assert.equal("listeningLayout" in defaults.practice, false);
  for (const listeningLayout of ["inline", "dialog"]) {
    const legacy = structuredClone(defaults);
    Object.assign(legacy.practice, { listeningLayout, playbackRate: 1.25 });
    assert.equal(validation.isUserPreferences(legacy), true);
    const saved = environment(JSON.stringify(legacy));
    const { data, error } = saved.api.readUserPreferences();
    assert.equal(error, null);
    assert.equal("listeningLayout" in data.practice, false);
    assert.equal(data.practice.playbackRate, 1.25);
    assert.equal(saved.writes(), 0);
    assert.equal(saved.api.setUserPreferences("practice", { dictionaryLookupLevel: "N3" }), true);
    assert.equal("listeningLayout" in JSON.parse(saved.raw()).practice, false);
  }
  assert.equal(validation.isUserPreferences({ ...defaults, practice: { ...defaults.practice, listeningLayout: "floating" } }), false);
});

test("invalid preferences cannot be saved or accepted by the server backup validator", () => {
  const e = environment(); e.api.setUserPreferences("home", { level: "N4" });
  const before = e.raw();
  for (const [section, patch] of [["home", { year: "random", type: "all" }], ["home", { year: "random-bad" }], ["home", { level: "N6" }], ["home", { examTiming: "automatic" }], ["practice", { fontSize: 29 }], ["practice", { playbackRate: 2 }], ["practice", { buttonsEnabled: "false" }], ["favorites", { mode: "memorize" }], ["favorites", { fontSize: 0 }]]) {
    assert.equal(e.api.setUserPreferences(section, patch), false);
    assert.equal(e.raw(), before);
    const data = JSON.parse(before); Object.assign(data[section], patch);
    assert.equal(validation.isUserPreferences(data), false);
  }
});
test("corrupt stored settings are preserved and quota errors can be retried without changing saved bytes", () => {
  const bad = environment("{broken");
  assert.ok(bad.api.readUserPreferences().error);
  assert.equal(bad.api.setUserPreferences("home", { level: "N1" }), false);
  assert.equal(bad.raw(), "{broken");
  const good = environment(); good.api.setUserPreferences("home", { level: "N2" });
  const before = good.raw(); good.fail(true);
  assert.equal(good.api.setUserPreferences("home", { level: "N1" }), false);
  assert.equal(good.raw(), before); assert.equal(good.api.readUserPreferences().data.home.level, "N2");
  good.fail(false); assert.equal(good.api.setUserPreferences("home", { level: "N1" }), true);
  assert.equal(good.api.readUserPreferences().error, null);
});
test("example/preview defaults persist, old preferences remain valid and invalid display flags are rejected", () => {
  const old=JSON.parse(JSON.stringify(environment().api.defaultPreferences));delete old.frequency;
  assert.equal(validation.isUserPreferences(old),true);
  const e=environment(JSON.stringify(old));
  assert.equal(e.api.setUserPreferences('frequency',{examplesExpanded:false}),true);
  let saved=environment(e.raw()).api.readUserPreferences().data;
  assert.equal(saved.frequency.examplesExpanded,false);assert.equal(saved.frequency.previewsExpanded,false);
  assert.equal(e.api.setUserPreferences('frequency',{previewsExpanded:true}),true);
  saved=environment(e.raw()).api.readUserPreferences().data;
  assert.equal(saved.frequency.examplesExpanded,false);assert.equal(saved.frequency.previewsExpanded,true);
  const before=e.raw();assert.equal(e.api.setUserPreferences('frequency',{examplesExpanded:'false'}),false);assert.equal(e.raw(),before);
});
