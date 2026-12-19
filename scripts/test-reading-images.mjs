import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
import test from "node:test";
import ts from "typescript";
import { getImageObjectKey, getImageUrl, isImageReference } from "../src/lib/image-url.mjs";

const article = {};
vm.runInNewContext(ts.transpileModule(await fs.readFile(new URL("../src/app/practice/article-questions.ts", import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports: article });

test("reading pictures preserve filenames and use the audio R2 base", () => {
  assert.equal(getImageUrl("pic/220241270.jpg"), "https://pub-8ac2a059bee9443c839a7e7f2f350e93.r2.dev/pic/220241270.jpg");
  assert.equal(getImageUrl("pic/220241270.jpg", "https://cdn.example.com/jlpt/"), "https://cdn.example.com/jlpt/pic/220241270.jpg");
  assert.equal(getImageUrl("/imported-media/pic/old.jpg"), "/imported-media/pic/old.jpg");
  assert.equal(getImageObjectKey("pic/日本語 1.jpg"), "pic/日本語 1.jpg");
  assert.equal(getImageUrl("pic/日本語 1.jpg", "https://cdn.example.com"), "https://cdn.example.com/pic/%E6%97%A5%E6%9C%AC%E8%AA%9E%201.jpg");
  for (const input of ["pic/../x.jpg", "pic/%2e%2e/x.jpg", "pic/%2fx.jpg", "pic//x.jpg", "pic/x.jpg?secret=1", "pic/x.svg", "audio/1.mp3", "/imported-media/../x.jpg", "https://external.example/x.jpg"]) assert.equal(isImageReference(input), false, input);
  for (const base of ["http://cdn.example.com", "https://user:pass@cdn.example.com", "https://cdn.example.com?token=1"]) assert.equal(getImageUrl("pic/1.jpg", base), null);
});

test("image reading subquestions share a drawer without requiring passage text", async () => {
  const bank = JSON.parse(await fs.readFile(new URL("../src/data/imported-bank/questions/202412-N2-3.json", import.meta.url)));
  const [first, second] = bank.questions.slice(-2);
  assert.equal(bank.questions.length, 20);
  assert.equal(bank.unavailable.length, 0);
  assert.equal(first.sourceQuestionNumber, 70);
  assert.equal(second.sourceQuestionNumber, 71);
  assert.equal(first.instruction, second.instruction);
  assert.deepEqual(first.media.images, ["pic/220241270.jpg"]);
  assert.deepEqual(first.media.images, second.media.images);
  assert.equal(article.usesArticleDrawer(first), true);
  assert.equal(article.articleGroup(bank.questions, first).length, 2);
  const unrelated = { ...second, media: { images: ["pic/different.jpg"] } };
  assert.notEqual(article.articleGroupKey(first), article.articleGroupKey(unrelated));
});

test("July subquestion pictures do not split the shared reading group or leak into December", async () => {
  const bank = JSON.parse(await fs.readFile(new URL("../src/data/imported-bank/questions/201407-N3-3.json", import.meta.url)));
  const [first, second] = bank.questions.slice(-2);
  assert.deepEqual(first.media.images, ["pic/320140773.jpg"]);
  assert.deepEqual(first.media.questionImages, ["pic/320140773-1.jpg"]);
  assert.equal(second.media.questionImages, undefined);
  assert.equal(article.articleGroup(bank.questions, first).length, 2);
  assert.equal(article.articleGroupKey(first), article.articleGroupKey(second));
  const december = JSON.parse(await fs.readFile(new URL("../src/data/imported-bank/questions/201412-N3-3.json", import.meta.url)));
  assert.deepEqual(december.questions.at(-2).media.images, ["pic/320141273.jpg"]);
  assert.equal(december.questions.at(-2).media.questionImages, undefined);
});

test("every shared listening recording uses one drawer and inherits its question-card heading", async () => {
  const manifest = JSON.parse(await fs.readFile(new URL("../src/data/imported-bank/index.json", import.meta.url)));
  let shared = 0;
  for (const group of manifest.groups.filter(group => group.type === "listening" && /^N[123]$/.test(group.level))) {
    const { questions } = JSON.parse(await fs.readFile(new URL(`../src/data/imported-bank/questions/${group.file}`, import.meta.url)));
    if (questions.length < 2) continue;
    const [first, second] = questions.slice(-2);
    if (first.media.audio !== second.media.audio) continue;
    shared++;
    assert.ok(first.instruction, group.file);
    assert.equal(first.instruction, second.instruction, group.file);
    assert.equal(article.usesArticleDrawer(first, questions), true);
    assert.equal(article.usesArticleDrawer(second, questions), true);
    assert.equal(article.articleGroup(questions, first).length, 2);
    assert.equal(article.articleGroupKey(first), article.articleGroupKey(second));
    assert.equal(article.usesArticleDrawer(first, [first]), false);
    assert.equal(article.usesArticleDrawer(first, [first, { ...second, media: { ...second.media, audio: "audio/other/1.mp3" } }]), false);
    assert.notEqual(article.articleGroupKey(first), article.articleGroupKey({ ...second, id: second.id.replace(/imported:\d+:/, "imported:199901:") }));
  }
  assert.equal(shared, 64);
});

test("all 168 legacy reading questions use their shared passage images", async () => {
  const manifest = JSON.parse(await fs.readFile(new URL("../src/data/imported-bank/index.json", import.meta.url)));
  let opened = 0;
  const images = new Set();
  for (const group of manifest.groups.filter(group => group.type === "reading" && /^N[123]$/.test(group.level) && group.sourceFile.startsWith("time_"))) {
    const bank = JSON.parse(await fs.readFile(new URL(`../src/data/imported-bank/questions/${group.file}`, import.meta.url)));
    const pictures = bank.questions.filter(question => question.media?.images.some(image => image.startsWith("pic/")));
    if (!bank.questions.length) continue;
    assert.equal(pictures.length, 2, group.file);
    assert.deepEqual(bank.questions.slice(-2).map(q => q.id), pictures.map(q => q.id));
    assert.equal(group.unavailableCount, 0);
    for (const question of pictures) { assert.ok(question.prompt); assert.ok(question.instruction); assert.ok(question.options.some(option => option.id === question.correctOptionId)); question.media.images.forEach(image => images.add(image)); }
    opened += pictures.length;
  }
  assert.equal(opened, 168);
  assert.equal(images.size, 84);
  const skiing = JSON.parse(await fs.readFile(new URL("../src/data/imported-bank/questions/202312-N3-3.json", import.meta.url)));
  const [first, second] = skiing.questions.slice(-2);
  assert.deepEqual(first.media.images, ["pic/320231272.jpg"]);
  assert.deepEqual(second.media.images, first.media.images);
  assert.equal(article.articleGroup(skiing.questions, first).length, 2);
});

test("reimport preserves shared reading pictures, restores missing diagrams and rejects unsafe references", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "jlpt-image-import-"));
  try {
    for (const dir of ["scripts", "src/lib", "input"]) await fs.mkdir(path.join(root, dir), { recursive: true });
    for (const file of ["scripts/import-question-bank.mjs", "scripts/r2-audio-files.mjs", "src/lib/audio-url.mjs", "src/lib/image-url.mjs"]) await fs.copyFile(new URL(`../${file}`, import.meta.url), path.join(root, file));
    const options = { option1: "first", option2: "second", answer: 1 };
    const rows = [{ id: 70, picture: "pic/220241270.jpg", bigTitle: "問題14", extending: [{ id: 70, questionId: 70, littleQuestion: "question one", picture: "pic/220241270-1.jpg", ...options }, { id: 71, questionId: 71, littleQuestion: "question two", ...options }] }];
    await fs.writeFile(path.join(root, "input/time_202412_level_n2_type_3.json"), JSON.stringify(rows));
    await fs.writeFile(path.join(root, "input/time_202312_level_n3_type_3.json"), JSON.stringify([
      { id: 6635, questionId: 72, littleQuestion: "普通コース", picture: "pic/320231272.jpg", ...options },
      { id: 6636, questionId: 73, littleQuestion: "特別コース", picture: "pic/320231274.jpg", ...options },
    ]));
    await fs.writeFile(path.join(root, "input/time_202412_level_n2_type_4.json"), JSON.stringify([
      { id: 1, questionId: 72, picture: "pic/listening.jpg", audio: "audio/202412n2/1.mp3", ...options },
      { id: 2, questionId: 73, bigTitle: "問題1 問題用紙の１から４の中から", audio: "audio/202412n2/2.mp3", option1: "アイ", option2: "アウ", option3: "イウ", option4: "アイウ", answer: 2 },
      { id: 3, questionId: 74, picture: "pic/../invalid.jpg", audio: "audio/202412n2/3.mp3", ...options },
    ]));
    await fs.writeFile(path.join(root, "input/time_201412_level_n3_type_4.json"), JSON.stringify([
      { id: 4, questionId: 75, bigTitle: "問題1 用紙の1から4の中から", audio: "audio/201412n3/1.mp3", answer: 2 },
      { id: 5, questionId: 90, bigTitle: "問題4 絵を見ながら、1から3の中から", audio: "audio/201412n3/16.mp3", answer: 1 },
      { id: 6, questionId: 94, bigTitle: "問題5 問題用紙に何も印刷されていません。1から3の中から", audio: "audio/201412n3/20.mp3", answer: 3 },
    ]));
    execFileSync(process.execPath, [path.join(root, "scripts/import-question-bank.mjs"), "--source", path.join(root, "input")]);
    const bank = JSON.parse(await fs.readFile(path.join(root, "src/data/imported-bank/questions/202412-N2-3.json")));
    assert.equal(bank.questions.length, 2);
    assert.equal(bank.unavailable.length, 0);
    assert.equal(bank.questions[0].instruction, "問題14");
    assert.deepEqual(bank.questions[0].media.images, ["pic/220241270.jpg"]);
    assert.deepEqual(bank.questions[0].media.questionImages, ["pic/220241270-1.jpg"]);
    assert.deepEqual(bank.questions[1].media.images, bank.questions[0].media.images);
    assert.equal(bank.questions[1].media.questionImages, undefined);
    const skiing = JSON.parse(await fs.readFile(path.join(root, "src/data/imported-bank/questions/202312-N3-3.json")));
    assert.deepEqual(skiing.questions.map(q => q.media.images), [["pic/320231272.jpg"], ["pic/320231272.jpg"]]);
    const listening = JSON.parse(await fs.readFile(path.join(root, "src/data/imported-bank/questions/202412-N2-4.json")));
    assert.deepEqual(listening.questions.map(q => q.media.images), [["pic/listening.jpg"], ["pic/220241273.jpg"]]);
    assert.equal(listening.unavailable.length, 1);
    assert.equal(listening.unavailable[0].questionNumber, 74);
    const n3 = JSON.parse(await fs.readFile(path.join(root, "src/data/imported-bank/questions/201412-N3-4.json")));
    assert.deepEqual(n3.questions.map(q => q.media.images), [["pic/320141275.jpg"], ["pic/320141290.jpg"], []]);
    assert.deepEqual(n3.questions[0].options.map(o => o.text), ["1", "2", "3", "4"]);
    await assert.rejects(fs.access(path.join(root, "public")));
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});
