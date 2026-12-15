import { isJapaneseFunctionWord, japaneseVerbBases, joinJapaneseVerbRanges } from "./japanese-inflections";

const dictionaryOrigin = "https://wohi.applicat.cloud";
const batchSize = 25;
const segmenter = typeof Intl.Segmenter === "function" ? new Intl.Segmenter("ja", { granularity: "word" }) : null;
const lookupLetters = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Latin}]/u;

export function japaneseWordRanges(text: string) {
  return joinJapaneseVerbRanges(text, wordRanges(text)).filter(({ word }) => !isJapaneseFunctionWord(word));
}

function wordRanges(text: string) {
  if (!segmenter) {
    // Older browsers can still look up runs of Japanese characters or romaji.
    return Array.from(text.matchAll(/[\p{Script=Han}々〆]+\p{Script=Hiragana}*|\p{Script=Hiragana}+|[\p{Script=Katakana}ー]+|\p{Script=Latin}+/gu)).flatMap(({ 0: word, index }) => {
      const end = index + word.length;
      const particle = word.match(/^([\p{Script=Han}々〆]+)([はがをにへともやの])$/u);
      if (!particle) return [{ word, start: index, end }];
      return [{ word: particle[1], start: index, end: end - 1 }, { word: particle[2], start: end - 1, end }];
    });
  }
  return Array.from(segmenter.segment(text))
    .filter(({ isWordLike, segment }) => isWordLike && lookupLetters.test(segment))
    .map(({ segment, index }) => ({ word: segment, start: index, end: index + segment.length }));
}

export function selectedJapaneseWord(text: string): string | null {
  const selection = text.trim().replace(/^[\s\p{P}]+|[\s\p{P}]+$/gu, "");
  return lookupLetters.test(selection) ? selection : null;
}

function relatedJapaneseWords(word: string, nearby: readonly string[]) {
  const normalized = word.normalize("NFKC").replace(/\s+/gu, " ").toLowerCase();
  const kanaVariant = /^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u.test(normalized)
    ? normalized.replace(/[ぁ-ゖァ-ヶ]/g, kana => String.fromCharCode(kana.charCodeAt(0) + (kana <= "ゖ" ? 0x60 : -0x60)))
    : normalized;
  const terms = japaneseWordRanges(normalized);
  const compounds = terms.flatMap(({ start, end }, index) => {
    const next = terms[index + 1];
    return next?.start === end ? [normalized.slice(start, next.end)] : [];
  });
  const parts = [...compounds, ...terms.map(term => term.word)].sort((left, right) => right.length - left.length);
  return [...new Set([normalized, ...nearby, kanaVariant, ...parts])].filter(candidate => candidate !== word);
}

export function japaneseDictionaryUrl(word: string) {
  const url = new URL("/results", dictionaryOrigin);
  url.searchParams.set("q", word);
  url.searchParams.set("lang", "ja");
  return url.href;
}

interface DictionaryEntry { word: string; reading?: string; readings: string[]; romaji?: string; pos?: string; meanings: string[] }
export interface DictionaryResult { query: string; status: "ok" | "not_found"; entries: DictionaryEntry[]; inflection?: boolean }

const cache = new Map<string, DictionaryResult>();

function parseResult(value: unknown, query: string): DictionaryResult {
  const result = value as { status?: unknown; entries?: unknown; pos?: unknown } | null;
  if (result?.status === "not_found") return { query, status: "not_found", entries: [] };
  if (result?.status !== "ok" || !Array.isArray(result.entries)) throw new Error("Invalid dictionary result");

  const entries = result.entries.slice(0, 5).flatMap((value: unknown, index) => {
    const entry = value as { word?: unknown; reading?: unknown; readings?: unknown; romaji?: unknown; pos?: unknown; meanings?: unknown } | null;
    if (typeof entry?.word !== "string") return [];
    const meanings = Array.isArray(entry.meanings) ? entry.meanings.flatMap((meaning: { zh?: unknown } | null) => {
      const zh = meaning?.zh;
      return (Array.isArray(zh) ? zh : [zh]).filter((text): text is string => typeof text === "string" && Boolean(text.trim()));
    }) : [];
    const reading = typeof entry.reading === "string" ? entry.reading : undefined;
    const readings = Array.isArray(entry.readings) ? entry.readings.filter((value): value is string => typeof value === "string" && Boolean(value.trim())) : [];
    const pos = entry.pos || (index === 0 ? result.pos : undefined);
    return [{ word: entry.word, reading: reading || readings.join(" · "),
      readings: [...new Set([...readings, ...(reading?.split(" · ") ?? [])])],
      romaji: typeof entry.romaji === "string" ? entry.romaji : undefined,
      pos: typeof pos === "string" ? pos : undefined, meanings: [...new Set(meanings)] }];
  });
  const headword = (entries.find(entry => entry.word === query)
    ?? entries.find(entry => entry.readings.includes(query) || entry.romaji === query)
    ?? entries[0])?.word;
  return { query, status: "ok", entries: entries.filter(entry => entry.word === headword) };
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

async function cachedLookups(words: readonly string[], signal: AbortSignal): Promise<DictionaryResult[]> {
  const results = new Map<string, DictionaryResult>();
  const missing: string[] = [];
  for (const word of new Set(words)) {
    const cached = cache.get(word);
    if (cached) results.set(word, cached);
    else missing.push(word);
  }
  if (missing.length) {
    const batch = await lookupBatch(missing, signal);
    for (const result of batch) {
      results.set(result.query, result);
      cache.set(result.query, result);
      if (cache.size > 300) cache.delete(cache.keys().next().value!);
    }
  }
  return words.map(word => results.get(word)!);
}

export async function lookupJapanese(word: string, signal: AbortSignal, nearby: readonly string[] = []): Promise<DictionaryResult> {
  const [exact] = await cachedLookups([word], signal);
  if (exact.status === "ok") return exact;

  const bases = japaneseVerbBases(word.normalize("NFKC"));
  for (let index = 0; index < bases.length; index += batchSize) {
    const batch = await cachedLookups(bases.slice(index, index + batchSize), signal);
    const match = batch.find(({ query, entries }) => entries.some(entry =>
      (entry.word === query || entry.readings.includes(query)) && (!entry.pos || /动词|動詞|\bverb\b/i.test(entry.pos))));
    if (match) return { ...match, inflection: true };
  }

  const alternatives = relatedJapaneseWords(word, nearby);
  for (let index = 0; index < alternatives.length; index += batchSize) {
    const batch = await cachedLookups(alternatives.slice(index, index + batchSize), signal);
    const match = batch.find(result => result.status === "ok");
    if (match) return match;
  }
  return exact;
}
