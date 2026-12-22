"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { CatalogQuestion } from "@/data/practice-papers";
import { isCatalogQuestion, isRecord } from "@/data/question-validation";
import { createFolder, DEFAULT_FOLDER_ID, organizeFavorites, useFavorites, type FavoriteBatchAction } from "@/lib/favorites-store";
import { useI18n } from "@/lib/i18n";
import { favoriteTitle } from "@/app/favorites/favorite-question";

const field = "h-10 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-2 text-base text-slate-900";
const button = "min-h-10 min-w-0 rounded-lg px-1 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 disabled:opacity-40";
function normalize(value: string) { return value.replace(/<[^>]*>/g, " ").normalize("NFKC").toLocaleLowerCase(); }

export default function FavoriteOrganizer({ catalog, initialFolderId = "all" }: { catalog: readonly CatalogQuestion[]; initialFolderId?: string }) {
  const { t } = useI18n();
  const { data, error: storageError } = useFavorites();
  const list = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState(initialFolderId);
  const [target, setTarget] = useState(initialFolderId === "all" ? DEFAULT_FOLDER_ID : initialFolderId);
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState<readonly string[]>([]), [pending, setPending] = useState<readonly string[]>([]);
  const [message, setMessage] = useState(""), [error, setError] = useState<string | null>(null), [retry, setRetry] = useState(0);
  const [remote, setRemote] = useState<readonly CatalogQuestion[]>([]), [request, setRequest] = useState({ key: "", error: false });
  const known = new Map([...catalog, ...remote].map(item => [item.question.id, item]));
  const missing = data.entries.filter(entry => entry.questionId.startsWith("imported:") && !known.has(entry.questionId)).map(entry => entry.questionId).sort().join("|");
  const loading = Boolean(missing) && request.key !== missing;
  useEffect(() => {
    if (!missing) return;
    const controller = new AbortController();
    async function load() {
      try {
        const ids = missing.split("|"), items: CatalogQuestion[] = [];
        for (let offset = 0; offset < ids.length; offset += 100) {
          const response = await fetch("/api/favorites/questions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: ids.slice(offset, offset + 100) }), signal: controller.signal });
          if (!response.ok) throw new Error("Failed to load favorite metadata");
          const body: unknown = await response.json();
          if (!isRecord(body) || !Array.isArray(body.questions) || !body.questions.every(isCatalogQuestion)) throw new Error("Invalid questions");
          items.push(...body.questions);
        }
        if (!controller.signal.aborted) { setRemote(previous => [...new Map([...previous, ...items].map(item => [item.question.id, item])).values()]); setRequest({ key: missing, error: false }); }
      } catch { if (!controller.signal.aborted) setRequest({ key: missing, error: true }); }
    }
    void load();
    return () => controller.abort();
  }, [missing, retry]);
  const folderNames = new Map(data.folders.map(folder => [folder.id, folder.id === DEFAULT_FOLDER_ID ? t("默认收藏夹") : folder.name]));
  const options = [...folderNames].map(([id, name]) => <option key={id} value={id}>{name}</option>);
  const activeScope = data.folders.some(folder => folder.id === scope) ? scope : "all";
  const tokens = normalize(query.trim()).split(/\s+/).filter(Boolean);
  const entries = data.entries.filter(entry => {
    if (activeScope !== "all" && !entry.folderIds.includes(activeScope)) return false;
    const item = known.get(entry.questionId);
    if (!tokens.length) return true;
    const folders = entry.folderIds.map(id => folderNames.get(id)).join(" ");
    const text = normalize([entry.questionId, folders, item && favoriteTitle(item), item?.question.prompt, item?.question.passage].filter(Boolean).join(" "));
    return tokens.every(token => text.includes(token));
  });
  const selectedIds = new Set(selected);
  const chosen = entries.filter(entry => selectedIds.has(entry.questionId)).map(entry => entry.questionId);
  const targetExists = data.folders.some(folder => folder.id === target);
  const confirming = pending.length > 0;
  function select(ids: readonly string[]) {
    setSelected(ids);
    setMessage("");
    setError(null);
    setCreating(false);
  }
  function resetResults() {
    select([]);
    list.current?.scrollTo({ top: 0 });
    list.current?.parentElement?.scrollTo({ top: 0 });
  }
  function apply(action: FavoriteBatchAction) {
    const result = organizeFavorites(action === "unfavorite" ? pending : chosen, action, target);
    setPending([]);
    if (!result.ok) { setError(result.error); return; }
    select([]);
    setMessage(result.changedCount ? t(action === "unfavorite" ? "已取消 {0} 道题的收藏。" : "已整理 {0} 道收藏题。", { 0: result.changedCount }) : t("没有需要修改的收藏。"));
  }
  function createTarget(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = createFolder(String(new FormData(event.currentTarget).get("name") ?? ""));
    if (!result.ok) { setError(result.error); return; }
    if (result.folderId) setTarget(result.folderId);
    setCreating(false);
    setError(null);
  }

  return <>
    <div inert={confirming} className="organizer-browser flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 px-4 pt-3">
        <form role="search" className="relative" onSubmit={event => { event.preventDefault(); event.currentTarget.querySelector("input")?.blur(); }}>
          <svg aria-hidden="true" viewBox="0 0 24 24" className="pointer-events-none absolute top-3 left-3 size-4 text-slate-500" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="10" cy="10" r="7" /><path d="m15 15 6 6" />
          </svg>
          <input type="search" aria-label={t("搜索收藏题目")} value={query} onChange={event => { setQuery(event.target.value); resetResults(); }}
            placeholder={t("年份、题号或题干关键词")} className={field + " pl-9"} />
        </form>
        <div className="flex min-h-12 items-center justify-between gap-2 text-sm">
          <label className="flex min-h-11 shrink-0 cursor-pointer items-center gap-2">
            <input type="checkbox" className="size-4 accent-indigo-600" aria-label={t("全选当前结果")}
              ref={input => { if (input) input.indeterminate = chosen.length > 0 && chosen.length < entries.length; }}
              checked={entries.length > 0 && chosen.length === entries.length} disabled={!entries.length}
              onChange={event => select(event.target.checked ? entries.map(entry => entry.questionId) : [])} />
            {t("全选")}
            <span className="text-xs tabular-nums text-slate-500" role="status" aria-label={t("已选 {0} / {1} 题", { 0: chosen.length, 1: entries.length })}>
              {chosen.length} / {entries.length}
            </span>
          </label>
          <select aria-label={t("整理范围")} className="h-11 min-w-0 max-w-[54%] truncate text-right text-indigo-700"
            value={activeScope} onChange={event => { setScope(event.target.value); resetResults(); }}>
            <option value="all">{t("全部收藏夹")}</option>{options}
          </select>
        </div>
      </div>
      <div ref={list} role="group" aria-label={t("待整理收藏题目")} className="min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-slate-200">
        {loading && <p role="status" className="px-4 text-xs leading-6 text-slate-500">{t("正在读取题目信息……")}</p>}
        {request.error && request.key === missing && <p role="status" className="px-4 text-xs leading-6 text-amber-800">{t("部分题目信息加载失败，可重试或按题号整理。")}
          <button type="button" onClick={() => { setRequest({ key: "", error: false }); setRetry(value => value + 1); }} className="min-h-11 px-2 font-semibold underline">{t("重试")}</button>
        </p>}
        {!entries.length && !loading && <p className="py-6 text-center text-sm text-slate-500">{t("没有匹配的收藏题目。")}</p>}
        {entries.map(entry => {
          const item = known.get(entry.questionId);
          const checked = selectedIds.has(entry.questionId);
          const names = entry.folderIds.map(id => folderNames.get(id)).join(" · ");
          return <label key={entry.questionId} className={`flex cursor-pointer items-start gap-3 border-b border-slate-100 px-4 py-2.5 ${checked ? "bg-indigo-50" : "hover:bg-slate-50"}`}>
            <input type="checkbox" checked={checked} className="mt-0.5 size-4 shrink-0 accent-indigo-600"
              onChange={event => {
                const row = event.currentTarget.closest("label");
                select(checked ? chosen.filter(id => id !== entry.questionId) : [...chosen, entry.questionId]);
                // The first selection opens the action bar and shrinks the list.
                if (!chosen.length) requestAnimationFrame(() => row?.scrollIntoView({ block: "nearest", behavior: "instant" }));
              }} />
            <span className="min-w-0">
              <span className="block text-[13px] leading-5 font-semibold wrap-anywhere">{item ? t(favoriteTitle(item)) : entry.questionId}</span>
              {item && <span lang="ja" className="block truncate text-sm leading-6 text-slate-600">{item.question.prompt.replace(/<[^>]*>/g, " ")}</span>}
              <span title={names} className="block truncate text-xs leading-5 text-slate-500">{names}</span>
            </span>
          </label>;
        })}
      </div>
    </div>
    {(chosen.length > 0 || confirming || message || error || storageError) && <footer className="organizer-actions" onKeyDown={event => {
      if (event.key !== "Escape" || event.nativeEvent.isComposing || (!creating && !confirming)) return;
      event.preventDefault();
      setCreating(false); setPending([]); setError(null);
    }}>
      {confirming ? <div role="group" aria-label={t("取消所选收藏？")}>
        <p className="text-sm font-semibold">{t("取消所选收藏？")}</p>
        <p className="mt-1 text-xs leading-5 text-slate-600">{t("将取消 {0} 道题的全部收藏归属，做题记录和错题记录保留。", { 0: pending.length })}</p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button autoFocus type="button" onClick={() => setPending([])} className={`${button} border border-slate-300`}>{t("取消")}</button>
          <button data-feature="collection.removeMany" type="button" onClick={() => apply("unfavorite")} className={`${button} bg-rose-50 text-rose-700`}>{t("确认取消收藏")}</button>
        </div>
      </div> : chosen.length > 0 && (creating ? <form onSubmit={createTarget} className="flex items-center gap-2">
        <input autoFocus required maxLength={40} name="name" aria-label={t("新收藏夹名称")} placeholder={t("新收藏夹名称")} className={field} />
        <button data-feature="collection.create" type="submit" className={`${button} shrink-0 bg-indigo-600 px-3 text-white`}>{t("新建")}</button>
        <button type="button" onClick={() => { setCreating(false); setError(null); }} className={`${button} shrink-0`}>{t("取消")}</button>
      </form> : <>
        <div className="flex items-center gap-2">
          <label className="flex min-w-0 flex-1 items-center gap-2 text-xs font-medium text-slate-600">
            <span className="shrink-0">{t("目标收藏夹")}</span>
            <select aria-label={t("目标收藏夹")} value={targetExists ? target : ""} onChange={event => setTarget(event.target.value)} className={field}>
              <option value="" disabled>{t("选择收藏夹")}</option>{options}
            </select>
          </label>
          <button data-feature="collection.create" type="button" onClick={() => setCreating(true)} aria-label={t("新建收藏夹")} title={t("新建收藏夹")}
            className="grid size-10 shrink-0 place-items-center rounded-xl bg-indigo-50 text-xl text-indigo-700">＋</button>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-2">
          <button data-feature="collection.move" type="button" disabled={!targetExists || Boolean(storageError)} onClick={() => apply("add-to-folder")} aria-label={t("批量加入收藏夹")}
            className={`${button} bg-indigo-600 text-white hover:bg-indigo-700`}>{t("加入")}</button>
          <button data-feature="collection.move" type="button" disabled={!targetExists || Boolean(storageError)} onClick={() => apply("remove-from-folder")} aria-label={t("批量移出收藏夹")}
            title={t("移出仅调整归属，无其他归属的题目保留在默认收藏夹。")} className={`${button} border border-slate-300 text-slate-700 hover:bg-slate-50`}>{t("移出")}</button>
          <button data-feature="collection.removeMany" type="button" disabled={Boolean(storageError)} onClick={() => { setPending(chosen); setError(null); }}
            className={`${button} text-rose-700 hover:bg-rose-50`}>{t("取消收藏")}</button>
        </div>
      </>)}
      {message && <p role="status" className="text-sm text-emerald-700">{message}</p>}
      {(error || storageError) && <p role="alert" className="text-sm leading-6 text-rose-700">{t(error ?? storageError)}</p>}
    </footer>}
  </>;
}
