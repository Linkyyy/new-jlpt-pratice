"use client";

import { isTermStudyData, mergeTermStudyData, type TermStudyData } from "./term-study-data";
import { TERM_STUDY_STORAGE_KEY, readTermStudySnapshot, refreshTermStudy } from "./term-study-store";
import { isLearningBackup } from "./backup-validation";
import { FAVORITES_STORAGE_KEY, isFavoritesData, mergeFavoritesData, readFavoritesSnapshot, refreshFavorites, type FavoritesData } from "./favorites-store";
import { STUDY_STORAGE_KEY, isStudyData, mergeStudyData, readStudySnapshot, refreshStudyHistory, type StudyData, type StudyResult } from "./study-store";
import { PREFERENCES_STORAGE_KEY, readUserPreferences, refreshUserPreferences, type UserPreferences } from "./user-preferences";
import { DISPLAY_STORAGE_KEY, readDisplayPreferences, refreshDisplayPreferences, type SavedDisplay } from "./display-preferences";

export interface LearningBackup {
  readonly format: "jlpt-practice-backup";
  readonly version: 1;
  readonly exportedAt: string;
  readonly favorites: FavoritesData;
  readonly study: StudyData;
  readonly terms?: TermStudyData;
  readonly preferences?: UserPreferences;
  readonly display?: SavedDisplay;
}
export function createLearningBackup(): { ok: true; data: LearningBackup } | { ok: false; error: string } {
  const favorites = readFavoritesSnapshot(), study = readStudySnapshot();
  if (!favorites.ready || !study.ready || favorites.error || study.error) return { ok: false, error: favorites.error ?? study.error ?? "正在读取本地记录，请稍后重试。" };
  const terms = readTermStudySnapshot();
  if (!terms.ready || terms.error) return {ok: false, error: terms.error ?? "正在读取本地记录，请稍后重试。"};
  const preferences = readUserPreferences();
  if (!preferences.ready || preferences.error) return { ok: false, error: preferences.error ?? "正在读取本地记录，请稍后重试。" };
  return { ok: true, data: { format: "jlpt-practice-backup", version: 1, exportedAt: new Date().toISOString(), favorites: favorites.data, study: study.data, terms: terms.data, preferences: preferences.data, display: readDisplayPreferences() } };
}
function backupParts(value: unknown): { favorites?: FavoritesData; study?: StudyData; terms?: TermStudyData; preferences?: UserPreferences; display?: SavedDisplay } | null {
  // Keep accepting the study-only files exported by earlier versions.
  if (isStudyData(value)) return { study: value };
  if (isFavoritesData(value)) return { favorites: value };
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  return isLearningBackup(value) ? { favorites: value.favorites, study: value.study, terms: value.terms, preferences: value.preferences, display: value.display } : null;
}
export function importLearningBackup(value: unknown): StudyResult {
  const incoming = backupParts(value);
  if (!incoming) return { ok: false, error: "备份格式无效，收藏和学习记录均未修改。" };
  return writeBackup(incoming, "import");
}

// A sync snapshot has already been merged against its common ancestor. Importing
// it a second time would union deleted favorites and cleared attempts back in.
export function applySyncBackup(backup: LearningBackup): StudyResult {
  if (!isLearningBackup(backup)) return { ok: false, error: "云备份格式无效，本地记录未修改。" };
  const preferences = readUserPreferences();
  if (preferences.error) return { ok: false, error: preferences.error };
  return writeBackup(backup, "sync");
}

function writeBackup(incoming: NonNullable<ReturnType<typeof backupParts>>, mode: "import" | "sync"): StudyResult {
  const favorites = readFavoritesSnapshot(), study = readStudySnapshot();
  if (incoming.favorites && favorites.error || incoming.study && study.error) return { ok: false, error: favorites.error ?? study.error! };
  const terms = readTermStudySnapshot();
  if (incoming.terms && terms.error) return {ok: false, error: terms.error};
  const writes: { key: string; value: string; old: string | null }[] = [];
  const written: typeof writes = [];
  function stage(key: string, data: unknown) {
    const value = JSON.stringify(data), old = window.localStorage.getItem(key);
    if (mode === "import" || old !== value) writes.push({ key, value, old });
  }
  try {
    if (incoming.favorites) stage(FAVORITES_STORAGE_KEY, mode === "sync" ? incoming.favorites : mergeFavoritesData(favorites.data, incoming.favorites));
    if (incoming.study) stage(STUDY_STORAGE_KEY, mode === "sync" ? incoming.study : mergeStudyData(study.data, incoming.study));
    if (incoming.preferences) stage(PREFERENCES_STORAGE_KEY, incoming.preferences);
    if (incoming.display) stage(DISPLAY_STORAGE_KEY, incoming.display);
    if (incoming.terms) {
      const merged = mode === "sync" ? incoming.terms : mergeTermStudyData(terms.data, incoming.terms);
      if (!isTermStudyData(merged)) throw new Error("Term collection exceeds import limits");
      stage(TERM_STUDY_STORAGE_KEY, merged);
    }
    if (!writes.length) return { ok: true };
    for (const write of writes) { window.localStorage.setItem(write.key, write.value); written.push(write); }
  } catch {
    let restored = true;
    for (const write of written.reverse()) {
      try { if (write.old === null) window.localStorage.removeItem(write.key); else window.localStorage.setItem(write.key, write.old); }
      catch { restored = false; }
    }
    refreshTermStudy(); refreshFavorites(); refreshStudyHistory(); refreshUserPreferences(); refreshDisplayPreferences();
    return { ok: false, error: restored ? "导入失败，请检查浏览器存储空间或权限。原收藏和学习记录已保留。" : "导入未完成，且浏览器阻止了恢复操作。部分记录可能已导入，请保留备份文件并检查存储权限。" };
  }
  refreshTermStudy(); refreshFavorites(); refreshStudyHistory(); refreshUserPreferences(); refreshDisplayPreferences();
  return { ok: true };
}
