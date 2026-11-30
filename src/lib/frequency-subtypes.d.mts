import type { FrequencySubtype } from "./bank-frequency.mjs";

export const officialFrequencySubtypes: readonly FrequencySubtype[];
export function classifyFrequencySubtype(
  question: { level: string; category: string; source?: string },
  instruction: string,
  category: string,
  problemNumber?: string,
): FrequencySubtype;
