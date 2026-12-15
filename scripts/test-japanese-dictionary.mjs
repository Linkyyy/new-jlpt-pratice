import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const compile = name => ts.transpileModule(readFileSync(new URL(`../src/lib/${name}.ts`, import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const compiled = compile("japanese-dictionary");
const inflections = {};
runInNewContext(compile("japanese-inflections"), { exports: inflections });

function dictionary(fetch, intl = Intl) {
  const exports = {};
  runInNewContext(compiled, { exports, URL, Intl: intl, fetch, require: () => inflections });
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
