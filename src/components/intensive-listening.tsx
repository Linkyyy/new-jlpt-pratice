"use client";

import { useId, useRef } from "react";
import { useI18n } from "@/lib/i18n";
import { useListeningReview } from "./listening-player";

export default function IntensiveListening() {
  const { t } = useI18n();
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const review = useListeningReview();
  if (!review) return null;
  if (review.inline) return <section aria-label={t("逐句精听")} tabIndex={-1} data-pen-control className="listening-inline">
    {review.transcript}
  </section>;

  const { track, dialogOpen, setDialogOpen, transcript } = review;
  function show() {
    dialog.current?.showModal();
    setDialogOpen(true);
  }

  return <>
    <button type="button" aria-haspopup="dialog" aria-controls={id} onClick={show}
      className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500">
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 fill-none stroke-current" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 15v-3a9 9 0 0 1 18 0v3M3 14a2 2 0 0 1 2-2h2v9H5a2 2 0 0 1-2-2zM21 14a2 2 0 0 0-2-2h-2v9h2a2 2 0 0 0 2-2z" />
      </svg>
      {t("逐句精听")}
    </button>
    <dialog id={id} aria-labelledby={`${id}-title`} ref={dialog} onClose={() => { if (!dialog.current?.open) setDialogOpen(false); }}
      data-pen-control className="mobile-drawer mobile-drawer-framed intensive-listening-dialog">
      <div className="flex h-full flex-col">
        <header className="flex shrink-0 items-center gap-3 px-4 pt-2 sm:px-5 sm:pt-3">
          <h2 id={`${id}-title`} className="text-lg font-bold">{t("逐句精听")}</h2>
          {track && <span className="text-xs font-medium text-slate-500" lang="ja">問題{track.section} · {track.number}番{track.ask && ` · 質問${track.ask}`}</span>}
          <button autoFocus type="button" aria-label={t("关闭")} onClick={() => dialog.current?.close()}
            className="ml-auto grid size-11 shrink-0 place-items-center rounded-full text-slate-600 hover:bg-slate-100">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 stroke-current" strokeWidth="2" strokeLinecap="round"><path d="m6 6 12 12M18 6 6 18" /></svg>
          </button>
        </header>
        {dialogOpen && transcript}
      </div>
    </dialog>
  </>;
}
