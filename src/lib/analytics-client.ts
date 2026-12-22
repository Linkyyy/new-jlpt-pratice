"use client";

import type { AnalyticsAnswer, AnalyticsBatch } from "./analytics";
import { features, pages, type Feature, type Page } from "./analytics-features";
import { isFeedbackQuestionId } from "./question-feedback";

const enabledKey = "jlpt-practice.metrics.enabled";
const deviceKey = "jlpt-practice.metrics.login-device";
const visitorKey = "jlpt-practice.metrics.visitor";
const prefix = "jlpt-practice.metrics.batch.";
const day = 86400000;
export const batchInterval = 120000;
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const listeners = new Set<() => void>();
let disabledHere = false;
let pendingDevice: string | undefined;
let active: AnalyticsBatch | null = null;
let inFlight: Promise<void> | null = null;
let sending: AbortController | null = null;

export function analyticsEnabled() {
  try {
    if (disabledHere || typeof crypto.randomUUID !== "function") return false;
    const saved = localStorage.getItem(enabledKey);
    if (saved !== null) return saved === "1";
    return navigator.doNotTrack !== "1" && !(navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl;
  } catch { return false; }
}
export function subscribeAnalyticsPreference(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
function pendingKeys() {
  return Object.keys(localStorage).filter(key => key.startsWith(prefix));
}
function clearQueue() {
  active = null;
  pendingDevice = undefined;
  sending?.abort();
  try {
    localStorage.removeItem(visitorKey);
    localStorage.removeItem(deviceKey);
    for (const key of pendingKeys()) localStorage.removeItem(key);
  } catch { /* Storage permission may have been revoked. */ }
}
export function setAnalyticsEnabled(value: boolean) {
  disabledHere = !value;
  if (!value) clearQueue();
  let saved = true;
  try { localStorage.setItem(enabledKey, value ? "1" : "0"); } catch { saved = false; }
  listeners.forEach(notify => notify());
  return saved;
}
export function analyticsStorageChanged(event: StorageEvent) {
  if (event.key !== enabledKey && event.key !== null) return;
  disabledHere = false;
  if (!analyticsEnabled()) clearQueue();
  listeners.forEach(notify => notify());
}

// Use a different ID for authenticated activity. Persist it only after the
// server confirms a valid session. No device ID goes into anonymous batches.
export function loginDeviceHeaders(): Record<string, string> {
  if (!analyticsEnabled()) return {};
  try {
    const stored = localStorage.getItem(deviceKey);
    const device = stored && uuid.test(stored) ? stored : (pendingDevice ??= crypto.randomUUID());
    const headers: Record<string, string> = { "X-JLPT-Device": device };
    if (navigator.maxTouchPoints > 1 && /Macintosh/i.test(navigator.userAgent)) headers["X-JLPT-Touch-Mac"] = "1";
    return headers;
  } catch { return {}; }
}
export function confirmLoginDevice(device: string) {
  if (!pendingDevice || pendingDevice !== device || !analyticsEnabled()) return;
  try {
    localStorage.setItem(deviceKey, device);
    pendingDevice = undefined;
  } catch { /* Keep a stable ID for this tab if storage is full. */ }
}

// No account/cookie linkage. Rotate even on a device that is used continuously.
function visitor(now: number) {
  const [id, born] = (localStorage.getItem(visitorKey) ?? "").split("/");
  if (uuid.test(id) && Number(born) <= now && now - Number(born) < 30 * day) return id;
  const fresh = crypto.randomUUID();
  localStorage.setItem(visitorKey, fresh + "/" + now);
  return fresh;
}

function validAnswer(answer: AnalyticsAnswer) {
  return typeof answer.attemptId === "string" && (uuid.test(answer.attemptId) || /^study-[a-z0-9]{1,16}-[a-z0-9]{1,16}$/.test(answer.attemptId))
    && isFeedbackQuestionId(answer.questionId) && answer.questionId.length <= 96
    && ["A", "B", "C", "D"].includes(answer.selectedOptionId)
    && (answer.mode === "practice" || answer.mode === "exam") && Object.keys(answer).length === 4;
}
function validCounts(values: object, labels: object) {
  return Object.entries(values).every(([key, n]) => Object.hasOwn(labels, key) && Number.isInteger(n) && n > 0 && n <= 1000);
}
function readBatch(key: string) {
  try {
    const { batch, closed }: { batch: AnalyticsBatch; closed: boolean } = JSON.parse(localStorage.getItem(key) ?? "null");
    const age = Date.now() - batch.at;
    if (Object.keys(batch).length === 6 && typeof batch.id === "string" && uuid.test(batch.id) && key === prefix + batch.id
      && typeof batch.visitor === "string" && uuid.test(batch.visitor)
      && Number.isSafeInteger(batch.at) && age >= -60000 && age < 7 * day
      && validCounts(batch.views, pages) && validCounts(batch.clicks, features)
      && Array.isArray(batch.answers) && batch.answers.length <= 100) {
      // A stale or malformed answer must not discard unrelated usage counters.
      batch.answers = batch.answers.filter(answer => answer && validAnswer(answer));
      return { batch, ready: closed === true || age >= batchInterval };
    }
  } catch { /* Treat corrupt local state as expired. */ }
  localStorage.removeItem(key);
  return null;
}
function jstDay(at: number) { return Math.floor((at + 9 * 3600000) / day); }

// A signed-in tab can stay open for days. Recheck its session on actual use
// after midnight in Japan or after opting back in, without a polling timer.
export function watchLoginActivity(checkSession: () => Promise<unknown>) {
  let checked = analyticsEnabled() ? jstDay(Date.now()) : null;
  let retryAt = 0;
  function resume() {
    const now = Date.now(), today = jstDay(now);
    if (checked === today || now < retryAt || document.hidden || !navigator.onLine || !analyticsEnabled()) return;
    checked = today;
    void checkSession().catch(() => {
      checked = null;
      retryAt = Date.now() + 60000;
    });
  }
  const unsubscribe = subscribeAnalyticsPreference(() => {
    if (!analyticsEnabled()) checked = null;
    else resume();
  });
  const events = ["visibilitychange", "click", "keydown"];
  for (const event of events) document.addEventListener(event, resume, { capture: true });
  window.addEventListener("online", resume);
  return () => {
    unsubscribe();
    for (const event of events) document.removeEventListener(event, resume, { capture: true });
    window.removeEventListener("online", resume);
  };
}

// Each tab owns its open batch. Other tabs may retry only after its mutation window closes.
// Another request always uses a new UUID, even if the previous acknowledgement was lost.
function seal() {
  if (!active) return;
  try {
    localStorage.setItem(prefix + active.id, JSON.stringify({ batch: active, closed: true }));
  } catch { /* Another tab can still recover the previous snapshot when it expires. */ }
  active = null;
}
function record(update: (batch: AnalyticsBatch) => boolean) {
  if (!analyticsEnabled()) return;
  try {
    const now = Date.now();
    if (active && (now - active.at >= batchInterval || now < active.at || jstDay(active.at) !== jstDay(now))) seal();
    if (!active) {
      // Bound the offline queue so diagnostics never crowd out a user's study data.
      const old = pendingKeys().map(readBatch).filter(entry => entry !== null).sort((a,b) => b.batch.at - a.batch.at);
      for (const entry of old.slice(11)) localStorage.removeItem(prefix + entry.batch.id);
      active = { id: crypto.randomUUID(), visitor: visitor(now), at: now, views: {}, clicks: {}, answers: [] };
    }
    const full = update(active);
    localStorage.setItem(prefix + active.id, JSON.stringify({ batch: active, closed: false }));
    if (full) { seal(); void flushAnalytics(); }
  } catch { active = null; }
}

export function trackPage(key: Page) {
  if (Object.hasOwn(pages, key)) record(batch => (batch.views[key] = (batch.views[key] ?? 0) + 1) >= 1000);
}
export function trackClick(key: Feature) {
  if (Object.hasOwn(features, key)) record(batch => (batch.clicks[key] = (batch.clicks[key] ?? 0) + 1) >= 1000);
}
export function trackSubmissions(answers: AnalyticsAnswer[]) {
  const valid = answers.filter(validAnswer);
  for (let start = 0; start < valid.length;) {
    const before = start;
    record(batch => {
      const section = valid.slice(start, start + 100 - batch.answers.length);
      batch.answers.push(...section);
      start += section.length;
      return batch.answers.length >= 100;
    });
    if (start === before) break;
  }
}

async function sendReady() {
  if (!navigator.onLine) return;
  const controller = new AbortController();
  sending = controller;
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const queued = pendingKeys().map(readBatch).filter(entry => entry?.ready);
    for (const entry of queued.slice(0, 4)) {
      if (!entry || controller.signal.aborted || !analyticsEnabled()) break;
      const response = await fetch("/api/analytics", {
        method: "POST", credentials: "omit", referrerPolicy: "origin", keepalive: true,
        headers: { "Content-Type": "application/json" }, body: JSON.stringify(entry.batch),
        signal: controller.signal,
      });
      if (!response.ok && ![400, 413, 422].includes(response.status)) break;
      localStorage.removeItem(prefix + entry.batch.id);
    }
  } catch { /* Network or storage unavailable. The same immutable batch can be retried. */ }
  finally { clearTimeout(timeout); sending = null; }
}

export async function flushAnalytics(closeBatch = true) {
  if (!analyticsEnabled()) { clearQueue(); return; }
  if (closeBatch) seal();
  if (inFlight) await inFlight;
  if (!inFlight && analyticsEnabled()) {
    inFlight = sendReady().finally(() => { inFlight = null; });
  }
  return inFlight;
}
