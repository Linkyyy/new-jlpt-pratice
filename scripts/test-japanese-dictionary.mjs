import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as ranges from "../src/lib/japanese-tokenizer/ranges.mjs";

const compile = name => ts.transpileModule(readFileSync(new URL(`../src/lib/${name}.ts`, import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const compiled = compile("japanese-dictionary");
const fallback = compile("japanese-tokenizer/inflections");
function loadInflections(intl) {
  const exports = {};
  runInNewContext(fallback, { exports, Intl: intl });
  return exports;
}
const inflections = loadInflections(Intl);

function dictionary(fetch, intl = Intl) {
  const exports = {};
  const tokenizer = intl === Intl ? inflections : loadInflections(intl);
  runInNewContext(compiled, { exports, URL, Intl: intl, fetch, require: () => tokenizer });
  return exports;
}

const entry = (word, reading = "ねこ", zh = "猫") => ({ word, reading, meanings: [{ zh }] });
const response = (words, entriesFor = word => [entry(word)]) => ({
  ok: true,
  json: async () => ({ language: "ja", results: words.map(query => {
    const entries = entriesFor(query);
    return { query, status: entries.length ? "ok" : "not_found", entries };
  }) }),
});

test("Japanese word boundaries and dictionary links preserve the original text", () => {
  const api = dictionary();
  const text = "猫が食べる。ありがとう！";
  const tokens = Array.from(api.japaneseWordRanges(text), token => text.slice(token.start, token.end));
  assert.deepEqual(tokens, ["猫", "食べる", "ありがとう"]);
  assert.equal(api.selectedJapaneseWord("「猫」"), "猫");
  assert.equal(api.selectedJapaneseWord("一度の調査結果"), "一度の調査結果");
  assert.equal(api.selectedJapaneseWord("「！」"), null);
  assert.equal(api.japaneseDictionaryUrl("ありがとう"), "https://wohi.applicat.cloud/results?q=%E3%81%82%E3%82%8A%E3%81%8C%E3%81%A8%E3%81%86&lang=ja");
});

test("particles and conjunctions stay between tappable words and do not absorb their neighbours", () => {
  const api = dictionary();
  const text = "花だけ見た。猫についての本を読んでから、犬って面白いと思った。しかし、猫には言っていない。みかんだ。";
  const tokens = Array.from(api.japaneseWordRanges(text), token => text.slice(token.start, token.end));
  assert.deepEqual(tokens, ["花", "見た", "猫", "本", "読んで", "犬", "面白い", "思った", "猫", "言っていない", "みかん"]);
  assert.equal(api.japaneseWordRanges("そして、しかし。でも、なので。では、したがって。から、まで、だけ").length, 0);
  assert.equal(api.selectedJapaneseWord("そして"), "そして");
});

test("the fallback keeps simple particles out of lookup without changing mixed-script verbs", () => {
  const api = dictionary(undefined, {});
  const text = "猫が魚を食べる。そして学校へ行く。";
  assert.deepEqual(Array.from(api.japaneseWordRanges(text), token => text.slice(token.start, token.end)), ["猫", "魚", "食べる", "学校", "行く"]);
});

test("an exact hit uses one GET, keeps the matching headword and reuses the result", async () => {
  let requests = 0;
  const api = dictionary(async (url, options) => {
    requests++;
    assert.equal(url.href, "https://wohi.applicat.cloud/api/ja?word=%E8%AA%BF%E6%9F%BB%E7%B5%90%E6%9E%9C");
    assert.equal(options.method ?? "GET", "GET");
    assert.equal(options.credentials, "omit");
    return response(["調査結果"], () => [entry("調査", "ちょうさ", "调查"), entry("調査結果", "ちょうさけっか", "调查结果")]);
  });
  const signal = new AbortController().signal;
  const result = await api.lookupJapanese("調査結果", signal);
  assert.equal(result.query, "調査結果");
  assert.equal(result.entries.length, 1);
  assert.equal(result.entries[0].reading, "ちょうさけっか");
  assert.equal(result.entries[0].meanings[0], "调查结果");
  await api.lookupJapanese("調査結果", signal);
  assert.equal(requests, 1);
});

test("only a miss triggers a batch, and the longest matching term within the selection wins", async () => {
  const calls = [];
  const api = dictionary(async (url, options) => {
    const words = options.body ? JSON.parse(options.body).words : [url.searchParams.get("word")];
    calls.push({ method: options.method ?? "GET", words });
    return response(words, word => ["調査", "調査結果", "一度"].includes(word) ? [entry(word)] : []);
  });
  const result = await api.lookupJapanese("一度の調査結果", new AbortController().signal);
  assert.deepEqual(calls, [
    { method: "GET", words: ["一度の調査結果"] },
    { method: "POST", words: ["調査結果", "一度", "調査", "結果"] },
  ]);
  assert.equal(result.query, "調査結果");
});

test("alternative batches cap requests at 25 words and stop after the first matching batch", async () => {
  const calls = [];
  const api = dictionary(async (url, options) => {
    assert.equal(url.pathname, "/api/ja");
    if (!options.body) {
      assert.equal(url.searchParams.get("word"), "未収録");
      return response(["未収録"], () => []);
    }
    assert.equal(options.method, "POST");
    assert.equal(options.headers["Content-Type"], "application/json");
    const { words } = JSON.parse(options.body);
    calls.push(words);
    return response(words, word => word === "単語26" ? [entry(word)] : []);
  });
  const nearby = Array.from({ length: 55 }, (_, index) => `単語${index + 1}`);
  const result = await api.lookupJapanese("未収録", new AbortController().signal, nearby);
  assert.deepEqual(calls, [nearby.slice(0, 25), nearby.slice(25, 50)]);
  assert.equal(result.query, "単語26");
});

test("an unmatched selection keeps its original query when none of the related terms match", async () => {
  const api = dictionary(async (url, options) => {
    const words = options.body ? JSON.parse(options.body).words : [url.searchParams.get("word")];
    return response(words, () => []);
  });
  const result = await api.lookupJapanese("ねこ", new AbortController().signal);
  assert.equal(result.query, "ねこ");
  assert.equal(result.status, "not_found");
});

test("HTTP errors are retryable without caching a miss", async () => {
  let requests = 0;
  const api = dictionary(async (url, options) => {
    assert.equal(options.method ?? "GET", "GET");
    assert.equal(url.searchParams.get("word"), "し");
    return ++requests === 1 ? { ok: false, status: 400 } : response(["し"]);
  });
  const signal = new AbortController().signal;
  await assert.rejects(api.lookupJapanese("し", signal, ["しさ"]), /400/);
  assert.equal(requests, 1);
  const result = await api.lookupJapanese("し", signal, ["しさ"]);
  assert.equal(result.status, "ok");
});

test("conjugated verbs are tappable as whole words and recover their dictionary forms", async () => {
  const splitCausative = [
    { word: "食", start: 0, end: 1 },
    { word: "べ", start: 1, end: 2 },
    { word: "させる", start: 2, end: 5 },
  ];
  assert.deepEqual(Array.from(inflections.joinJapaneseVerbRanges("食べさせる", splitCausative), token => token.word), ["食べさせる"]);
  const forms = [
    ["書く", "書きます 書かない 書いて 書いた 書かなかった 書ける 書かれる 書かせる 書かせられる 書こう 書け 書くな 書けば 書いたら 書いたり 書きたい 書かなくて 書かないで 書かず 書かぬ"],
    ["食べる", "食べます 食べない 食べて 食べた 食べなかった 食べられる 食べさせる 食べさせられる 食べよう 食べろ 食べるな 食べれば 食べたら 食べたり 食べたい 食べなくて 食べないで 食べず 食べぬ 食べよ"],
    ["する", "します しない して した しなかった できる される させる させられる しよう しろ せよ するな すれば したら したり したい しなくて しないで せず せぬ"],
    ["来る", "来ます 来ない 来て 来た 来なかった 来られる 来させる 来させられる 来よう 来い 来るな 来れば 来たら 来たり 来たい 来なくて 来ないで 来ず 来ぬ"],
    ["来る", "きます こない きて きた こなかった こられる こさせる こさせられる こよう こい くるな くれば きたら きたり きたい こなくて こないで こず こぬ"],
    ["読む", "読んで 読んだ 読めば"],
    ["行く", "行って 行ったら"],
  ];
  const known = new Set(forms.map(([base]) => base));
  const api = dictionary(async (url, options) => {
    const words = options.body ? JSON.parse(options.body).words : [url.searchParams.get("word")];
    return response(words, word => known.has(word) ? [entry(word)] : []);
  });
  const signal = new AbortController().signal;
  for (const [base, list] of forms) for (const word of list.split(" ")) {
    const text = `彼は${word}。`;
    const tokens = Array.from(api.japaneseWordRanges(text), token => text.slice(token.start, token.end));
    assert.deepEqual(tokens, ["彼", word], word);
    const result = await api.lookupJapanese(word, signal);
    assert.equal(result.query, base, word);
    assert.equal(result.inflection, true, word);
  }
});

test("exact spellings and readings take priority over inflections, including きた and できる", async () => {
  const headwords = new Map([["きた", "北"], ["できる", "出来る"], ["しろ", "白"], ["かいた", "掻いた"]]);
  const api = dictionary(async (url, options) => {
    assert.equal(options.method ?? "GET", "GET");
    const word = url.searchParams.get("word");
    return response([word], () => [entry(headwords.get(word), word)]);
  });
  for (const [word, headword] of headwords) {
    const result = await api.lookupJapanese(word, new AbortController().signal);
    assert.equal(result.query, word);
    assert.equal(result.entries[0].word, headword);
  }
});

test("Wohi reading arrays preserve homophones and supply the displayed reading", async () => {
  const api = dictionary(async (url, options) => {
    assert.equal(url.origin, "https://wohi.applicat.cloud");
    assert.equal(options.method ?? "GET", "GET");
    return response(["きた"], () => [entry("来る", "くる"), { ...entry("北", ""), readings: ["きた", "キタ"], pos: "名词" }]);
  });
  const result = await api.lookupJapanese("きた", new AbortController().signal);
  assert.equal(result.entries[0].word, "北");
  assert.equal(result.entries[0].reading, "きた · キタ");
  assert.equal(result.entries[0].pos, "名词");
});

test("a known lemma is preferred on a miss, while exact homophones still win", async () => {
  const calls = [];
  const api = dictionary(async (url, options) => {
    const words = options.body ? JSON.parse(options.body).words : [url.searchParams.get("word")];
    calls.push(words);
    return response(words, word => {
      if (word === "きた") return [entry("北", "きた", "北方")];
      if (word === "美しい") return [{ ...entry(word, "うつくしい", "美丽"), pos: "形容词" }];
      if (word === "勉強") return [entry(word, "べんきょう", "学习")];
      return [];
    });
  });
  const signal = new AbortController().signal;
  const homophone = await api.lookupJapanese("きた", signal, [], "来る");
  assert.equal(homophone.entries[0].word, "北");
  const adjective = await api.lookupJapanese("美しくなかった", signal, [], "美しい");
  assert.equal(adjective.query, "美しい");
  assert.equal(adjective.inflection, true);
  const verb = await api.lookupJapanese("勉強する", signal);
  assert.equal(verb.query, "勉強");
  assert.deepEqual(calls, [["きた"], ["美しくなかった"], ["美しい"], ["勉強する"], ["勉強"]]);
});

test("mobile lookup loads a paper once and applies levels even when a sentence is missing", async () => {
  const api = {};
  const assets = [];
  const sentence = "学生と先生が合意した";
  const mixed = "合意・儲かる・理解・美しい・先生・未分類";
  const index = {
    [ranges.sentenceKey(sentence)]: [[0, 2, 5], [3, 5, 5], [6, 10, 1, "合意する"]],
    [ranges.sentenceKey(mixed)]: [[0, 2, 1], [3, 6, 2], [7, 9, 3], [10, 13, 4], [14, 16, 5], [17, 20, 0]],
  };
  runInNewContext(compile("japanese-tokenizer/browser"), {
    exports: api,
    fetch: async path => {
      assets.push(path);
      return { ok: true, json: async () => ({ version: 1, index }) };
    },
    require: id => {
      if (id === "./inflections") return inflections;
      if (id === "./ranges.mjs") return ranges;
      if (id.endsWith("entries.json")) return { default: [["学生", "がくせい", "N5"], ["先生", "せんせい", "N5"]] };
      throw new Error(id);
    },
  });
  const paper = api.paperForQuestion("imported:202607:N1:4:264797267171105:67", "N1");
  assert.equal(paper, "202607-N1");
  assert.equal(api.paperForQuestion("N5-2025-词汇-1", "N5"), "2025-N5");
  const [n1, n5] = await Promise.all([api.loadSegmenter(paper, "N1"), api.loadSegmenter(paper, "N5")]);
  assert.deepEqual(assets, ["/ja-tokens/202607-N1.json"]);
  const [token] = n1("  " + sentence + "。");
  assert.deepEqual({ ...token }, { start: 8, end: 12, word: "合意した", lemma: "合意する" });
  assert.deepEqual(Array.from(n5(sentence), token => token.word), ["学生", "先生", "合意した"]);
  assert.equal(n1("先生と学生。"), null);
  assert.equal(n1("先生と学生。", await api.loadFallbackGrades()).length, 0);
  assert.deepEqual(Array.from(n1("先生と学生。", undefined, "N5"), t => t.word), ["先生", "学生"]);

  const sourceN5 = api.paperForQuestion("N5-2025-词汇-1", "N5");
  const original = await api.loadSegmenter(sourceN5, "N5");
  const all = mixed.split("・");
  const words = (segment, level) => Array.from(segment(mixed, undefined, level), t => t.word);
  for (const filter of ["N5", "N3", "N4", "N2", "N1"]) {
    const expected = [...all.slice(0, Number(filter[1])), "未分類"];
    assert.deepEqual(words(n1, filter), expected);
    assert.deepEqual(words(original, filter), expected);
  }
  assert.deepEqual(words(n1), ["合意", "未分類"]);
  assert.deepEqual(words(original), all);
  assert.deepEqual(assets, ["/ja-tokens/202607-N1.json", "/ja-tokens/2025-N5.json"]);
});
