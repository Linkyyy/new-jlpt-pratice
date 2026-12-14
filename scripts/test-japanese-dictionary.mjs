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

const response = (words) => ({
  ok: true,
  json: async () => ({ language: "ja", results: words.map(query => ({
    query,
    status: query === "未収録" ? "not_found" : "ok",
    entries: query === "未収録" ? [] : [{ word: query, reading: "ねこ", meanings: [{ zh: "猫" }] }],
  })) }),
});

test("Japanese word boundaries and dictionary links preserve the original text", () => {
  const api = dictionary();
  const text = "猫が食べる。ありがとう！";
  const tokens = Array.from(api.japaneseWordRanges(text), token => text.slice(token.start, token.end));
  assert.deepEqual(tokens, ["猫", "が", "食べる", "ありがとう"]);
  assert.deepEqual(Array.from(api.selectedJapaneseWords("「猫」")), ["猫"]);
  assert.equal(api.japaneseDictionaryUrl("ありがとう"), "https://woji-iota.vercel.app/results?q=%E3%81%82%E3%82%8A%E3%81%8C%E3%81%A8%E3%81%86&lang=ja");
});

test("single lookups send the selected word by GET and reuse a successful result", async () => {
  let requests = 0;
  const api = dictionary(async (url, options) => {
    requests++;
    assert.equal(url.href, "https://woji-iota.vercel.app/api/ja?word=%E7%8C%AB");
    assert.equal(options.method ?? "GET", "GET");
    assert.equal(options.credentials, "omit");
    return response(["猫"]);
  });
  const signal = new AbortController().signal;
  const [result] = await api.lookupJapanese(["猫"], signal);
  assert.equal(result.entries[0].reading, "ねこ");
  assert.equal(result.entries[0].meanings[0], "猫");
  await api.lookupJapanese(["猫"], signal);
  assert.equal(requests, 1);
});

test("batch requests preserve order, cap each request at 25 words and retain misses", async () => {
  const calls = [];
  const api = dictionary(async (url, options) => {
    assert.equal(url.pathname, "/api/ja");
    assert.equal(options.method, "POST");
    assert.equal(options.headers["Content-Type"], "application/json");
    const { words } = JSON.parse(options.body);
    calls.push(words);
    return response(words);
  });
  const words = [...Array.from({ length: 26 }, (_, index) => `単語${index + 1}`), "未収録", "単語1"];
  const results = await api.lookupJapanese(words, new AbortController().signal);
  assert.deepEqual(calls.map(batch => batch.length), [25, 2]);
  assert.deepEqual(Array.from(results, result => result.query), words);
  assert.equal(results[26].status, "not_found");
  assert.equal(results[26].entries.length, 0);
});

test("HTTP errors are retryable without caching a miss", async () => {
  let requests = 0;
  const api = dictionary(async () => ++requests === 1 ? { ok: false, status: 400 } : response(["猫"]));
  const signal = new AbortController().signal;
  await assert.rejects(api.lookupJapanese(["猫"], signal), /400/);
  const [result] = await api.lookupJapanese(["猫"], signal);
  assert.equal(result.status, "ok");
});
