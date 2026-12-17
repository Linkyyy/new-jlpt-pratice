"use client";

import { useId, useRef, useState } from "react";
import { listeningSource, loadListeningTrack, type ListeningSource, type ListeningTrack } from "@/data/listening-subtitles";
import type { PracticeQuestion } from "@/data/practice-question";
import { useI18n } from "@/lib/i18n";
import ListeningPlayer from "./listening-player";

export default function IntensiveListening({ question }: { question: PracticeQuestion }) {
  const source = listeningSource(question);
  return source ? <ListeningDialog key={question.id} questionId={question.id} source={source} /> : null;
}

function ListeningDialog({ questionId, source }: {
  questionId: string;
  source: ListeningSource;
}) {
  const { t } = useI18n();
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [track, setTrack] = useState<ListeningTrack | null>(null);
  const [failed, setFailed] = useState(false);

  async function load() {
    setFailed(false);
    try {
      setTrack(await loadListeningTrack(source));
    } catch {
      setFailed(true);
    }
  }

  function show() {
    // Shared questions keep the original player outside the question card.
    document.querySelectorAll<HTMLAudioElement>("audio[data-listening-player]").forEach(audio => audio.pause());
    dialog.current?.showModal();
    setOpen(true);
    if (!track) void load();
  }

  return <>
    <button type="button" aria-haspopup="dialog" aria-controls={id} onClick={show}
      className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500">
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 fill-none stroke-current" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 15v-3a9 9 0 0 1 18 0v3M3 14a2 2 0 0 1 2-2h2v9H5a2 2 0 0 1-2-2zM21 14a2 2 0 0 0-2-2h-2v9h2a2 2 0 0 0 2-2z" />
      </svg>
      {t("逐句精听")}
    </button>
    <dialog id={id} aria-labelledby={`${id}-title`} ref={dialog} onClose={() => setOpen(false)}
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
        {open && (track ? <ListeningPlayer reference={source.reference} questionId={questionId} track={track} />
          : <div className="m-auto p-5 text-center text-sm text-slate-600">
            {failed ? <>
              <p role="alert">{t("暂时无法加载听力字幕。")}</p>
              <button type="button" className="mt-2 min-h-11 px-4 font-semibold text-indigo-600" onClick={() => void load()}>{t("重试")}</button>
            </> : <p role="status">{t("正在加载听力字幕…")}</p>}
          </div>)}
      </div>
    </dialog>
  </>;
}
