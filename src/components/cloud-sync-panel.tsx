"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useI18n } from "@/lib/i18n";
import { useDisplayPreferences } from "@/lib/display-preferences";
import { useFavorites } from "@/lib/favorites-store";
import { useStudyHistory } from "@/lib/study-store";
import { useTermStudy } from "@/lib/term-study-store";
import { useUserPreferences } from "@/lib/user-preferences";
import type { CloudSync } from "@/lib/cloud-sync";
import { LibraryIcon } from "./library-art";

// Mount once alongside the account provider, even when the dialog is closed.
export function SyncWatcher({ sync }: { sync: CloudSync }) {
  const favorites = useFavorites(), study = useStudyHistory(), terms = useTermStudy();
  const preferences = useUserPreferences(), display = useDisplayPreferences();
  useEffect(() => sync.start(), [sync]);
  useEffect(() => {
    sync.observe();
  }, [sync, favorites, study, terms, preferences, display]);
  return null;
}

const labels = {
  checking: "正在同步…",
  synced: "所有学习数据已同步",
  pending: "已保存到本机，等待同步",
  paused: "自动同步已关闭，可随时手动同步。",
  offline: "当前离线，数据已保留。",
  error: "同步失败，本地数据已保留。",
  switch: "本机记录曾与其他账号同步。确认归你所有后，再合并到当前账号。",
};
const action = "flex w-full min-h-11 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-55 hover:bg-indigo-700";
export function CloudSyncPanel({ sync, disabled = false }: { sync: CloudSync; disabled?: boolean }) {
  const { t, locale } = useI18n();
  const { phase, enabled, syncedAt, message } = useSyncExternalStore(sync.subscribe, sync.snapshot, sync.snapshot);
  const [confirm, setConfirm] = useState(false);
  const blocked = phase === "switch", busy = phase === "checking";
  const color = phase === "error" || blocked ? "bg-rose-500" : phase === "synced" ? "bg-emerald-500" : busy ? "bg-indigo-500" : "bg-amber-500";
  return <div className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-x-2">
      <h2 className="flex items-center gap-2 text-base font-bold"><LibraryIcon symbol="cloud" />{t("云端同步")}</h2>
      {!blocked && <button type="button" data-feature="sync.toggle" className="flex min-h-11 items-center gap-2 text-xs font-medium text-slate-600 disabled:opacity-60"
        role="switch" aria-checked={enabled} aria-label={t("自动同步")} disabled={disabled || busy} onClick={() => sync.setEnabled(!enabled)}>
        {t(enabled ? "已开启" : "已关闭")}
        <span aria-hidden="true" className={`flex h-6 w-11 items-center rounded-full p-1 ${enabled ? "justify-end bg-indigo-600" : "bg-slate-300"}`}>
          <span className="size-4 rounded-full bg-[var(--on-solid)] shadow-sm" />
        </span>
      </button>}
    </div>
    <div role="status" className="space-y-1.5">
      <div className="flex items-start gap-2 text-sm leading-6 text-slate-700">
        <span aria-hidden="true" className={`mt-2 size-2 shrink-0 rounded-full ${color}`} />
        {t(message ?? labels[phase])}
      </div>
      {syncedAt && <div className="ps-4 text-xs text-slate-500">{t("上次同步于 {0}", { 0: new Intl.DateTimeFormat(locale === "zh" ? "zh-CN" : locale, {
        month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
      }).format(syncedAt) })}</div>}
    </div>
    {blocked ? confirm ? <div className="space-y-2">
      <div className="text-sm leading-6">{t("将本机的收藏、作答记录和设置与当前账号合并，其他设备也能看到。")}</div>
      <button data-feature="sync.resolve" type="button" disabled={disabled} className={action} onClick={sync.confirmMerge}>{t("确认合并并开启同步")}</button>
      <button type="button" className="min-h-11 w-full text-sm" onClick={() => setConfirm(false)}>{t("取消")}</button>
    </div> : <button type="button" className={action} disabled={disabled} onClick={() => setConfirm(true)}>{t("检查并合并本机记录")}</button>
      : <button data-feature="sync.now" type="button" className={action} disabled={disabled || busy} onClick={sync.now}>
        <svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 10a8 8 0 0 0-14-3L3 10m0-6v6h6M4 14a8 8 0 0 0 14 3l3-3m0 6v-6h-6" />
        </svg>{t(busy ? "正在同步…" : "立即同步")}
      </button>}
  </div>;
}
