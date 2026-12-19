import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import * as lookupText from "../src/lib/japanese-tokenizer/text.mjs";

const data = new URL("../src/data/", import.meta.url);
const read = (file) => JSON.parse(readFileSync(new URL(file, data), "utf8"));
const levels = ["N1", "N2", "N3", "N4", "N5"];
const corpus = Object.fromEntries(levels.map(level => {
  const prefix = `passage-translations/${level.toLowerCase()}`;
  return [level, { index: read(`${prefix}-index.json`), passages: read(`${prefix}.zh.json`) }];
}));
const { index, passages } = corpus.N1;
const questionBank = read("question-bank.json");
const manifest = read("imported-bank/index.json");
const ocr = new Map(read("frequency-image-ocr/entries.json").images.filter(entry => entry.reviewed && entry.partial === false).map(entry => [entry.key, entry.text]));
const questions = new Map();
const sentenceModule = ts.transpileModule(readFileSync(new URL("passage-sentences.ts", data), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { passageSentences } = await import(`data:text/javascript;base64,${Buffer.from(sentenceModule).toString("base64")}`);
const richContent = {};
const richSource = readFileSync(new URL("../src/components/rich-content.tsx", import.meta.url), "utf8");
const require = createRequire(import.meta.url);
runInNewContext(ts.transpileModule(richSource, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText, { exports: richContent, require: name => name === "@/lib/japanese-tokenizer/text.mjs" ? lookupText : name === "./japanese-dictionary" ? { JapaneseWordText: ({ text }) => text } : require(name) });

function loadDataModule(file, dependencies) {
  const exports = {};
  runInNewContext(ts.transpileModule(readFileSync(new URL(file, data), "utf8"), {
    fileName: file,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, { exports, require: name => dependencies[name] });
  return exports;
}

const grammarAnswers = loadDataModule("grammar-answers.ts", { "@/components/rich-content": richContent });
const { hasReadingBlank, reviewPassageTranslation } = loadDataModule("passage-answers.ts", {
  "./grammar-answers": grammarAnswers,
  "./passage-sentences": { passageSentences },
});

for (const group of manifest.groups.filter(group => levels.includes(group.level) && ["grammar", "reading"].includes(group.type))) {
  for (const question of read(`imported-bank/questions/${group.file}`).questions) questions.set(question.id, question);
}
// Only the original N1–N3 mock papers have separate translations.
for (const level of ["N1", "N2", "N3"]) for (const { reading } of Object.values(questionBank.papers[level])) {
  for (const [id] of reading.questions) questions.set(id, { level, passage: reading.passage });
}

const compact = (text) => text.replace(/\s/gu, "");

function renderedText(text, html) {
  if (!html) return compact(text);
  const entities = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ensp: " ", emsp: " " };
  const markup = renderToStaticMarkup(createElement(richContent.default, { text, html: true }));
  return compact(markup.replace(/<[^>]*>/g, "").replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entity, value) => {
    if (value.startsWith("#x")) return String.fromCodePoint(parseInt(value.slice(2), 16));
    if (value.startsWith("#")) return String.fromCodePoint(Number(value.slice(1)));
    return entities[value] ?? entity;
  }));
}

test("N1–N5 text passages and verified transcriptions retain their source text", () => {
  for (const [questionId, question] of questions) {
    const { index, passages } = corpus[question.level];
    const imageRefs = question.media?.images ?? [];
    const written = renderedText(question.passage ?? "", question.richText);
    const hasImageText = !written && imageRefs.length > 0 && imageRefs.every(ref => ocr.has(ref));
    if (!written && !hasImageText) {
      assert.equal(index[questionId], undefined, questionId);
      continue;
    }
    const passage = passages[index[questionId]];
    assert.ok(passage?.paragraphs.length, questionId);
    assert.equal(Boolean(passage.transcribedImage), hasImageText, questionId);
    assert.ok(passage.paragraphs.every(({ original, translation }) => original.trim() && translation.trim()), questionId);
    const original = written || compact(imageRefs.map(ref => ocr.get(ref)).join(""));
    assert.equal(compact(passage.paragraphs.map(paragraph => paragraph.original).join("")), original, questionId);
  }
  for (const level of levels) for (const id of Object.keys(corpus[level].index)) assert.equal(questions.get(id)?.level, level, id);
});

test("N4/N5 use the supplied translation once per passage and include each keyed grammar answer in review", () => {
  const heading = "<p><strong>文章译文</strong></p>";
  for (const level of ["N4", "N5"]) {
    const { index, passages } = corpus[level];
    const positions = new Map();
    for (const [id, position] of Object.entries(index)) {
      const question = questions.get(id);
      const source = question.explanation.find(text => text.startsWith(heading));
      assert.ok(source, id);
      const passage = passages[position];
      const key = JSON.stringify([id.split(":")[1], question.passage]);
      if (positions.has(key)) assert.equal(position, positions.get(key), id);
      positions.set(key, position);
      assert.equal(compact(passage.paragraphs.map(pair => pair.translation).join("")), renderedText(source.slice(heading.length), true), id);
      const review = passageReview(id);
      assert.ok(review.sentences.every(pair => !/^[（(][一二三四][）)]$/u.test(pair.original)), id);
      if (question.category !== "语法") continue;
      const annotation = `（${question.sourceQuestionNumber}：${grammarAnswers.correctOptionText(question)}）`;
      for (const entries of [review.paragraphs, review.sentences]) {
        assert.equal(entries.filter(pair => pair.translation.includes(annotation) && pair.completedOriginal).length, 1, id);
      }
    }
    assert.ok(positions.size > 0);
    assert.equal(positions.size, passages.length);
  }
});

test("N4/N5 explanations hide the indexed translation and retain unindexed text", () => {
  const translations = loadDataModule("passage-translation.ts", {
    "./practice-question": { levels },
    ...Object.fromEntries(levels.map(level => [`./passage-translations/${level.toLowerCase()}-index.json`, { default: corpus[level].index }])),
  });
  const { default: Explanation } = loadDataModule("../components/question-explanation.tsx", {
    "react/jsx-runtime": require("react/jsx-runtime"),
    "@/lib/i18n": { useI18n: () => ({ t: text => text }) },
    "@/data/grammar-answers": grammarAnswers,
    "@/data/passage-translation": translations,
    "@/components/listening-player": { useInlineListening: () => "off" },
    "@/components/rich-content": richContent,
  });
  const render = question => renderToStaticMarkup(createElement(Explanation, { question, lookup: false, showTranslation: false }));
  for (const level of ["N4", "N5"]) {
    const question = questions.get(Object.keys(corpus[level].index)[0]);
    assert.doesNotMatch(render(question), /<strong>文章译文<\/strong>/);
    assert.match(render({ ...question, id: "unindexed" }), /<strong>文章译文<\/strong>/);
  }
});

test("sibling questions use the same translation and grammar blanks stay in the reviewed passage", () => {
  const group = ["imported:201507:N1:3:5346:56", "imported:201507:N1:3:5347:57", "imported:201507:N1:3:5348:58"];
  assert.ok(group.every(id => index[id] === index[group[0]]));
  const [first, second] = passages[index[group[0]]].paragraphs;
  assert.match(first.original, /人類は/);
  assert.match(first.translation, /人类.*城市/);
  assert.match(second.translation, /城市社会空间/);

  const grammar = passages[index["imported:201607:N1:2:5117:41"]];
  assert.match(grammar.paragraphs[0].translation, /（41）/);
  assert.match(grammar.paragraphs[4].translation, /（45）/);
});

test("sentence review retains every line of the existing bilingual passages", () => {
  for (const { passages } of Object.values(corpus)) for (const passage of passages) {
    const sentences = passageSentences(passage);
    assert.ok(sentences.every(pair => pair.original.trim() && pair.translation.trim()));
    for (const key of ["original", "translation"]) {
      const text = (pairs) => pairs.map(pair => pair[key]).join("").replace(/\s/gu, "");
      assert.equal(text(sentences), text(passage.paragraphs));
    }
    if (passage.transcribedImage) assert.deepEqual(sentences, passage.paragraphs);
  }
});

test("sentence review aligns split and merged translations, quotes, and grammar blanks", () => {
  const reading = passageSentences(passages[index["imported:201507:N1:3:5346:56"]]);
  assert.match(reading[0].original, /^\(3\)\n人類は/);
  assert.match(reading[0].translation, /人类在创造出“城市”/);
  assert.match(reading[1].translation, /在村落里.*。他们形成社会关系的前提/);
  assert.match(reading[2].original, /^都市の街頭において/);
  assert.match(reading[2].translation, /^在城市街头/);

  const grammar = passageSentences(passages[index["imported:201607:N1:2:5117:41"]]);
  assert.equal(grammar[0].combined, true);
  assert.match(grammar[3].original, /^「よろしくお願いしますッ！」と店のカード/);
  assert.match(grammar[3].translation, /“请多多关照！”/);
  assert.match(grammar[5].translation, /（41）/);

  const blanks = passageSentences(passages[index["imported:201007:N1:2:6395:41"]]);
  assert.match(blanks[2].original, /^\(　41　\)、/);
  assert.match(blanks[2].translation, /^（41），/);
});

test("sentence and paragraph buttons fit the rendered original, including passages with underlines", () => {
  for (const level of levels) {
    const { index, passages } = corpus[level];
    const checked = new Set();
    for (const [questionId, position] of Object.entries(index)) {
      const passage = passages[position];
      if (passage.transcribedImage || checked.has(position)) continue;
      checked.add(position);
      const { passage: text, richText: html } = questions.get(questionId);
      const base = renderToStaticMarkup(createElement(richContent.default, { text, html }));
      for (const entries of [passage.paragraphs, passageSentences(passage)]) {
        const insertAfter = entries.map(({ original }) => ({ original, content: createElement("i", { "data-test-translation-end": "" }) }));
        const annotated = renderToStaticMarkup(createElement(richContent.default, { text, html, insertAfter }));
        assert.equal((annotated.match(/data-test-translation-end=/g) ?? []).length, insertAfter.length, questionId);
        const stripAnnotation = annotated.replace(/<i data-test-translation-end=""><\/i>|<span data-passage-node="\d+" data-passage-offset="\d+">|<\/span>/g, "");
        assert.equal(stripAnnotation, base.replace(/<\/span>/g, ""), questionId);
      }
    }
  }
});

test("N2 and N3 translations preserve their grammar blanks", () => {
  const blanks = (text) => [...text.normalize("NFKC").matchAll(/\(\s*(\d{2}(?:-?[a-z])?)\s*\)/gi)].map(match => match[1]);
  for (const level of ["N2", "N3"]) {
    const { index, passages } = corpus[level];
    const positions = new Set(Object.entries(index).filter(([id]) => questions.get(id)?.category === "语法").map(([, position]) => position));
    for (const position of positions) for (const { original, translation } of passages[position].paragraphs) {
      const translated = blanks(translation);
      for (const blank of blanks(original)) assert.ok(translated.includes(blank), `${level} ${position} blank ${blank}`);
    }
  }
});

test("filled translations retain the source for inline placement and annotate every grammar blank", () => {
  const markers = /[（(]\s*(\d{2})(?:-?([a-z]))?\s*[）)]/giu;
  let checkedQuestions = 0;
  for (const { index, passages } of Object.values(corpus)) {
    const groups = new Map();
    for (const [id, position] of Object.entries(index)) {
      const question = questions.get(id);
      if (question?.category !== "语法") continue;
      const group = groups.get(position) ?? [];
      group.push(question);
      groups.set(position, group);
    }
    for (const [position, group] of groups) {
      checkedQuestions += group.length;
      const passage = passages[position];
      const review = reviewPassageTranslation(passage, group);
      for (const [base, filled] of [[passage.paragraphs, review.paragraphs], [passageSentences(passage), review.sentences]]) {
        for (const [i, { original, translation }] of base.entries()) {
          assert.equal(filled[i].original, original, group[0].id);
          for (const [marker, number, part] of translation.matchAll(markers)) {
            assert.ok(filled[i].translation.includes(`（${number}${part ? `-${part}` : ""}：`), `${group[0].id} ${marker}`);
            assert.ok(!filled[i].translation.includes(marker), `${group[0].id} ${marker}`);
          }
          for (const [marker] of original.matchAll(markers)) {
            assert.ok(filled[i].completedOriginal && !filled[i].completedOriginal.includes(marker), `${group[0].id} ${marker}`);
          }
        }
      }
    }
  }
  assert.ok(checkedQuestions > 400);
});

function passageReview(id) {
  const { level } = questions.get(id);
  const { index, passages } = corpus[level];
  const group = Object.keys(index).filter(key => index[key] === index[id]).map(key => questions.get(key));
  return reviewPassageTranslation(passages[index[id]], group);
}

test("grammar translation uses the printed blank, real option fragments and bare source markers", () => {
  const printed = passageReview("imported:201807:N3:2:7528:54");
  assert.ok(printed.paragraphs.some(entry => entry.translation.includes("（19：しか）") && entry.completedOriginal.includes("箸しかない")));

  const paired = passageReview("imported:201107:N1:2:6184:43");
  const translation = paired.paragraphs.map(entry => entry.translation).join("");
  assert.match(translation, /（43-a：たしかに）/);
  assert.match(translation, /（43-b：ことは間違いない）/);

  const bare = passageReview("imported:201907:N2:2:1061:48");
  assert.ok(bare.paragraphs.some(entry => entry.translation.includes("（48：増えているそうです）")
    && entry.completedOriginal.includes("自治体なども増えているそうです。")));
});

test("reading cloze translations fill unnumbered and circled blanks with the keyed option", () => {
  const subject = passageReview("imported:201007:N1:3:6402:48");
  assert.ok(subject.paragraphs.some(entry => entry.completedOriginal === "年末年始の休業日のお知らせ"
    && entry.translation.includes("（年末年始の休業日のお知らせ）")));

  const circled = passageReview("imported:201907:N3:3:7337:67");
  assert.ok(circled.sentences.some(entry => entry.translation.includes("（②：つまり）") && entry.completedOriginal?.includes("つまり消費者")));

  const punctual = passageReview("imported:201207:N2:3:2777:64");
  assert.ok(punctual.paragraphs.some(entry => entry.completedOriginal?.includes("よくなりました。人間")
    && entry.translation.includes("一番前にとび出ていなくてもよくなりました。")));

  const existingChinese = passageReview("imported:202412:N3:3:133310827175965:36");
  assert.ok(existingChinese.paragraphs.some(entry => entry.completedOriginal?.includes("ことの良さを教えて")
    && entry.translation.includes("古い家を利用し、直して使っていくことの良さ。")));

  const ordinary = passages[index["imported:201507:N1:3:5346:56"]];
  assert.equal(hasReadingBlank(ordinary), false);
});

test("standalone grammar fills the correct text in one or both blanks", () => {
  const { completedGrammarSentence } = grammarAnswers;
  const single = questions.get("imported:201407:N1:2:5535:31");
  assert.match(completedGrammarSentence(single), /先頭に立って実行してまいります。/);
  const paired = questions.get("imported:201907:N2:2:1047:34");
  assert.match(completedGrammarSentence(paired), /好きで好きでたまらない。/);
  assert.equal(completedGrammarSentence(questions.get("imported:201607:N1:2:5117:41")), undefined);
  assert.equal(completedGrammarSentence(questions.get("imported:202412:N2:2:43:43")), undefined);
});
