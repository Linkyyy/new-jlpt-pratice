import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import test from "node:test";
import ts from "typescript";
import { frequencyText } from "../src/lib/bank-frequency.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const require = createRequire(import.meta.url);
const modules = new Map();
function load(filename) {
  if (!modules.has(filename)) {
    const exports = {};
    modules.set(filename, exports);
    const output = ts.transpileModule(fs.readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
    vm.runInNewContext(output, { exports, process, require: specifier => {
      if (specifier.startsWith("@/")) return require(path.join(root, "src", specifier.slice(2)));
      if (!specifier.startsWith(".")) return require(specifier);
      const dependency = path.resolve(path.dirname(filename), specifier);
      return path.extname(dependency) ? require(dependency) : load(`${dependency}.ts`);
    } }, { filename });
  }
  return modules.get(filename);
}
const papers = load(path.join(root, "src/data/imported-papers.server.ts"));
const catalog = load(path.join(root, "src/data/bank-catalog.ts"));
const { getExamDuration } = load(path.join(root, "src/data/practice-modes.ts"));
const manifest = require("../src/data/imported-bank/index.json");

test("full exam durations retain the JLPT written and listening totals", () => {
  const written = { 词汇: 25, 语法: 19, 阅读: 22 };
  for (const [level, writtenMinutes, listeningMinutes] of [
    ["N1", 110, 55], ["N2", 105, 50], ["N3", 100, 40], ["N4", 80, 35], ["N5", 60, 30],
  ]) {
    assert.equal(getExamDuration(level, written, false), writtenMinutes * 60, level);
    assert.equal(getExamDuration(level, { 听力: 30 }, false), listeningMinutes * 60, level);
    assert.equal(getExamDuration(level, { ...written, 听力: 30 }, false), (writtenMinutes + listeningMinutes) * 60, level);
  }
});

test("specialty exams shift time from vocabulary to grammar", () => {
  for (const [level, vocabularyMinutes, grammarMinutes] of [
    ["N1", 15, 25], ["N2", 15, 25], ["N3", 25, 30], ["N4", 20, 25], ["N5", 15, 25],
  ]) {
    assert.equal(getExamDuration(level, { 词汇: 25 }, false), vocabularyMinutes * 60, level);
    assert.equal(getExamDuration(level, { 语法: 20 }, false), grammarMinutes * 60, level);
  }
  assert.equal(getExamDuration("N1", { 阅读: 22 }, false), 70 * 60);
});

test("short exams scale by category and actual question count", () => {
  assert.equal(getExamDuration("N1", { 词汇: 20 }, true), 12 * 60);
  assert.equal(getExamDuration("N1", { 阅读: 19 }, true), 61 * 60);
  assert.equal(getExamDuration("N2", { 词汇: 3, 语法: 3, 阅读: 3 }, true), 15 * 60);
  assert.equal(getExamDuration("N2", {}, true), 0);
});

function matchesCompletedSentence(question) {
  const blanks = /_*[★☆]_*|_{2,}/gu;
  const compact = text => frequencyText(text).replace(/[^\p{L}\p{N}ー々]/gu, "");
  const prompt = frequencyText(question.prompt);
  const parts = prompt.split(blanks).map(compact);
  const slots = [...prompt.matchAll(blanks)].map(match => match[0]);
  const options = question.options.map(option => ({ id: option.id, text: compact(option.text) }));
  assert.equal(slots.length, options.length, question.id);
  assert.equal(slots.filter(slot => /[★☆]/u.test(slot)).length, 1, question.id);

  function fillSlot(index, sentence, remaining) {
    if (!sentence.startsWith(parts[index])) return false;
    const afterPart = sentence.slice(parts[index].length);
    if (remaining.length === 0) return afterPart === "";
    return remaining.some((option, i) =>
      (!/[★☆]/u.test(slots[index]) || option.id === question.correctOptionId)
      && afterPart.startsWith(option.text)
      && fillSlot(index + 1, afterPart.slice(option.text.length), remaining.filter((_, j) => i !== j)));
  }

  return fillSlot(0, compact(question.orderedSentence.original), options);
}

test("passage explanations reach practice and favorites with the original analysis and answer keys", async () => {
  const notes = require("../src/data/passage-explanations.zh.json");
  assert.match(notes["imported:201007:N2:2:3189:52"], /血型/);
  assert.match(notes["imported:201507:N1:3:5346:56"], /村/);
  assert.match(notes["imported:201912:N2:3:982:71"], /报名表/);
  const ids = Object.keys(notes);
  const favorites = await papers.loadFavoriteQuestions(ids);
  assert.equal(favorites.length, ids.length);
  for (const { question } of favorites) {
    assert.ok(question.passage || question.media?.images.length, question.id);
    assert.ok(["阅读", "语法"].includes(question.category), question.id);
    assert.equal(question.explanation[0], notes[question.id]);
  }
  for (const [period, level, type] of [["201007", "N2", "grammar"], ["201912", "N2", "reading"]]) {
    const group = catalog.getImportedGroup(level, period, type);
    const original = require(`../src/data/imported-bank/questions/${group.file}`).questions;
    const paper = await papers.loadPracticePaper("imported", level, period, type);
    for (const [index, question] of paper.questions.entries()) {
      const source = original[index];
      const note = notes[source.id];
      const expected = note ? [note, ...source.explanation.filter(text => text !== "该题库未提供解析。")] : source.explanation;
      assert.deepEqual([...question.explanation], expected);
      assert.equal(question.correctOptionId, source.correctOptionId);
    }
  }
});

test("imported sentence-ordering questions include the full Japanese text and a Chinese translation", async () => {
  const explanations = require("../src/data/sentence-ordering-explanations.zh.json");
  const ids = [];
  for (const { level, period } of manifest.groups.filter(group => group.type === "grammar")) {
    const paper = await papers.loadPracticePaper("imported", level, period, "grammar");
    for (const question of paper.questions) {
      if (!/[★☆]/.test(question.prompt)) {
        assert.equal(question.orderedSentence, undefined, question.id);
        continue;
      }
      ids.push(question.id);
      assert.deepEqual(question.orderedSentence, explanations[question.id]);
      assert.match(question.orderedSentence.original, /[ぁ-んァ-ン]/u, question.id);
      assert.doesNotMatch(question.orderedSentence.original, /[_＿★☆]/u, question.id);
      assert.match(question.orderedSentence.translation, /\p{Script=Han}/u, question.id);
      assert.ok(matchesCompletedSentence(question), `Displayed options and ★ must complete the sentence: ${question.id}`);
    }
  }
  assert.deepEqual(ids.sort(), Object.keys(explanations).sort());

  const id = "imported:202412:N2:2:43:43";
  const [{ question }] = await papers.loadFavoriteQuestions([id]);
  assert.match(question.orderedSentence.original, /修理にかかる費用を考えるともう買い替え/);
  assert.match(question.orderedSentence.translation, /微波炉.*维修费.*换台新的/);
});

test("audited answers and repeated passage prompts are fixed in practice and favorites", async () => {
  for (const period of ["202307", "202407"]) {
    const paper = await papers.loadPracticePaper("imported", "N2", period, "grammar");
    for (const number of [49, 50, 51]) {
      const question = paper.questions.find(item => item.sourceQuestionNumber === number);
      assert.ok(question.passage.length > 500);
      assert.equal(frequencyText(question.prompt), `(${number})`);
    }
  }

  const ids = ["imported:202407:N2:2:133:32", "imported:201807:N3:2:7528:54"];
  const [phone, chopsticks] = (await papers.loadFavoriteQuestions(ids)).map(item => item.question);
  assert.equal(phone.correctOptionId, "B");
  assert.equal(phone.options.find(option => option.id === phone.correctOptionId).text, "どれほど");
  assert.match(phone.explanation[0], /正确答案 2「どれほど」/);
  assert.match(chopsticks.explanation[0], /第 19 空/);
  assert.doesNotMatch(chopsticks.explanation[0], /(?:20|21|22|23)\s*空/);
});

test("reported N2 reading and grammar corrections agree with the answer keys", async () => {
  const vocabulary = await papers.loadPracticePaper("imported", "N2", "201712", "vocabulary");
  const fire = vocabulary.questions.find(question => question.id === "imported:201712:N2:1:1541:3");
  assert.equal(fire.correctOptionId, "D");
  assert.equal(fire.options.find(option => option.id === fire.correctOptionId).text, "つよび");
  assert.match(fire.explanation.join(""), /正确答案是选项④「つよび」/);
  assert.doesNotMatch(fire.explanation.join(""), /きょうか/);

  const grammar = await papers.loadPracticePaper("imported", "N2", "202412", "grammar");
  const laundry = grammar.questions.find(question => question.id === "imported:202412:N2:2:40:40");
  assert.equal(laundry.correctOptionId, "D");
  assert.equal(laundry.options.find(option => option.id === laundry.correctOptionId).text, "洗濯するところだった");
  assert.match(laundry.explanation.join(""), /「洗濯するところだった」/);
});

test("full imported papers include listening after the written sections", async () => {
  const paper = await papers.loadPracticePaper("imported", "N2", "202412", "all");
  assert.equal(paper.id, "imported-N2-202412-all");
  assert.equal(paper.typeLabel, "整卷练习");
  assert.equal(paper.questions.length, 101);
  assert.equal(paper.excludedCount, 0);
  assert.equal(paper.questions.slice(0, 30).every(question => question.category === "词汇"), true);
  assert.equal(paper.questions.slice(30, 51).every(question => question.category === "语法"), true);
  assert.equal(paper.questions.slice(51, 71).every(question => question.category === "阅读"), true);
  assert.equal(paper.questions.slice(71).every(question => question.category === "听力" && question.media.audio), true);
  assert.equal(paper.questions[71].media.audio, "audio/202412n2/1.mp3");
});

test("full-paper advertised counts match every imported level and period", async () => {
  const selections = new Map(manifest.groups.map(group => [`${group.level}-${group.period}`, group]));
  for (const { level, period } of selections.values()) {
    const paper = await papers.loadPracticePaper("imported", level, period, "all");
    const count = catalog.getBankCount("imported", level, period, "all");
    assert.equal(count.available, paper.questions.length, `${level}-${period} available`);
    assert.equal(count.excluded, paper.excludedCount, `${level}-${period} excluded`);
    assert.equal(new Set(paper.questions.map(question => question.id)).size, paper.questions.length);
  }
});

test("single listening practice keeps its audio paths and count", async () => {
  const paper = await papers.loadPracticePaper("imported", "N2", "202412", "listening");
  assert.equal(paper.questions.length, 30);
  assert.equal(paper.typeLabel, "听力");
  assert.equal(paper.questions.every(question => question.category === "听力"), true);
  assert.equal(catalog.getBankCount("imported", "N2", "202412", "listening").available, 30);
});

test("original papers retain their actual written questions without invented listening", async () => {
  const paper = await papers.loadPracticePaper("original", "N2", "2026", "all");
  assert.equal(paper.questions.length, 9);
  assert.equal(paper.questions.some(question => question.category === "听力"), false);
  assert.equal(catalog.getBankCount("original", "N2", "2026", "all").available, 9);
  assert.equal((await papers.loadPracticePaper("original", "N2", "2026", "listening")).questions.length, 0);
});

test("mixed favorites still load original, listening and written question IDs in order", async () => {
  const full = await papers.loadPracticePaper("imported", "N2", "202412", "all");
  const original = await papers.loadPracticePaper("original", "N2", "2026", "all");
  const ids = [original.questions[0].id, full.questions[71].id, full.questions[30].id, full.questions[69].id];
  const favorites = await papers.loadFavoriteQuestions([...ids, "invalid-question"]);
  assert.equal(favorites.map(item => item.question.id).join(","), ids.join(","));
  assert.equal(favorites[1].question.media.audio, full.questions[71].media.audio);
  assert.equal(favorites[3].question.media.images[0], "pic/220241270.jpg");
  assert.equal(favorites[0].source, "original");
  assert.equal(favorites[1].source, "imported");
});

test("nested exams preserve the written import and include all graded listening questions in full papers and favorites", async () => {
  const report = require("../docs/exam-bank-import-2026-10-22.json");
  let count = 0, listeningCount = 0, excluded = 0;
  const selected = [];
  for (const {level, period, available, unavailable} of report.papers) {
    const paper = await papers.loadPracticePaper("imported", level, period, "all");
    const written = paper.questions.slice(0, available);
    const listening = (await papers.loadPracticePaper("imported", level, period, "listening")).questions;
    assert.equal(listening.length, level === "N3" ? 28 : 30, `${level}/${period}`);
    assert.deepEqual(paper.questions.slice(available), listening);
    for (const question of listening) {
      assert.equal(question.category, "听力");
      assert.ok(question.media?.audio);
      assert.ok(question.options.some(option => option.id === question.correctOptionId), question.id);
    }
    assert.equal(paper.excludedCount, unavailable, `${level}/${period}`);
    assert.equal(written.some(question => question.category === "听力" || question.media?.audio), false);
    for (const question of written) {
      assert.match(question.id, /^imported:\d{6}:N[1-3]:[1-3]:\d+:\d+$/);
      assert.equal(question.options.length, 4);
      assert.ok(question.prompt.trim());
      if (question.category === "阅读") assert.ok(question.passage?.trim() || question.media?.images.length);
      assert.doesNotMatch(JSON.stringify(question), /MOJiTest_URL/);
    }
    selected.push(written[0].id, written.at(-1).id, listening.at(-1).id);
    count += written.length; listeningCount += listening.length; excluded += paper.excludedCount;
  }
  assert.equal(count, 557); assert.equal(listeningCount, 236); assert.equal(excluded, 0);
  assert.equal((await papers.loadFavoriteQuestions(selected)).map(item => item.question.id).join(","), selected.join(","));
  const july = await papers.loadPracticePaper("imported", "N1", "202507", "vocabulary");
  assert.match(july.questions[0].prompt, /<u>余暇<\/u>/);
  assert.equal(july.questions[0].correctOptionId, "B");
  assert.equal(july.questions[0].options[1].text, "よか");
});
