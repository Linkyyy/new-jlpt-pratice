import { japaneseWordRanges } from "./inflections";
import type { WordLevel } from "./levels.mjs";
import { sentenceKey, sentences, visibleAt } from "./ranges.mjs";

type PackedWord = [start: number, end: number, grade: number, lemma?: string];
type Index = Record<string, PackedWord[]>;
export interface LookupWord {
  start: number;
  end: number;
  word: string;
  lemma?: string;
}
export type FallbackGrades = ReadonlyMap<string, WordLevel | null>;
export type Segment = (text: string, grades?: FallbackGrades, level?: WordLevel) => LookupWord[] | null;

// Mixed-level collections and random practice must use the original question,
// including the original year, even if the session's label is "混合".
export function paperForQuestion(id: string, level: WordLevel) {
  const year = /^imported:(\d{6}):N[1-5]:/.exec(id)?.[1] ?? /^N[1-5]-(\d{4})-/.exec(id)?.[1];
  return year && `${year}-${level}`;
}

const pending = new Map<string, Promise<Index>>();

function loadIndex(paper: string) {
  let request = pending.get(paper);
  if (!request) {
    request = fetch(`/ja-tokens/${paper}.json`).then(async response => {
      if (!response.ok) throw new Error("Tokenizer index unavailable");
      const data = await response.json();
      if (data?.version !== 1 || !data.index || typeof data.index !== "object") throw new Error("Invalid tokenizer index");
      return data.index as Index;
    });
    pending.set(paper, request);
    request.catch(() => pending.delete(paper));
    if (pending.size > 16) pending.delete(pending.keys().next().value!);
  }
  return request;
}

// A source text can change before its prebuilt index is refreshed. Only use
// an unambiguous reference grade for an unanalysed spelling.
function fallback(entries: readonly string[][]) {
  const grades = new Map<string, WordLevel | null>();
  for (const [word, , grade] of entries) {
    if (!grades.has(word)) grades.set(word, grade as WordLevel);
    else if (grades.get(word) !== grade) grades.set(word, null);
  }
  return grades;
}

let reference: Promise<FallbackGrades> | undefined;

export function loadFallbackGrades() {
  return reference ??= import("../../data/frequency-levels/entries.json").then(({ default: entries }) => fallback(entries))
    .catch(error => { reference = undefined; throw error; });
}

export async function loadSegmenter(paper: string, questionLevel: WordLevel): Promise<Segment> {
  const index = await loadIndex(paper).catch(() => null);
  const cache = new Map<string, LookupWord[]>();
  return (text, grades, level = questionLevel) => {
    // The preference filters the current paper in place, even in mixed-level decks.
    const key = level + text;
    const known = cache.get(key);
    if (known) return known;
    const result: LookupWord[] = [];
    for (const { sentence, offset } of sentences(text)) {
      const terms = index?.[sentenceKey(sentence)];
      if (terms) {
        for (const [start, end, grade, lemma] of terms) {
          if (!visibleAt(grade ? `N${grade}` as WordLevel : null, level)) continue;
          result.push({ start: offset + start, end: offset + end, word: sentence.slice(start, end), lemma });
        }
      } else {
        // This can also happen for a single changed sentence in a valid file.
        // The all-words setting needs no reference table.
        if (!grades && level !== "N5") return null;
        for (const { start, end, word } of japaneseWordRanges(sentence)) {
          if (visibleAt(grades?.get(word) ?? null, level)) result.push({ start: offset + start, end: offset + end, word });
        }
      }
    }
    if (cache.size > 80) cache.clear();
    cache.set(key, result);
    return result;
  };
}
