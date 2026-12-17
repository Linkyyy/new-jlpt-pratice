"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import FavoriteOrganizer from "@/components/favorite-organizer";
import FolderManager from "@/components/folder-manager";
import type { CatalogQuestion } from "@/data/practice-papers";
import { useI18n } from "@/lib/i18n";

const panels = { settings: "收藏设置", organize: "批量整理收藏", folders: "管理收藏夹" };
type Panel = keyof typeof panels;

// Keep one modal and one backdrop while navigating between the three views.
export default function CollectionSettings({ catalog, initialFolderId, children }: {
  catalog: readonly CatalogQuestion[];
  initialFolderId: string;
  children: ReactNode;
}) {
  const { t } = useI18n();
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [panel, setPanel] = useState<Panel>("settings");
  const [open, setOpen] = useState(false);
  const previous = useRef<Panel>("settings");

  useEffect(() => {
    const sheet = dialog.current;
    if (!open || !sheet) return;
    const origin = sheet.querySelector<HTMLButtonElement>(`[data-open-panel="${previous.current}"]`);
    (origin ?? heading.current)?.focus();
    previous.current = panel;
  }, [open, panel]);

  // Soft keyboards can shrink just the visual viewport on mobile browsers.
  useEffect(() => {
    const viewport = window.visualViewport;
    const sheet = dialog.current;
    if (!open || !viewport || !sheet) return;
    function resize() {
      if (!viewport || !sheet || viewport.scale !== 1) return;
      sheet.style.setProperty("--visible-height", `${viewport.height}px`);
      sheet.style.setProperty("--keyboard-gap", `${Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)}px`);
    }
    resize();
    viewport.addEventListener("resize", resize);
    viewport.addEventListener("scroll", resize);
    return () => {
      viewport.removeEventListener("resize", resize);
      viewport.removeEventListener("scroll", resize);
    };
  }, [open]);

  return <>
    <button className="collection-icon-action" type="button" aria-label={t("收藏设置")} title={t("收藏设置")}
      aria-haspopup="dialog" aria-controls={id} onClick={() => { dialog.current?.showModal(); setOpen(true); }}>
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="12" cy="19" r="1.8" /></svg>
    </button>
    <dialog ref={dialog} id={id} aria-labelledby={id + "-title"} data-panel={panel}
      className="collection-sheet mobile-drawer mobile-drawer-framed"
      onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
      onCancel={event => {
        if (panel === "settings") return;
        event.preventDefault();
        setPanel("settings");
      }}
      onClose={() => { setOpen(false); setPanel("settings"); previous.current = "settings"; }}>
      <div className="collection-sheet-frame">
        <header className="collection-sheet-header">
          {panel !== "settings" && <button type="button" className="collection-icon-action" aria-label={t("返回收藏设置")} onClick={() => setPanel("settings")}>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 5-7 7 7 7" /></svg>
          </button>}
          <h2 id={id + "-title"} ref={heading} tabIndex={-1} className="min-w-0 flex-1 text-base font-bold outline-none">{t(panels[panel])}</h2>
          <button type="button" className="collection-icon-action" aria-label={t("关闭")} onClick={() => dialog.current?.close()}>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M5 5l14 14M5 19 19 5" /></svg>
          </button>
        </header>
        {panel === "settings" ? <div className="min-h-0 overflow-y-auto overscroll-contain px-4 pb-4">
          <div className="collection-tools">
            {(["organize", "folders"] as const).map(key => <button key={key} type="button" data-open-panel={key} onClick={() => setPanel(key)}>
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                {key === "organize" ? <path d="m3 6 2 2 3-4m-5 9 2 2 3-4m-5 9 2 2 3-4M12 6h9m-9 7h9m-9 7h9" />
                  : <path d="M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM3 10h18" />}
              </svg>
              {t(panels[key])}
            </button>)}
          </div>
          {children}
        </div> : panel === "organize" ? <FavoriteOrganizer catalog={catalog} initialFolderId={initialFolderId} /> : <FolderManager />}
      </div>
    </dialog>
  </>;
}
