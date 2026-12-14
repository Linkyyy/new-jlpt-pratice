const dictionaryOrigin = "https://woji-iota.vercel.app";
const batchSize = 25;
const segmenter = typeof Intl.Segmenter === "function" ? new Intl.Segmenter("ja", { granularity: "word" }) : null;
const lookupLetters = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Latin}]/u;

export function japaneseWordRanges(text: string) {
  if (!segmenter) {
    // Older browsers can still look up runs of Japanese characters or romaji.
    return Array.from(text.matchAll(/[\p{Script=Han}々〆]+\p{Script=Hiragana}*|\p{Script=Hiragana}+|[\p{Script=Katakana}ー]+|\p{Script=Latin}+/gu),
      ({ 0: word, index }) => ({ word, start: index, end: index + word.length }));
  }
  return Array.from(segmenter.segment(text))
    .filter(({ isWordLike, segment }) => isWordLike && lookupLetters.test(segment))
    .map(({ segment, index }) => ({ word: segment, start: index, end: index + segment.length }));
}

export function selectedJapaneseWords(text: string): string[] {
  const selection = text.trim().replace(/^[\s\p{P}]+|[\s\p{P}]+$/gu, "");
  const words = japaneseWordRanges(selection).map(({ word }) => word);
  // Preserve short compounds the reader selected, even when the segmenter splits them.
  if (words.length > 1 && selection.length <= 24 && /^[\p{L}\p{M}\p{N}]+$/u.test(selection)) words.unshift(selection);
  return [...new Set(words)];
}

export function japaneseDictionaryUrl(word: string) {
  const url = new URL("/results", dictionaryOrigin);
  url.searchParams.set("q", word);
  url.searchParams.set("lang", "ja");
  return url.href;
}

interface DictionaryEntry { word: string; reading?: string; meanings: string[] }
export interface DictionaryResult { query: string; status: "ok" | "not_found"; entries: DictionaryEntry[] }

const cache = new Map<string, DictionaryResult>();

function parseResult(value: unknown, query: string): DictionaryResult {
  const result = value as { status?: unknown; entries?: unknown } | null;
  if (result?.status === "not_found") return { query, status: "not_found", entries: [] };
  if (result?.status !== "ok" || !Array.isArray(result.entries)) throw new Error("Invalid dictionary result");

  const entries = result.entries.slice(0, 5).flatMap((value: unknown) => {
    const entry = value as { word?: unknown; reading?: unknown; meanings?: unknown } | null;
    if (typeof entry?.word !== "string") return [];
    const meanings = Array.isArray(entry.meanings) ? entry.meanings.flatMap((meaning: { zh?: unknown } | null) => {
      const zh = meaning?.zh;
      return (Array.isArray(zh) ? zh : [zh]).filter((text): text is string => typeof text === "string" && Boolean(text.trim()));
    }) : [];
    return [{ word: entry.word, reading: typeof entry.reading === "string" ? entry.reading : undefined, meanings: [...new Set(meanings)] }];
  });
  return { query, status: "ok", entries };
}

async function lookupBatch(words: string[], signal: AbortSignal) {
  const url = new URL("/api/ja", dictionaryOrigin);
  const options: RequestInit = { signal, credentials: "omit" };
  if (words.length === 1) url.searchParams.set("word", words[0]);
  else {
    options.method = "POST";
    options.headers = { "Content-Type": "application/json" };
    options.body = JSON.stringify({ words });
  }
  const response = await fetch(url, options);
  if (!response.ok) throw new Error(`Dictionary lookup failed (${response.status})`);
  const data = await response.json() as { results?: unknown } | null;
  if (!Array.isArray(data?.results) || data.results.length !== words.length) throw new Error("Invalid dictionary response");
  const results = data.results;
  return words.map((query, index) => parseResult(results[index], query));
}

export async function lookupJapanese(words: readonly string[], signal: AbortSignal): Promise<DictionaryResult[]> {
  const results = new Map<string, DictionaryResult>();
  const missing: string[] = [];
  for (const word of new Set(words)) {
    const cached = cache.get(word);
    if (cached) results.set(word, cached);
    else missing.push(word);
  }
  for (let index = 0; index < missing.length; index += batchSize) {
    const batch = await lookupBatch(missing.slice(index, index + batchSize), signal);
    for (const result of batch) {
      results.set(result.query, result);
      cache.set(result.query, result);
      if (cache.size > 300) cache.delete(cache.keys().next().value!);
    }
  }
  return words.map(word => results.get(word)!);
}
