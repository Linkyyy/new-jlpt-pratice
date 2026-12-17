import { useEffect, useRef, type ReactNode } from "react";
import type { ListeningTrack } from "@/data/listening-subtitles";
import { useI18n } from "@/lib/i18n";

interface TranscriptProps {
  track: ListeningTrack;
  current: number;
  playing: boolean;
  continuous: boolean;
  onModeChange: (continuous: boolean) => void;
  onSelect: (index: number) => void;
  children: ReactNode;
}

const control = "min-h-11 rounded-xl px-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 disabled:opacity-40";

function timestamp(seconds: number) {
  return `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(2).padStart(5, "0")}`;
}

export default function ListeningTranscript({ track, current, playing, continuous, onModeChange, onSelect, children }: TranscriptProps) {
  const { t } = useI18n();
  const active = useRef<HTMLButtonElement>(null);
  const { cues } = track;
  useEffect(() => {
    active.current?.scrollIntoView({ block: "nearest" });
  }, [current]);

  return <>
    <div className="listening-modes flex shrink-0 items-center justify-between gap-2 px-4 pt-1 pb-3 sm:px-5">
      <div role="group" aria-label={t("播放方式")} className="grid grid-cols-2 rounded-xl bg-slate-100 p-1">
        {[false, true].map(mode => <button key={String(mode)} type="button" aria-pressed={continuous === mode} onClick={() => onModeChange(mode)}
          className={`min-h-10 rounded-lg px-3 text-sm font-semibold sm:px-5 ${continuous === mode ? "bg-indigo-600 text-white" : "text-slate-600"}`}>
          {t(mode ? "连续播放" : "单句播放")}
        </button>)}
      </div>
      <output className="shrink-0 text-sm font-medium tabular-nums text-slate-500">{current + 1} / {cues.length}</output>
    </div>
    <ol aria-label={t("听力原文")} className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain scroll-py-2 border-y border-slate-200 p-2 sm:p-3">
      {cues.map((cue, index) => {
        const selected = index === current;
        return <li key={cue.start}>
          <button type="button" ref={selected ? active : undefined} onClick={() => onSelect(index)} aria-current={selected ? "true" : undefined}
            className={`flex w-full scroll-my-1 items-start gap-3 rounded-xl border p-3 text-left focus-visible:outline-2 focus-visible:outline-indigo-500 ${selected
              ? "border-indigo-200 bg-indigo-50 text-indigo-900" : "border-transparent text-slate-800 hover:bg-slate-50"}`}>
            <span className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-full ${selected ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-500"}`}>
              <svg viewBox="0 0 24 24" className="size-4 fill-current" aria-hidden="true">
                <path d={selected && playing ? "M3 8h3v8H3zm5-4h3v16H8zm5 2h3v12h-3zm5 3h3v6h-3z" : "M7 4v16l13-8z"} />
              </svg>
            </span>
            <span className="min-w-0 flex-1">
              <span className={`mb-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs ${selected ? "text-indigo-800" : "text-slate-500"}`}>
                <span lang="zh-CN" className="font-semibold">{cue.speaker}</span>
                <span className="tabular-nums">{timestamp(cue.start)}</span>
                {track.ask && cue.ask === track.ask && <span className="rounded bg-indigo-100 px-1.5 py-0.5 font-semibold text-indigo-800">{t("本题提问")}</span>}
              </span>
              <span lang="ja" className="question-text break-words">{cue.text}</span>
            </span>
          </button>
        </li>;
      })}
    </ol>
    <footer className="grid shrink-0 items-center gap-2 px-3 py-3 sm:px-5 sm:py-4">
      <div className="min-w-0">{children}</div>
      <div className="grid grid-cols-3 gap-2">
        <button type="button" disabled={current === 0} onClick={() => onSelect(current - 1)} className={`${control} border border-slate-200 text-indigo-600`}>{t("上一句")}</button>
        <button type="button" onClick={() => onSelect(current)} className={`${control} bg-indigo-600 text-white hover:bg-indigo-700`}>{t("重听本句")}</button>
        <button type="button" disabled={current === cues.length - 1} onClick={() => onSelect(current + 1)} className={`${control} border border-slate-200 text-indigo-600`}>{t("下一句")}</button>
      </div>
    </footer>
  </>;
}
