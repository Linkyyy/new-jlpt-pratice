import type { WordLevel } from './levels.mjs';
export function sentences(text: string): Generator<{sentence: string; offset: number}>;
export function visibleAt(grade: WordLevel | null, level?: WordLevel): boolean;
export function sentenceKey(sentence: string): string;
