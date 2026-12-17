export type WordLevel = 'N1' | 'N2' | 'N3' | 'N4' | 'N5';
export type LevelResolver = (lemma: string, reading?: string, surface?: string) => WordLevel | null;
export function createLevelResolver(): LevelResolver;
export function createReadingResolver(): (reading: string) => WordLevel | null;
