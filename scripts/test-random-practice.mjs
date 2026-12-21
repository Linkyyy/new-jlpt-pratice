import assert from "node:assert/strict";
import { createHash, webcrypto } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import test from "node:test";
import ts from "typescript";

const root = fileURLToPath(new URL("..", import.meta.url)), require = createRequire(import.meta.url), modules = new Map();
function load(filename) {
  if (!modules.has(filename)) {
    const exports = {}; modules.set(filename, exports);
    const output = ts.transpileModule(fs.readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
    vm.runInNewContext(output, { exports, process, URLSearchParams, crypto: webcrypto, require: specifier => {
      if (specifier.startsWith("@/")) {
        const dependency = path.join(root, "src", specifier.slice(2));
        return path.extname(dependency) ? require(dependency) : load(`${dependency}.ts`);
      }
      if (!specifier.startsWith(".")) return require(specifier);
      const dependency = path.resolve(path.dirname(filename), specifier);
      return path.extname(dependency) ? require(dependency) : load(`${dependency}.ts`);
    } }, { filename });
  }
  return modules.get(filename);
}
const random = load(path.join(root, "src/data/random-practice.ts"));
const catalog = load(path.join(root, "src/data/bank-catalog.ts"));
const papers = load(path.join(root, "src/data/imported-papers.server.ts"));
const article = load(path.join(root, "src/app/practice/article-questions.ts"));
const { firstInstructionIds } = load(path.join(root, "src/app/practice/question-overview-format.ts"));
const restore = load(path.join(root, "src/lib/restore-practice-paper.ts"));
const validation = load(path.join(root, "src/lib/backup-validation.ts"));
const collections = load(path.join(root, "src/app/favorites/collection-practice.ts"));
const digits = number => number.toString(16).padStart(32, "0");
const seed = number => `random-v3-${digits(number)}`;
const ids = questions => questions.map(question => question.id).join("|");

function collectionQuestion(number, category, part, fields = {}) {
  return { id: `imported:202412:N2:1:${number}:${number}`, level: "N2", category, instruction: `問題 ${part}`, sourceQuestionNumber: number, ...fields };
}

test("instructions open only on the first question of each answer-card group across a full paper", () => {
  const questions = [1, 2, 3, 4].flatMap(type => require(`../src/data/imported-bank/questions/202607-N1-${type}.json`).questions);
  const open = firstInstructionIds({ questions, level: "N1", year: "202607", source: "imported" });
  assert.deepEqual(questions.filter(q => open.has(q.id)).map(q => q.sourceQuestionNumber),
    [1, 7, 14, 20, 26, 36, 41, 45, 49, 57, 60, 62, 65, 67, 72, 78, 83, 94]);
});

test("shuffled instruction defaults follow internal grouping, not the year or original question number", () => {
  const questions = [
    collectionQuestion(11, "词汇", 2),
    collectionQuestion(26, "词汇", 3, { instruction: undefined }),
    collectionQuestion(7, "词汇", 2, { id: "imported:202307:N2:1:7:7" }),
    collectionQuestion(23, "词汇", 3),
  ];
  const randomSubtypes = Object.fromEntries(questions.map((q, i) => [q.id, { index: i % 2, label: `问题${2 + i % 2}` }]));
  const open = firstInstructionIds({ questions, level: "N2", year: seed(1), randomSubtypes });
  assert.deepEqual([...open], [questions[0].id, questions[3].id]);
});

test("a flat collection shows each instruction once per level and category, even for interleaved questions", () => {
  const questions = [
    collectionQuestion(80, "听力", 1),
    collectionQuestion(4, "词汇", 1),
    collectionQuestion(3, "词汇", 1, { level: "N1" }),
    collectionQuestion(70, "听力", 1, { id: "imported:202307:N2:4:70:70", instruction: "問題１　" }),
  ];
  const open = firstInstructionIds({ questions, source: "favorites", level: "混合", year: "" });
  assert.deepEqual([...open], questions.slice(0, 3).map(q => q.id));
});

test("collection modes retain default priorities and limit only to supported counts", () => {
  const { collectionPracticeOrder, collectionPracticeLimit } = collections;
  assert.equal(collectionPracticeOrder("favorites", null), "paper");
  assert.equal(collectionPracticeOrder("mistakes", "unknown"), "wrong");
  assert.equal(collectionPracticeOrder("due", null), "due");
  assert.equal(collectionPracticeOrder("mistakes", "random"), "random");
  assert.equal(collectionPracticeLimit("random", undefined), "20");
  assert.equal(collectionPracticeLimit("random", "all"), "all");
  assert.equal(collectionPracticeLimit("wrong", "1000"), "all");
});

test("collection priorities rank across types and keep shared material in source order", () => {
  const vocab = collectionQuestion(1, "词汇", 1);
  const grammar = collectionQuestion(31, "语法", 7);
  const first = collectionQuestion(61, "阅读", 11, { passage: "Shared material" });
  const second = collectionQuestion(62, "阅读", 11, { passage: "Shared material", instruction: undefined });
  const pool = Object.freeze([second, grammar, vocab, first]);
  const insights = new Map([
    [second.id, { wrongCount: 8, dueAt: 30, lastAnsweredAt: 10 }],
    [vocab.id, { wrongCount: 3, dueAt: 10, lastAnsweredAt: 20 }],
    [grammar.id, { wrongCount: 1, dueAt: 20, lastAnsweredAt: 30 }],
  ]);
  const select = order => collections.selectCollectionQuestions(pool, insights, order, "all", "");
  assert.equal(ids(select("wrong")), ids([first, second, vocab, grammar]));
  assert.equal(ids(select("recent")), ids([grammar, vocab, first, second]));
  assert.equal(ids(select("due")), ids([vocab, grammar, first, second]));
  assert.equal(collections.collectionOverviewGroups(select("wrong"), false), undefined);
  assert.equal(collections.collectionOverviewGroups(select("paper"), false).get(second.id).label, "问题11");
  assert.equal(ids(pool), ids([second, grammar, vocab, first]));
});

test("mixed collection random practice balances source sections and preserves the same order in the card", () => {
  const specifications = [
    ["词汇", 1, "N1"], ["词汇", 1, "N3"], ["词汇", 2, "N1"], ["词汇", 10, "N1"], ["语法", 7, "N2"],
  ];
  const pool = specifications.flatMap(([category, part, level], index) =>
    Array.from({ length: 8 }, (_, offset) => {
      const number = 10 * index + offset + 1;
      const period = offset % 2 ? "202407" : "202412";
      return collectionQuestion(number, category, part, { level, id: `imported:${period}:${level}:1:${number}:${number}` });
    })).reverse();
  const select = number => collections.selectCollectionQuestions(pool, new Map(), "random", "10", seed(number));
  const selected = select(2);
  assert.equal(selected.length, 10);
  assert.equal(new Set(selected.map(question => question.id)).size, 10);
  assert.equal(ids(select(2)), ids(selected));
  assert.notEqual(ids(select(3)), ids(selected));
  const card = collections.collectionOverviewGroups(selected, true);
  const visible = Array.from(selected, question => card.get(question.id).label);
  assert.deepEqual(visible, specifications.flatMap(([, part, level]) => [`${level} · 问题${part}`, `${level} · 问题${part}`]));
});

test("collection practice limits keep a boundary passage whole and can use the whole filtered pool", () => {
  const pool = [
    ...Array.from({ length: 9 }, (_, index) => collectionQuestion(index + 1, "词汇", 1)),
    collectionQuestion(10, "阅读", 11, { passage: "Two questions" }),
    collectionQuestion(11, "阅读", 11, { passage: "Two questions" }),
  ];
  assert.equal(ids(collections.selectCollectionQuestions(pool, new Map(), "paper", "10", "")), ids(pool));
  assert.equal(collections.selectCollectionQuestions(pool.slice(0, 5), new Map(), "random", "20", seed(3)).length, 5);
});

test("random period validation accepts only the sentinel or a bounded seed and generated rounds are unique", () => {
  assert.equal(random.isRandomPeriod("random"), true);
  assert.equal(random.isRandomPeriod(seed(1)), true);
  assert.equal(random.isRandomPeriod(`random-${digits(1)}`), true);
  assert.equal(random.isRandomPeriod(`random-v2-${digits(1)}`), true);
  for (const value of ["", "202412", "random-", "random-../", `random-${"f".repeat(33)}`, `random-v2-${"g".repeat(32)}`, `random-v4-${digits(1)}`]) assert.equal(random.isRandomPeriod(value), false);
  const rounds = Array.from({ length: 20 }, () => random.createRandomPeriod());
  assert.equal(new Set(rounds).size, rounds.length);
  assert.ok(rounds.every(round => round.startsWith("random-v3-") && random.isRandomPeriod(round)));
  assert.equal(catalog.formatPeriod(seed(1)), "随机练习");
});

test("random pools aggregate only the selected source, level and category across real periods", async () => {
  for (const source of ["original", "imported"]) for (const type of ["vocabulary", "grammar", "reading", "listening"]) {
    const periods = catalog.getBankPeriods(source, "N2");
    const count = catalog.getBankCount(source, "N2", "random", type);
    assert.equal(count.available, periods.reduce((sum, period) => sum + catalog.getBankCount(source, "N2", period, type).available, 0));
    const paper = await papers.loadPracticePaper(source, "N2", seed(1), type);
    assert.ok(paper.questions.every(question => question.level === "N2" && question.category === ({ vocabulary: "词汇", grammar: "语法", reading: "阅读", listening: "听力" })[type]));
    assert.ok(paper.questions.every(question => source === "imported" ? question.id.startsWith("imported:") : !question.id.startsWith("imported:")));
    assert.equal(new Set(paper.questions.map(question => question.id)).size, paper.questions.length);
    assert.ok(paper.questions.length <= count.available);
  }
  assert.equal((await papers.loadPracticePaper("original", "N2", seed(1), "vocabulary")).questions.length, 6);
  await assert.rejects(papers.loadPracticePaper("imported", "N2", seed(1), "all"));
  await assert.rejects(papers.loadPracticePaper("imported", "N2", "random", "vocabulary"));
});

test("fixed seeds reproduce selection and order, new seeds vary the round, and source questions stay unchanged", async () => {
  const first = await papers.loadPracticePaper("imported", "N2", seed(1), "vocabulary");
  const same = await papers.loadPracticePaper("imported", "N2", seed(1), "vocabulary");
  const different = await papers.loadPracticePaper("imported", "N2", seed(2), "vocabulary");
  assert.equal(first.questions.length, 20);
  assert.equal(ids(first.questions), ids(same.questions));
  assert.notEqual(ids(first.questions), ids(different.questions));
  assert.ok(new Set(first.questions.map(random.questionPeriod)).size > 1);
  const originals = await papers.loadFavoriteQuestions(first.questions.map(question => question.id));
  assert.equal(JSON.stringify(first.questions), JSON.stringify(originals.map(item => item.question)));
});

test("different source sessions share a subtype and N2 vocabulary distributes its 20 questions across all six subtypes", async () => {
  const expected = ["问题1", "问题2", "问题3", "问题4", "问题5", "问题6"];
  for (const number of [1, 2, 9, 25]) {
    const paper = await papers.loadPracticePaper("imported", "N2", seed(number), "vocabulary");
    const counts = new Map();
    const labels = Array.from(paper.questions, question => paper.randomSubtypes[question.id].label);
    for (const label of labels) counts.set(label, (counts.get(label) ?? 0) + 1);
    assert.deepEqual([...counts.keys()], expected);
    assert.deepEqual(labels, [...counts].flatMap(([label, count]) => Array(count).fill(label)));
    assert.deepEqual([...counts.values()].sort(), [3, 3, 3, 3, 4, 4]);
    assert.ok(expected.some(label => new Set(paper.questions.filter(question => paper.randomSubtypes[question.id].label === label).map(random.questionPeriod)).size > 1));
  }
});

test("source problem numbers override instruction wording and sort numerically across sessions", () => {
  const pool = [
    ["202412", "問題10 読み方"],
    ["202407", "問題2 読み方"],
    ["202412", "<p>問題&nbsp;１　使い方</p>"],
    ["202407", "问题1 読み方"],
  ].map(([period, instruction], index) => ({
    id: `imported:${period}:N2:1:1:${index + 1}`, level: "N2", category: "词汇", instruction,
  }));
  const { questions, randomSubtypes } = random.selectRandomPractice(pool, seed(1));
  assert.deepEqual(Array.from(questions, question => randomSubtypes[question.id].label), ["问题1", "问题1", "问题2", "问题10"]);
});

test("question shortages are redistributed and reading quotas use whole passages", () => {
  const makeGroup = (part, passage, size) => Array.from({ length: size }, (_, index) => ({
    id: `imported:202412:N2:3:${passage}:${index + 1}`, level: "N2", category: "阅读",
    instruction: `<p>問題&nbsp;${part}</p>`, passage, prompt: "Question",
  }));
  const pool = [
    ...Array.from({ length: 12 }, (_, index) => makeGroup("１０", String(index + 1), 1)).flat(),
    ...makeGroup("１１", "13", 3),
    ...makeGroup("１４", "14", 2), ...makeGroup("１４", "15", 2), ...makeGroup("１４", "16", 2),
  ];
  const { questions, randomSubtypes } = random.selectRandomPractice(pool, seed(5), 12);
  const counts = Array.from(questions, question => randomSubtypes[question.id].label);
  assert.equal(counts.length, 12);
  assert.equal(counts.filter(label => label === "问题10").length, 5);
  assert.equal(counts.filter(label => label === "问题11").length, 3);
  assert.equal(counts.filter(label => label === "问题14").length, 4);
});

test("a missing listening heading between the same source subtype inherits that subtype", async () => {
  const paper = await papers.loadPracticePaper("imported", "N2", "202112", "listening");
  const pool = paper.questions.slice(-3);
  // Old saved papers may still lack the heading now present in the bank.
  pool[1] = { ...pool[1], instruction: undefined };
  const { questions, randomSubtypes } = random.selectRandomPractice(pool, seed(6));
  assert.equal(questions.length, 3);
  assert.ok(questions.every(question => randomSubtypes[question.id].label === "问题5"));
});

test("reading, long grammar and shared listening groups are complete, adjacent and in their original order", async () => {
  for (const type of ["reading", "grammar", "listening"]) {
    const pools = await Promise.all(catalog.getBankPeriods("imported", "N2").map(period => papers.loadPracticePaper("imported", "N2", period, type)));
    const pool = pools.flatMap(paper => paper.questions);
    for (const number of [3, 12, 25]) {
      const { questions: selected, randomSubtypes } = random.selectRandomPractice(pool, seed(number));
      const snapshot = ids(pool);
      assert.ok(selected.length >= 20);
      for (const question of selected) {
        const group = pool.filter(item => article.articleGroupKey(item) === article.articleGroupKey(question));
        const start = selected.findIndex(item => item.id === group[0].id);
        assert.ok(start >= 0);
        assert.equal(ids(selected.slice(start, start + group.length)), ids(group));
        assert.ok(group.every(item => randomSubtypes[item.id].index === randomSubtypes[question.id].index));
      }
      assert.equal(ids(pool), snapshot);
    }
  }
});

test("identical passages from different sessions remain separate and a long group is never truncated", () => {
  const pool = ["202407", "202412"].flatMap(period => Array.from({ length: 4 }, (_, index) => ({ id: `imported:${period}:N3:3:1:${index + 1}`, level: "N3", category: "阅读", passage: "Same passage", prompt: "Question", options: [{ id: "A", text: "A" }], correctOptionId: "A", explanation: ["A"] })));
  const selected = random.selectRandomPractice(pool, seed(4), 1).questions;
  assert.equal(selected.length, 4);
  assert.equal(new Set(selected.map(random.questionPeriod)).size, 1);
  assert.equal(article.articleGroup(pool, selected[0]).length, 4);
  assert.equal(random.selectRandomPractice([], seed(1)).questions.length, 0);
  assert.equal(random.selectRandomPractice([...pool, ...pool], seed(1)).questions.length, pool.length);
  assert.throws(() => random.selectRandomPractice(pool, seed(1), 0));
});

test("legacy seeds preserve the question order saved by the original shuffle", async () => {
  const paper = await papers.loadPracticePaper("original", "N2", `random-${digits(9)}`, "vocabulary");
  assert.deepEqual(Array.from(paper.questions, question => question.id), [
    "N2-2025-词汇-1", "N2-2025-词汇-3", "N2-2026-词汇-3",
    "N2-2025-词汇-2", "N2-2026-词汇-2", "N2-2026-词汇-1",
  ]);
});

test("v2 attempts keep the exact question IDs and snapshot order from before numbered grouping", async () => {
  const paper = await papers.loadPracticePaper("imported", "N2", `random-v2-${digits(9)}`, "reading");
  assert.equal(createHash("sha256").update(ids(paper.questions)).digest("hex"),
    "6784a6ee7a500eca4eb9fd0ae086830409ed07b47071a04bf8e4dba177b63b30");
  const display = random.orderPracticeQuestions(paper);
  assert.deepEqual([...new Set(Array.from(display.questions, question => paper.randomSubtypes[question.id].label))],
    ["问题10", "问题11", "问题12", "问题13", "问题14"]);
});

test("legacy questions can be grouped for display without changing their saved order or content", async () => {
  const paper = await papers.loadPracticePaper("imported", "N2", `random-${digits(9)}`, "reading");
  const saved = ids(paper.questions);
  const displayed = random.orderPracticeQuestions(paper);
  const sections = Array.from(displayed.questions, question => paper.randomSubtypes[question.id].index);
  assert.deepEqual(sections, [...sections].sort((a, b) => a - b));
  assert.notEqual(ids(displayed.questions), saved);
  assert.deepEqual(new Set(displayed.questions), new Set(paper.questions));
  assert.equal(ids(paper.questions), saved);
});

test("random snapshots retain their seed and restore through the unchanged backup format without reshuffling", async () => {
  const paper = await papers.loadPracticePaper("imported", "N2", seed(9), "reading"), now = Date.now();
  const attempt = { id: "random-backup", paperId: paper.id, source: paper.source, level: paper.level, year: paper.year, type: "reading", typeLabel: paper.typeLabel, periodLabel: paper.periodLabel, mode: "practice", createdAt: now, updatedAt: now, completedAt: null, status: "active", questionIndex: 1, answers: {}, deadline: null, elapsedSeconds: 0, timedOut: false, fontSize: 18, questions: paper.questions.map(question => ({ id: question.id, level: question.level, category: question.category, correctOptionId: question.correctOptionId, optionIds: question.options.map(option => option.id), sourceQuestionNumber: question.sourceQuestionNumber })) };
  const backup = { format: "jlpt-practice-backup", version: 1, exportedAt: new Date(now).toISOString(), study: { version: 1, attempts: [attempt], activityDays: [] }, favorites: { version: 2, folders: [{ id: "default", name: "默认收藏夹" }], entries: [] } };
  const restored = JSON.parse(JSON.stringify(backup));
  assert.equal(validation.isLearningBackup(restored), true);
  const same = await papers.loadPracticePaper(restored.study.attempts[0].source, "N2", restored.study.attempts[0].year, "reading");
  assert.equal(ids(restore.restorePracticePaper(same, restored.study.attempts[0], "practice").questions), ids(paper.questions));
  assert.equal(restore.restorePracticePaper({ ...same, questions: [...same.questions].reverse() }, attempt, "practice"), null);
});

const { resolveSelection, freshPaper, matchesPaper } = load(path.join(root, "src/app/(study)/selection.ts"));
const drill = { level: "N2", source: "imported", year: "random", type: "grammar", mode: "practice" };

test("one-tap study drills are available at every level and never assemble a random full paper", () => {
  for (const level of ["N1", "N2", "N3", "N4", "N5"]) {
    const selection = resolveSelection({ ...drill, level, type: "all" });
    assert.equal(selection.level, level);
    assert.equal(selection.options[0].count, 0);
    assert.equal(selection.active.value, "vocabulary");
    assert.ok(selection.options.slice(1).every(item => item.count > 0 && item.count <= random.RANDOM_QUESTION_TARGET));
  }
});

test("the paper picker drops obsolete months and unavailable subjects after changing banks", () => {
  const custom = resolveSelection({ ...drill, year: "202412", type: "listening", source: "original" });
  assert.ok(custom.periods.includes(custom.year));
  assert.equal(custom.active.value, "all");
  assert.equal(custom.options.find(item => item.value === "listening").count, 0);
});

test("fresh, resumed and timed sessions keep distinct links and never reuse a different session type", () => {
  const first = new URL(freshPaper(drill), "https://example.org").searchParams;
  assert.ok(random.isRandomPeriod(first.get("year")));
  assert.notEqual(first.get("year"), "random");
  assert.notEqual(first.get("year"), new URL(freshPaper(drill), "https://example.org").searchParams.get("year"));
  const active = Object.fromEntries(first);
  assert.ok(matchesPaper(active, drill));
  for (const change of [{ level: "N1" }, { type: "reading" }, { year: "202412" }, { source: "original" }, { mode: "exam" }]) {
    assert.ok(!matchesPaper(active, { ...drill, ...change }));
  }
  const exam = { ...drill, mode: "exam", year: "202412", examTiming: "untimed" };
  assert.ok(matchesPaper(exam, exam));
  assert.ok(!matchesPaper(exam, { ...exam, examTiming: "timed" }));
  assert.ok(!first.has("timing"));
  const params = new URL(freshPaper(exam), "https://example.org").searchParams;
  assert.equal(params.get("timing"), "untimed");
  assert.equal(params.get("year"), "202412");
});
