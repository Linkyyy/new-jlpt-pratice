import { getBankCount, getBankLevels, getBankPeriods, importedBankSummary } from "@/data/bank-catalog";
import { questionTypes } from "@/data/practice-papers";
import type { StudyAttempt } from "@/lib/study-store";
import {
  isRandomPeriod,
  RANDOM_PERIOD,
  RANDOM_QUESTION_TARGET,
  createRandomPeriod,
} from "@/data/random-practice";
import type { UserPreferences } from "@/lib/user-preferences";

export type Selection = UserPreferences["home"];
export function resolveSelection(input: Selection) {
  const source = importedBankSummary.available ? input.source : "original";
  const levels = getBankLevels(source);
  const level = levels.includes(input.level) ? input.level : levels[0];
  const periods = getBankPeriods(source, level);
  const random = input.year === RANDOM_PERIOD;
  const year = random || periods.includes(input.year) ? input.year : periods[0];
  const options = questionTypes.map((item) => {
    const available =
      random && item.value === "all" ? 0 : getBankCount(source, level, year, item.value).available;
    return {
      ...item,
      count: random ? Math.min(available, RANDOM_QUESTION_TARGET) : available,
      approximate: random && item.value !== "vocabulary" && available > RANDOM_QUESTION_TARGET,
    };
  });
  const active =
    options.find((item) => item.value === input.type && item.count) ??
    options.find((item) => item.count) ??
    options[0];
  return { source, level, levels, periods, year, random, options, active };
}

export function freshPaper({ source, level, type, year, mode, examTiming }: Selection) {
  const params = new URLSearchParams({
    source,
    level,
    type,
    mode,
    year: year === RANDOM_PERIOD ? createRandomPeriod() : year,
    fresh: "1",
  });
  if (mode === "exam") params.set("timing", examTiming ?? "timed");
  return "/practice?" + params;
}

// Random sessions have unique seeds, while a fixed paper keeps its exact month.
// The exam clock is also part of the selection, so a drill can't resume a test.
export function matchesPaper(a: StudyAttempt, { source, level, year, type, mode, examTiming }: Selection) {
  return (
    a.source === source &&
    a.level === level &&
    a.type === type &&
    a.mode === mode &&
    (mode !== "exam" || (a.examTiming ?? "timed") === (examTiming ?? "timed")) &&
    (year === RANDOM_PERIOD ? isRandomPeriod(a.year) : a.year === year)
  );
}
