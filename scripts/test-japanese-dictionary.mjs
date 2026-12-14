import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../src/lib/japanese-dictionary.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function dictionary(fetch) {
  const exports = {};
  runInNewContext(compiled, { exports, URL, Intl, fetch });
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
  assert.deepEqual(tokens, ["猫", "が", "食べる", "ありがとう"]);
  assert.equal(api.selectedJapaneseWord("「猫」"), "猫");
  assert.equal(api.selectedJapaneseWord("一度の調査結果"), "一度の調査結果");
  assert.equal(api.selectedJapaneseWord("「！」"), null);
  assert.equal(api.japaneseDictionaryUrl("ありがとう"), "https://woji-iota.vercel.app/results?q=%E3%81%82%E3%82%8A%E3%81%8C%E3%81%A8%E3%81%86&lang=ja");
});

test("an exact hit uses one GET, keeps the matching headword and reuses the result", async () => {
  let requests = 0;
  const api = dictionary(async (url, options) => {
    requests++;
    assert.equal(url.href, "https://woji-iota.vercel.app/api/ja?word=%E8%AA%BF%E6%9F%BB%E7%B5%90%E6%9E%9C");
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
