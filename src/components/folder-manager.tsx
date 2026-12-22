"use client";

import { useId, useMemo, useState, type FormEvent } from "react";
import { createFolder, DEFAULT_FOLDER_ID, deleteFolder, renameFolder, useFavorites } from "@/lib/favorites-store";
import { useI18n } from "@/lib/i18n";

const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500";
const button = `inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-semibold ${focus}`;
const iconButton = `inline-flex size-11 shrink-0 items-center justify-center rounded-xl ${focus}`;
const field = `h-11 min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 ${focus}`;

const paths = {
  add: "M12 5v14M5 12h14",
  folder: "M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z",
  lock: "M8 10V7a4 4 0 1 1 8 0v3M7 10h10a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2ZM12 14v3",
  rename: "m15 5 4 4M4 20l4.5-1L20 7.5a2.83 2.83 0 0 0-4-4L4.5 15Z",
  delete: "M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7",
  save: "m5 12 4.5 4.5L19 7",
  cancel: "M6 6l12 12M18 6 6 18",
};

function Icon({ name }: { name: keyof typeof paths }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" className="size-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name]} />
  </svg>;
}

type Action = { id: string; type: "rename" | "delete" };

export default function FolderManager() {
  const { t } = useI18n();
  const { data, ready, error: storageError } = useFavorites();
  const confirmationId = useId();
  const [action, setAction] = useState<Action | null>(null);
  const [error, setError] = useState<{ id?: string; text: string } | null>(null);
  const [message, setMessage] = useState("");
  const counts = useMemo(() => {
    const totals = new Map<string, number>();
    for (const entry of data.entries) {
      for (const id of entry.folderIds) totals.set(id, (totals.get(id) ?? 0) + 1);
    }
    return totals;
  }, [data.entries]);

  function changeAction(next: Action | null, message = "") {
    setAction(next);
    setError(null);
    setMessage(message);
  }

  function save(event: FormEvent<HTMLFormElement>, id?: string) {
    event.preventDefault();
    const form = event.currentTarget;
    const name = String(new FormData(form).get("name") ?? "");
    const result = id ? renameFolder(id, name) : createFolder(name);
    if (!result.ok) {
      setMessage("");
      setError({ id, text: result.error });
      return;
    }
    if (id) form.closest("li")?.focus();
    else form.reset();
    changeAction(null, id ? "收藏夹名称已更新。" : "已新建收藏夹。");
  }

  function remove(id: string, row: HTMLLIElement | null) {
    const result = deleteFolder(id);
    if (!result.ok) {
      setError({ id, text: result.error });
      return;
    }
    const neighbor = row?.nextElementSibling ?? row?.previousElementSibling;
    if (neighbor instanceof HTMLElement) neighbor.focus();
    changeAction(null, "收藏夹已删除。");
  }

  if (storageError) return <p role="alert" className="p-4 text-sm leading-6 text-rose-700">{t(storageError)}</p>;
  if (!ready) return <p role="status" className="p-4 text-sm text-slate-500">{t("正在读取收藏……")}</p>;

  return <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3 sm:px-5">
    <form onSubmit={save} className="flex items-center gap-2">
      <input name="name" required maxLength={40} aria-label={t("新收藏夹名称")} placeholder={t("新收藏夹名称")}
        className={field} onChange={() => changeAction(null)} />
      <button data-feature="collection.create" type="submit" aria-label={t("新建收藏夹")} className={`${button} bg-indigo-600 text-white hover:bg-indigo-700`}>
        <Icon name="add" />{t("新建")}
      </button>
    </form>
    {error && !error.id && <p role="alert" className="mt-2 text-sm text-rose-700">{t(error.text)}</p>}
    <p role="status" className="mt-2 text-xs text-indigo-700 empty:hidden">{t(message)}</p>
    <ul className="mt-3 divide-y divide-slate-200 border-t border-slate-200">
      {data.folders.map(folder => {
        const { id } = folder;
        const fixed = id === DEFAULT_FOLDER_ID;
        const name = fixed ? t("默认收藏夹") : folder.name;
        const count = counts.get(id) ?? 0;
        const active = action?.id === id ? action.type : null;
        const rename = t("重命名 {0}", { 0: name });

        function cancel(target: HTMLElement) {
          target.closest("li")?.focus();
          changeAction(null);
        }

        return <li key={id} tabIndex={-1} className="py-1 focus-visible:bg-slate-50 focus-visible:outline-indigo-500" onKeyDown={event => {
          if (active && event.key === "Escape" && !event.nativeEvent.isComposing) {
            event.preventDefault();
            event.stopPropagation();
            cancel(event.currentTarget);
          }
        }}>
          {active === "rename" ? <form className="flex items-center gap-1 py-1" onSubmit={event => save(event, id)}>
            <input autoFocus name="name" aria-label={rename} className={field} maxLength={40} required defaultValue={name}
              onFocus={event => event.currentTarget.select()} onChange={() => setError(null)} />
            <button data-feature="collection.rename" type="submit" aria-label={t("保存名称")} title={t("保存名称")} className={`${iconButton} bg-indigo-600 text-white hover:bg-indigo-700`}><Icon name="save" /></button>
            <button type="button" aria-label={t("取消编辑")} title={t("取消编辑")} className={`${iconButton} text-slate-600 hover:bg-slate-100`} onClick={event => cancel(event.currentTarget)}><Icon name="cancel" /></button>
          </form> : active === "delete" ? <div role="group" aria-labelledby={confirmationId} className="my-1 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm">
            <p id={confirmationId} className="font-semibold">{t("删除收藏夹？")} <span className="mt-1 block font-normal wrap-anywhere">{name} · {count}{t("题")}</span></p>
            {count > 0 && <p id={`${confirmationId}-note`} className="mt-1 text-xs leading-5 text-slate-600">{t("题目会保留在其他收藏夹。没有其他归属的题目会移到默认收藏夹。")}</p>}
            <div className="mt-2 flex flex-wrap justify-end gap-2">
              <button autoFocus type="button" className={`${button} border border-slate-200 bg-white hover:bg-slate-50`} onClick={event => cancel(event.currentTarget)}>{t("取消")}</button>
              <button data-feature="collection.delete" type="button" aria-describedby={count ? `${confirmationId}-note` : undefined} className={`${button} bg-rose-600 text-white hover:brightness-95`} onClick={event => remove(id, event.currentTarget.closest("li"))}>{t("确认删除收藏夹")}</button>
            </div>
          </div> : <div className="flex min-h-11 items-center gap-2">
            <span className="text-slate-500"><Icon name="folder" /></span>
            <span title={name} className="min-w-0 flex-1 truncate text-sm font-medium">{name}</span>
            <span className="shrink-0 whitespace-nowrap rounded-lg bg-slate-100 px-2 py-1 text-xs tabular-nums text-slate-600">{count}{t("题")}</span>
            <div className="flex w-22 shrink-0 justify-end">
              {fixed ? <span role="img" title={t("默认收藏夹 · 系统保留，不可删除或重命名")} aria-label={t("默认收藏夹 · 系统保留，不可删除或重命名")} className="grid size-11 place-items-center text-slate-500"><Icon name="lock" /></span> : <>
                <button data-feature="collection.rename" type="button" title={rename} aria-label={rename} onClick={() => changeAction({ id, type: "rename" })} className={`${iconButton} text-slate-600 hover:bg-indigo-50 hover:text-indigo-700`}><Icon name="rename" /></button>
                <button data-feature="collection.delete" type="button" title={t("删除收藏夹")} aria-label={`${t("删除收藏夹")} ${name}`} onClick={() => changeAction({ id, type: "delete" })} className={`${iconButton} text-rose-700 hover:bg-rose-50`}><Icon name="delete" /></button>
              </>}
            </div>
          </div>}
          {error?.id === id && <p role="alert" className="mb-2 text-sm text-rose-700">{t(error.text)}</p>}
        </li>;
      })}
    </ul>
  </div>;
}
