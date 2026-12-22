import type { LearningBackup } from "./learning-backup";
import type { FavoritesData } from "./favorites-store";
import type { StudyAnswer, StudyAttempt, StudyData } from "./study-store";
import type { UserPreferences } from "./user-preferences";
import type { SavedDisplay } from "./display-preferences";
import { mergeTermStudyData, type TermStudyData } from "./term-study-data";

// Compare the JSON representation, including array order but not object key order.
// Some optional fields exist as undefined in memory and disappear in transit.
function equal(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((item, i) => equal(item, b[i]));
  if (Array.isArray(b)) return false;
  const left = a as Record<string, unknown>, right = b as Record<string, unknown>;
  for (const key of Object.keys(left)) {
    if (!equal(left[key], Object.hasOwn(right, key) ? right[key] : undefined)) return false;
  }
  return Object.keys(right).every(key => right[key] === undefined || Object.hasOwn(left, key));
}

export function sameBackup(a: LearningBackup, b: LearningBackup): boolean {
  return a.version === b.version && a.format === b.format && equal(a.study, b.study)
    && equal(a.favorites, b.favorites) && equal(a.terms, b.terms)
    && equal(a.preferences, b.preferences) && equal(a.display, b.display);
}

// An item missing on one side was removed only if both devices already knew it.
// Cloud order first makes a clean pull stable and avoids a subsequent upload.
function reconcile<T>(
  local: readonly T[], remote: readonly T[], base: readonly T[] | undefined,
  key: (item: T) => string, combine: (local: T, remote: T, base?: T) => T,
): T[] {
  const before = new Map(base?.map(item => [key(item), item]));
  const additions = new Map(local.map(item => [key(item), item]));
  const result: T[] = [];
  for (const item of remote) {
    const id = key(item), current = additions.get(id);
    if (current !== undefined) {
      result.push(combine(current, item, before.get(id)));
      additions.delete(id);
    } else if (!before.has(id)) result.push(item);
  }
  for (const [id, item] of additions) if (!before.has(id)) result.push(item);
  return result;
}
function membership(local: readonly string[], remote: readonly string[], base?: readonly string[]) {
  return reconcile(local, remote, base, id => id, id => id);
}

function mergeFavorites(local: FavoritesData, remote: FavoritesData, base?: FavoritesData): FavoritesData {
  const proposed = reconcile(local.folders, remote.folders, base?.folders, f => f.id,
    (a, b, old) => old && b.name === old.name ? a : b);
  // Independent devices can create identically named folders with different IDs.
  const defaultFolder = proposed.find(f => f.id === "default")!;
  const names = new Map([[defaultFolder.name.toLocaleLowerCase(), defaultFolder.id]]);
  const aliases = new Map<string, string>();
  const folders = proposed.filter(f => {
    const name = f.name.toLocaleLowerCase(), id = names.get(name) ?? f.id;
    names.set(name, id);
    aliases.set(f.id, id);
    return f.id === id;
  });
  const entries = reconcile(local.entries, remote.entries, base?.entries, e => e.questionId, (a, b, old) => ({
    questionId: b.questionId,
    folderIds: membership(a.folderIds, b.folderIds, old?.folderIds),
    savedAt: Date.parse(a.savedAt) < Date.parse(b.savedAt) ? a.savedAt : b.savedAt,
  })).map(e => {
    const folderIds = [...new Set(e.folderIds.flatMap(id => aliases.has(id) ? [aliases.get(id)!] : []))];
    return { ...e, folderIds: folderIds.length ? folderIds : ["default"] };
  });
  return { version: 2, folders, entries };
}

const stage = { written: 0, break: 1, listening: 2 };

function mergeAttempt(a: StudyAttempt, b: StudyAttempt, old?: StudyAttempt): StudyAttempt {
  // Published results and locked exam sections are immutable, regardless of clock skew.
  if (b.status === "completed") return b;
  if (a.status === "completed") return a;
  if (a.status !== b.status) return a.status === "active" ? a : b;
  const latest = a.updatedAt > b.updatedAt ? a : b;
  if (a.paperId !== b.paperId || a.mode !== b.mode || a.createdAt !== b.createdAt) return latest;
  if (a.examStage !== b.examStage) return stage[a.examStage ?? "written"] > stage[b.examStage ?? "written"] ? a : b;

  const answers: Record<string, StudyAnswer> = Object.create(null);
  const questions = latest.questions.map((q, i) => {
    const left = a.answers[q.id], right = b.answers[q.id];
    let answer = latest.answers[q.id];
    if (a.questions[i]?.id === q.id && b.questions[i]?.id === q.id && equal(a.questions[i].optionIds, b.questions[i].optionIds)) {
      if (right?.submitted || left?.submitted) answer = right?.submitted ? right : left;
      else if (!left || !right) answer = right ?? left;
      else if (equal(right, old?.answers[q.id])) answer = left;
      else if (equal(left, old?.answers[q.id])) answer = right;
    }
    if (answer) answers[q.id] = answer;
    // A listening key may have become available after the other device submitted.
    return answer?.submitted ? (answer === right ? b : a).questions[i] : q;
  });
  return { ...latest, questions, answers, elapsedSeconds: Math.max(a.elapsedSeconds, b.elapsedSeconds) };
}

function mergeStudy(local: StudyData, remote: StudyData, base?: StudyData): StudyData {
  const attempts = reconcile(local.attempts, remote.attempts, base?.attempts, a => a.id, mergeAttempt);
  const days = new Set(membership(local.activityDays, remote.activityDays, base?.activityDays));
  // A clear on one device and fresh answers on another may share today's date.
  if (base?.activityDays.length) {
    const removed = new Set(base.activityDays.filter(day => !days.has(day)));
    if (removed.size) {
      const visited = new Set([...remote.activityDays, ...local.activityDays]);
      const japan = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit" });
      for (const attempt of attempts) {
        if (attempt.status !== "completed" && !Object.keys(attempt.answers).length) continue;
        const day = japan.format(attempt.updatedAt);
        if (removed.has(day) && visited.has(day)) days.add(day);
      }
    }
  }
  return { version: 1, attempts, activityDays: [...days].sort() };
}

function mergeTerms(local?: TermStudyData, remote?: TermStudyData, base?: TermStudyData) {
  if (!local || equal(local, base)) return remote ?? local;
  if (!remote || equal(remote, base)) return local;
  // Preserve a concurrent group change alongside the newest review. Let the
  // existing term merger resolve removals, deleted groups and named aliases.
  const entries = reconcile(local.entries, remote.entries, base?.entries, e => e.key, (a, b, old) => {
    const newest = a.updatedAt > b.updatedAt ? a : b;
    const reviewed = (a.reviewedAt ?? 0) > (b.reviewedAt ?? 0) ? a : b;
    const merged = { ...newest, savedAt: Math.min(a.savedAt, b.savedAt) };
    if (a.groupIds && b.groupIds) {
      const ids = membership(a.groupIds, b.groupIds, old?.groupIds);
      merged.groupIds = ids.length ? ids : ["default"];
    }
    if ((reviewed.reviewedAt ?? 0) > (newest.reviewedAt ?? 0)) {
      const { reviewedAt, reviews, schedule, status } = reviewed;
      Object.assign(merged, { reviewedAt, reviews, schedule, status });
    }
    return merged;
  });
  return mergeTermStudyData({ ...remote, entries }, { ...local, entries: [] });
}

// Accept local changes only to settings untouched in the cloud. A first login
// or simultaneous edits to a single field prefer the cloud's explicit choice.
function settings<T extends object>(local: T, remote: T, base: T): T {
  const result = { ...remote };
  for (const key of Object.keys(local) as (keyof T)[]) {
    if (local[key] !== base[key] && remote[key] === base[key]) result[key] = local[key];
  }
  return result;
}

function mergePreferences(local?: UserPreferences, remote?: UserPreferences, base?: UserPreferences) {
  if (!local || !remote || !base) return remote ?? local;
  const home = settings(local.home, remote.home, base.home);
  return {
    ...remote,
    // Random papers do not support the "all" category.
    home: home.year === "random" && home.type === "all" ? { ...home, year: remote.home.year, type: remote.home.type } : home,
    practice: settings(local.practice, remote.practice, base.practice),
    favorites: settings(local.favorites, remote.favorites, base.favorites),
    frequency: local.frequency && remote.frequency && base.frequency
      ? settings(local.frequency, remote.frequency, base.frequency) : remote.frequency ?? local.frequency,
  };
}
function mergeDisplay(local?: SavedDisplay, remote?: SavedDisplay, base?: SavedDisplay) {
  if (!local || !remote || !base) return remote ?? local;
  return {
    ...settings(local, remote, base),
    modes: local.modes && remote.modes && base.modes ? settings(local.modes, remote.modes, base.modes) : remote.modes ?? local.modes,
    dayColors: local.dayColors && remote.dayColors && base.dayColors ? settings(local.dayColors, remote.dayColors, base.dayColors) : remote.dayColors ?? local.dayColors,
  };
}

export function mergeSyncBackup(local: LearningBackup, remote: LearningBackup, base: LearningBackup | null): LearningBackup {
  return {
    ...local,
    favorites: mergeFavorites(local.favorites, remote.favorites, base?.favorites),
    study: mergeStudy(local.study, remote.study, base?.study),
    terms: mergeTerms(local.terms, remote.terms, base?.terms),
    preferences: mergePreferences(local.preferences, remote.preferences, base?.preferences),
    display: mergeDisplay(local.display, remote.display, base?.display),
  };
}
