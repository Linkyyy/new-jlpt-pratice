import { memo, useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { ListeningCue, ListeningTrack } from "@/data/listening-subtitles";
import { useI18n } from "@/lib/i18n";
import { TranslationToggle } from "./inline-passage-translation";
import { JapaneseWordText } from "./japanese-dictionary";

interface TranscriptProps {
  track: ListeningTrack;
  current: number;
  playing: boolean;
  continuous: boolean;
  onModeChange: (continuous: boolean) => void;
  onSelect: (index: number) => void;
  children?: ReactNode;
}

// Avoid repeating Japanese segmentation on every update of the progress bar.
const CueText = memo(function CueText({ cue, currentAsk }: { cue: ListeningCue; currentAsk: boolean }) {
  const { t, locale } = useI18n();
  const english = locale === "en";
  return <span className="question-text min-w-0 flex-1 break-words">
    <span className="listening-speaker" lang="zh-CN">{cue.speaker}</span>
    <span lang="ja" data-ja-lookup=""><JapaneseWordText text={cue.text} /></span>
    <TranslationToggle bySentence lang={english ? "en" : "zh-CN"} entry={{ translation: english ? cue.en : cue.zh }} />
    {currentAsk && <span className="ml-2 rounded bg-indigo-100 px-1.5 py-0.5 text-xs font-semibold text-indigo-800">{t("本题提问")}</span>}
  </span>;
});

export default function ListeningTranscript({ track, current, playing, continuous, onModeChange, onSelect, children }: TranscriptProps) {
  const { t } = useI18n();
  const listId = useId();
  const [expanded, setExpanded] = useState(true);
  const active = useRef<HTMLLIElement>(null);
  const previous = useRef(current);
  const { cues } = track;
  const dialog = Boolean(children);

  useEffect(() => {
    const changed = previous.current !== current;
    previous.current = current;
    if (!changed || !expanded || window.getSelection()?.isCollapsed === false || document.querySelector(".dictionary-lookup")) return;
    active.current?.scrollIntoView({ block: "nearest" });
  }, [current, expanded]);

  const navigation = <div className="listening-navigation">
    {([
      ["上一句", -1, "M6 5h2v14H6zm12 0v14L8 12z"],
      ["重听本句", 0, "M4 12a9 9 0 1 1 2.64 6.36l1.42-1.42A7 7 0 1 0 6 12h4l-5 5-5-5z"],
      ["下一句", 1, "M16 5h2v14h-2zM6 5v14l10-7z"],
    ] as const)
      .map(([label, step, icon]) => <button type="button" key={label} aria-label={t(label)} title={t(label)}
        disabled={!cues[current + step]} onClick={() => onSelect(current + step)}>
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 fill-current"><path d={icon} /></svg>
        <span>{t(label)}</span>
      </button>)}
  </div>;

  return <>
    <div className="listening-modes">
      {!dialog && <button type="button" className="listening-heading" aria-expanded={expanded} aria-controls={listId} onClick={() => setExpanded(!expanded)}>
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 fill-none stroke-current" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d={expanded ? "m6 9 6 6 6-6" : "m9 6 6 6-6 6"} />
        </svg>
        {t("逐句精听")}
      </button>}
      <output className="text-xs font-medium tabular-nums text-slate-500">{current + 1} / {cues.length}</output>
      <div className="listening-actions">
        <div role="group" aria-label={t("播放方式")} className="grid grid-cols-2 rounded-xl bg-slate-100 p-1">
          {[false, true].map(mode => <button key={String(mode)} type="button" aria-pressed={continuous === mode} onClick={() => onModeChange(mode)}
            className={`min-h-9 rounded-lg px-2 text-xs font-semibold sm:px-3 sm:text-sm ${continuous === mode ? "bg-indigo-600 text-white" : "text-slate-600"}`}>
            {t(mode ? "连续播放" : "单句播放")}
          </button>)}
        </div>
        {!dialog && navigation}
      </div>
    </div>
    <ol id={listId} hidden={!expanded} aria-label={t("听力原文")} className="listening-transcript">
      {cues.map((cue, index) => {
        const selected = index === current;
        return <li key={cue.start} ref={selected ? active : undefined} aria-current={selected ? "true" : undefined}
          onClick={event => {
            // Tapping a dictionary token or selecting text must leave playback alone.
            if (event.defaultPrevented || window.getSelection()?.isCollapsed === false) return;
            if (event.target instanceof Element && event.target.closest("button, [data-ja-word], [data-passage-insert]")) return;
            onSelect(index);
          }}>
          <button type="button" aria-label={t("播放本句")} title={t("播放本句")} className="listening-play-line" onClick={() => onSelect(index)}>
            <svg viewBox="0 0 24 24" className="size-4 fill-current" aria-hidden="true">
              <path d={selected && playing ? "M3 8h3v8H3zm5-4h3v16H8zm5 2h3v12h-3zm5 3h3v6h-3z" : "M7 4v16l13-8z"} />
            </svg>
          </button>
          <CueText cue={cue} currentAsk={track.ask !== undefined && cue.ask === track.ask} />
        </li>;
      })}
    </ol>
    {dialog && <footer className="grid shrink-0 items-center gap-2 px-3 py-3 sm:px-5 sm:py-4">
      <div className="min-w-0">{children}</div>
      {navigation}
    </footer>}
  </>;
}
