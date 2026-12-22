"use client";

import { isLearningBackup } from "./backup-validation";
import { CloudRequestError, requestCloudBackup as api, type BackupInfo, type CloudState } from "./cloud-backup-client";
import { applySyncBackup, createLearningBackup, type LearningBackup } from "./learning-backup";
import { sameBackup, mergeSyncBackup } from "./sync-merge";
import { withoutStudyHistory } from "./study-history-data";
import { STUDY_STORAGE_KEY } from "./study-store";
import { FAVORITES_STORAGE_KEY } from "./favorites-store";
import { TERM_STUDY_STORAGE_KEY } from "./term-study-store";
import { DISPLAY_STORAGE_KEY } from "./display-preferences";
import { PREFERENCES_STORAGE_KEY } from "./user-preferences";

export const SYNC_KEY = "jlpt-practice.sync.v1";
export const SESSION_EVENT = "jlpt-practice.account.changed";
const STUDY_DELAY = 5 * 60_000, EDIT_DELAY = 30_000;
const storageError = "无法保存同步状态，请检查浏览器存储空间和权限。";
const readError = "云备份格式无效，本地记录未修改。";

type Phase = "checking" | "synced" | "pending" | "offline" | "error" | "paused" | "switch";
export interface SyncStatus {
  phase: Phase;
  enabled: boolean;
  syncedAt?: number;
  message?: string;
}
interface Checkpoint {
  username: string;
  paused: boolean;
  revision: string | null;
  base: LearningBackup | null;
  syncedAt?: number;
}

function readCheckpoint(): Checkpoint | null {
  try {
    const raw = localStorage.getItem(SYNC_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw);
    if (typeof value?.username === "string" && typeof value.paused === "boolean"
      && (value.revision === null || typeof value.revision === "string")
      && (value.base === null && value.revision === null || isLearningBackup(value.base))) return value;
  } catch { /* Refuse to sync until the last known owner can be checked. */ }
  throw new CloudRequestError(400, storageError);
}
function saveCheckpoint(checkpoint: Checkpoint) {
  try { localStorage.setItem(SYNC_KEY, JSON.stringify(checkpoint)); }
  catch { throw new CloudRequestError(400, storageError); }
}
// Purge the second local copy as well, including when auto-sync is paused.
// Clearing history while signed out must never clear the next user's cloud copy.
export function clearSyncHistory() {
  const cp = readCheckpoint();
  if (cp?.base) saveCheckpoint({
    ...cp, revision: null, syncedAt: undefined,
    base: { ...cp.base, study: withoutStudyHistory(cp.base.study) },
  });
}

function localBackup() {
  const result = createLearningBackup();
  if (!result.ok) throw new CloudRequestError(400, result.error);
  return result.data;
}
function hasData(data: LearningBackup) {
  return data.study.attempts.length || data.study.activityDays.length || data.favorites.entries.length ||
    data.favorites.folders.length > 1 || data.terms?.entries.length || data.terms?.groups?.length ||
    data.terms?.presets?.length || localStorage.getItem(PREFERENCES_STORAGE_KEY) || localStorage.getItem(DISPLAY_STORAGE_KEY);
}
// Every intentional removal writes an empty store. A missing key can instead
// mean that browser storage was partially cleared; never upload it as a delete.
function recoverMissing(local: LearningBackup, base: LearningBackup | null): LearningBackup {
  if (!base) return local;
  return {
    ...local,
    study: localStorage.getItem(STUDY_STORAGE_KEY) === null ? base.study : local.study,
    favorites: localStorage.getItem(FAVORITES_STORAGE_KEY) === null ? base.favorites : local.favorites,
    terms: localStorage.getItem(TERM_STUDY_STORAGE_KEY) === null ? base.terms ?? local.terms : local.terms,
    preferences: localStorage.getItem(PREFERENCES_STORAGE_KEY) === null ? base.preferences ?? local.preferences : local.preferences,
    display: localStorage.getItem(DISPLAY_STORAGE_KEY) === null ? base.display ?? local.display : local.display,
  };
}

// A controller belongs to one authenticated session. The checkpoint is shared
// with other tabs, since the five learning stores and the cookie are shared too.
export class CloudSync {
  private status: SyncStatus = { phase: "checking", enabled: true };
  private listeners = new Set<() => void>();
  private timer?: ReturnType<typeof setTimeout>;
  private due = Infinity;
  private retry = 0;
  private active = false;
  private running = false;
  private again = false;
  private observed?: LearningBackup;
  private request?: AbortController;
  private generation = 0;
  private revision: string | null;

  constructor(private username: string, backup: BackupInfo | null, private onSession: (state: CloudState) => void) {
    this.revision = backup?.revision ?? null;
  }
  snapshot = () => this.status;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };
  private show(phase: Phase, message?: string, extra?: Partial<SyncStatus>) {
    this.status = { ...this.status, ...extra, phase, message };
    this.listeners.forEach(listener => listener());
  }
  private clearTimer() {
    clearTimeout(this.timer);
    this.due = Infinity;
  }
  private schedule(delay: number) {
    if (this.due <= Date.now() + delay) return;
    this.clearTimer();
    this.due = Date.now() + delay;
    this.timer = setTimeout(() => void this.run(this.retry ? "retry" : "save"), delay);
  }
  private fail(error: unknown) {
    if (error instanceof CloudRequestError && error.status === 401) {
      this.onSession({ configured: true, user: null, backup: null });
      return;
    }
    const retryable = !(error instanceof CloudRequestError) || error.status >= 500 || [409, 429].includes(error.status);
    if (retryable && this.status.enabled) {
      this.show(navigator.onLine ? "error" : "offline", "连接暂时中断，数据已保留，将自动重试。");
      if (navigator.onLine) {
        this.retry = error instanceof CloudRequestError && error.status === 429 ? STUDY_DELAY : Math.min(STUDY_DELAY, this.retry * 2 || 15_000);
        this.schedule(this.retry);
      }
    } else {
      this.show("error", error instanceof CloudRequestError ? error.message : "连接失败，请检查网络后重试。");
    }
  }
  private checkOwner() {
    const cp = readCheckpoint();
    if (cp?.username !== this.username) {
      this.clearTimer();
      this.show("switch", undefined, { enabled: false, syncedAt: undefined });
      return null;
    }
    return cp;
  }
  private bind() {
    saveCheckpoint({ username: this.username, paused: false, revision: null, base: null });
  }
  confirmMerge = () => {
    if (!this.active || this.status.phase !== "switch") return;
    try {
      this.bind();
      this.show("checking", undefined, { enabled: true });
      void this.run("manual");
    } catch (error) { this.fail(error); }
  };
  setEnabled = (enabled: boolean) => {
    if (!this.active || this.running) return;
    try {
      const cp = this.checkOwner();
      if (!cp) return;
      saveCheckpoint({ ...cp, paused: !enabled });
      this.clearTimer();
      this.retry = 0;
      this.show(enabled ? "checking" : "paused", undefined, { enabled });
      if (enabled) void this.run("manual");
    } catch (error) { this.fail(error); }
  };
  private online = () => {
    if (this.status.enabled && (this.status.phase === "offline" || this.retry)) void this.run("retry");
  };
  private background = () => {
    if (!this.status.enabled || !this.observed || this.retry || this.status.phase === "error") return;
    this.observe();
    if (this.status.phase === "pending" || this.running) void this.run("save");
  };
  private visibility = () => {
    if (document.visibilityState === "hidden") this.background();
    else this.online();
  };
  private storage = (event: StorageEvent) => {
    if (event.key !== SYNC_KEY) return;
    try {
      const cp = this.checkOwner();
      if (!cp) return;
      if (cp.paused) {
        this.clearTimer();
        this.show("paused", undefined, { enabled: false, syncedAt: cp.syncedAt });
      } else if (!this.status.enabled) {
        this.show("checking", undefined, { enabled: true });
        void this.run("retry");
      } else if (!this.running && cp.base && sameBackup(localBackup(), cp.base)) {
        this.clearTimer();
        this.retry = 0;
        this.observed = localBackup();
        this.show("synced", undefined, { syncedAt: cp.syncedAt });
      }
    } catch (error) { this.fail(error); }
  };
  start = () => {
    this.active = true;
    window.addEventListener("online", this.online);
    window.addEventListener("pagehide", this.background);
    document.addEventListener("visibilitychange", this.visibility);
    window.addEventListener("storage", this.storage);
    try {
      if (!readCheckpoint()) this.bind();
      const cp = this.checkOwner();
      if (cp) {
        this.show(cp.paused ? "paused" : "checking", undefined, { enabled: !cp.paused, syncedAt: cp.syncedAt });
        if (!cp.paused) void this.run("open");
      }
    } catch (error) { this.fail(error); }
    return this.stop;
  };
  stop = () => {
    this.active = false;
    this.generation++;
    this.request?.abort();
    this.clearTimer();
    this.running = this.again = false;
    window.removeEventListener("online", this.online);
    window.removeEventListener("pagehide", this.background);
    document.removeEventListener("visibilitychange", this.visibility);
    window.removeEventListener("storage", this.storage);
  };
  // Compare immutable store snapshots, without serializing the history per answer.
  observe = () => {
    const old = this.observed;
    if (!this.active || !old || this.running) return;
    try {
      const next = localBackup();
      const edits = old.favorites !== next.favorites || old.terms !== next.terms || old.preferences !== next.preferences || old.display !== next.display;
      if (!edits && old.study === next.study) return;
      this.observed = next;
      if (!this.status.enabled) {
        if (this.status.phase === "synced") this.show("paused");
        return;
      }
      if (this.retry || this.status.phase === "offline") return;
      const finished = new Set(old.study.attempts.filter(a => a.status === "completed").map(a => a.id));
      if (next.study.attempts.some(a => a.status === "completed" && !finished.has(a.id))) {
        void this.run("save");
        return;
      }
      this.show(navigator.onLine ? "pending" : "offline");
      if (navigator.onLine) this.schedule(edits ? EDIT_DELAY : STUDY_DELAY);
    } catch (error) { this.fail(error); }
  };
  now = () => void this.run("manual");

  private async run(reason: "open" | "manual" | "retry" | "save") {
    if (!this.active || (!this.status.enabled && reason !== "manual")) return;
    if (this.running) {
      this.again = true;
      return;
    }
    this.clearTimer();
    if (!navigator.onLine) { this.show("offline"); return; }
    const generation = this.generation;
    const request = new AbortController();
    this.request = request;
    this.running = true;
    this.show("checking");
    try {
      const task = () => this.reconcile(reason, request.signal);
      // A second tab re-reads the committed checkpoint after acquiring the lock.
      if (navigator.locks) await navigator.locks.request(SYNC_KEY, { signal: request.signal }, task);
      else await task();
    } catch (error) {
      if (!request.signal.aborted) this.fail(error);
    } finally {
      if (generation === this.generation) {
        this.running = false;
        if (this.again && this.status.phase === "synced") {
          this.again = false;
          void this.run("save");
        } else {
          this.again = false;
          this.observe();
        }
      }
    }
  }
  private async reconcile(reason: "open" | "manual" | "retry" | "save", signal: AbortSignal) {
    const manual = reason === "manual";
    let revision = this.revision;
    // Scheduled uploads use the known revision directly. A stale conditional
    // write returns 409; a fresh read is required before trying again.
    for (let pass = 0; pass < 3; pass++) {
      if (signal.aborted) return;
      const cp = this.checkOwner();
      if (!cp || (cp.paused && !manual)) return;
      if (pass || manual || reason === "retry") {
        const latest: CloudState = await api("/auth", undefined, "GET", signal);
        if (signal.aborted) return;
        if (latest.user?.username !== this.username) { this.onSession(latest); return; }
        revision = latest.backup?.revision ?? null;
      }
      if (reason === "save" && pass === 0 && cp.base && cp.revision) {
        // Another tab saved this version after our last successful operation.
        revision = cp.revision;
      }
      let remote = cp.base;
      if (revision && (!cp.base || revision !== cp.revision)) {
        const downloaded = await api(`?account=${encodeURIComponent(this.username)}`, undefined, "GET", signal);
        if (signal.aborted) return;
        if (!isLearningBackup(downloaded.data) || !downloaded.backup?.revision) throw new CloudRequestError(422, readError);
        revision = downloaded.backup.revision;
        remote = downloaded.data;
      }
      const current = this.checkOwner();
      if (!current || (current.paused && !manual)) return;
      if (current.revision !== cp.revision) continue;
      let local = localBackup();
      const restored = recoverMissing(local, cp.base);
      const merged = remote && remote !== cp.base ? mergeSyncBackup(restored, remote, cp.base) : restored;
      if (!sameBackup(local, merged)) {
        const applied = applySyncBackup(merged);
        if (!applied.ok) throw new CloudRequestError(422, applied.error);
        local = localBackup();
      }
      this.observed = local;
      const changed = revision && remote ? !sameBackup(local, remote) : Boolean(hasData(local));
      let baseRevision = cp.revision;
      if (changed) {
        // If the next POST races another edit, the just-merged remote version
        // is our common ancestor, even if this request never receives a reply.
        if (remote && remote !== cp.base) {
          saveCheckpoint({ ...current, revision, base: remote });
          baseRevision = revision;
        }
        try {
          const uploaded = await api("", { data: local, expectedRevision: revision, expectedUsername: this.username }, "POST", signal);
          if (signal.aborted) return;
          if (!uploaded.backup?.revision) throw new CloudRequestError(503, readError);
          revision = uploaded.backup.revision;
        } catch (error) {
          if (error instanceof CloudRequestError && error.status === 409) continue;
          throw error;
        }
      }
      const previous = this.checkOwner();
      if (!previous) return;
      if (previous.revision !== baseRevision) continue;
      const syncedAt = !changed && reason === "save" ? cp.syncedAt : Date.now();
      if (syncedAt !== previous.syncedAt || previous.revision !== revision || !previous.base) {
        saveCheckpoint({ ...previous, base: local, revision, syncedAt });
      }
      this.revision = revision;
      this.retry = 0;
      this.show("synced", undefined, { syncedAt });
      return;
    }
    throw new CloudRequestError(409, "云备份已在其他设备更新，请刷新后重试。");
  }
}
