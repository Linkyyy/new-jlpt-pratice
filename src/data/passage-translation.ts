import { levels, type JLPTLevel } from "./practice-question";
import n1Index from "./passage-translations/n1-index.json";
import n2Index from "./passage-translations/n2-index.json";
import n3Index from "./passage-translations/n3-index.json";
import n4Index from "./passage-translations/n4-index.json";
import n5Index from "./passage-translations/n5-index.json";

const indices: Record<JLPTLevel, Readonly<Record<string, number>>> = {
  N1: n1Index, N2: n2Index, N3: n3Index, N4: n4Index, N5: n5Index,
};

export interface TranslatedParagraph {
  readonly original: string;
  readonly translation: string;
  readonly completedOriginal?: string;
}

export interface PassageTranslation {
  readonly paragraphs: readonly TranslatedParagraph[];
  readonly transcribedImage?: boolean;
}

export interface TranslatedSentence extends TranslatedParagraph {
  readonly combined?: boolean;
}

export interface PassageTranslationReview extends PassageTranslation {
  readonly sentences: readonly TranslatedSentence[];
}

interface PassageLocation {
  readonly level: JLPTLevel;
  readonly position: number;
}

export function passageTranslationLocation(questionId: string): PassageLocation | undefined {
  for (const level of levels) {
    const index = indices[level];
    if (Object.hasOwn(index, questionId)) return { level, position: index[questionId] };
  }
}

export function passageTranslationQuestionIds({ level, position }: PassageLocation): string[] {
  return Object.keys(indices[level]).filter(id => indices[level][id] === position);
}

function isTranslationList(value: unknown): value is TranslatedParagraph[] {
  return Array.isArray(value) && value.length > 0 && value.every(pair =>
    typeof pair?.original === "string" && !!pair.original.trim()
    && typeof pair.translation === "string" && !!pair.translation.trim()
    && (pair.completedOriginal === undefined || typeof pair.completedOriginal === "string" && !!pair.completedOriginal.trim()));
}

export function isPassageTranslationReview(value: unknown): value is PassageTranslationReview {
  return value !== null && typeof value === "object" && "paragraphs" in value && "sentences" in value
    && isTranslationList(value.paragraphs) && isTranslationList(value.sentences);
}

export async function fetchPassageTranslation(questionId: string, signal: AbortSignal): Promise<PassageTranslationReview> {
  const query = new URLSearchParams({ id: questionId });
  const response = await fetch(`/api/practice/passage-translation?${query}`, { signal });
  if (!response.ok) throw new Error("Passage translation request failed");
  const data: unknown = await response.json();
  if (!isPassageTranslationReview(data)) throw new Error("Invalid passage translation data");
  return data;
}
