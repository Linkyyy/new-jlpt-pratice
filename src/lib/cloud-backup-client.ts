"use client";

export type BackupInfo = { revision: string; savedAt: number; bytes: number };
export type CloudState = { configured: boolean; user: { username: string; admin?: boolean } | null; backup: BackupInfo | null };
export class CloudRequestError extends Error { constructor(readonly status: number, message: string) { super(message); } }
export async function requestCloudBackup(path: string, body?: unknown, method = body === undefined ? "GET" : "POST", cancel?: AbortSignal) {
  const timeout = AbortSignal.timeout(20000);
  const serialized = body === undefined ? undefined : JSON.stringify(body);
  // Browsers cap the total size of pending keepalive requests at 64 KiB.
  const keepalive = Boolean(serialized && document.visibilityState === "hidden" && new Blob([serialized]).size <= 56 * 1024);
  const response = await fetch(`/api/cloud-backup${path}`, {
    method, credentials: "same-origin", cache: "no-store", keepalive,
    signal: cancel && AbortSignal.any ? AbortSignal.any([timeout, cancel]) : timeout,
    ...(serialized && { headers: { "Content-Type": "application/json" }, body: serialized }),
  });
  const result = await response.json();
  if (!response.ok) throw new CloudRequestError(response.status, result.error ?? "云服务暂时不可用，请稍后重试。");
  return result;
}
