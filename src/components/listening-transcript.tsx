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
  return <>
    {cue.speakerLabel && <span className="listening-speaker"
      title={cue.speakerLabel === "Q" ? t("题目播报") : cue.speaker}>{cue.speakerLabel}</span>}
    <span className="question-text min-w-0 flex-1 break-words">
      <span lang="ja" data-ja-lookup=""><JapaneseWordText text={cue.text} /></span>
      {currentAsk && <span className="ml-2 rounded bg-indigo-100 px-1.5 py-0.5 text-xs font-semibold text-indigo-800">{t("本题提问")}</span>}
      <TranslationToggle bySentence lang={english ? "en" : "zh-CN"} entry={{ translation: english ? cue.en : cue.zh }} />
    </span>
  </>;
});

export default function ListeningTranscript({ track, current, playing, continuous, onModeChange, onSelect, children }: TranscriptProps) {
  const { t, locale } = useI18n();
  const listId = useId();
  const [expanded, setExpanded] = useState(true);
  const active = useRef<HTMLLIElement>(null);
  const previous = useRef<number | null>(null);
  const { cues } = track;
  const dialog = Boolean(children);

  useEffect(() => {
    if (!expanded) {
      previous.current = null;
      return;
    }
    const follow = previous.current === null ? playing || dialog : previous.current !== current;
    previous.current = current;
    if (!follow || window.getSelection()?.isCollapsed === false || document.querySelector(".dictionary-lookup")) return;
    active.current?.scrollIntoView({ block: "nearest" });
  }, [current, expanded, playing, dialog]);

  const title = t(locale === "en" ? "精听" : "逐句精听");
  return <>
    <div className="listening-modes">
      {dialog ? <span className="listening-dialog-heading" aria-hidden="true">{title}</span>
        : <button type="button" className="listening-heading" aria-expanded={expanded} aria-controls={listId} onClick={() => setExpanded(!expanded)}>
            {title}
          </button>}
      <output className="tabular-nums">{current + 1} / {cues.length}</output>
      <div role="group" aria-label={t("播放方式")} className="listening-actions">
        {[false, true].map(mode => <button key={String(mode)} type="button" aria-pressed={continuous === mode} onClick={() => onModeChange(mode)}>
          {t(mode ? "连续播放" : "单句播放")}
        </button>)}
      </div>
    </div>
    <ol id={listId} hidden={!expanded} aria-label={t("听力原文")} className="listening-transcript">
      {cues.map((cue, index) => {
        const selected = index === current;
        return <li key={cue.start} ref={selected ? active : undefined} aria-current={selected ? "true" : undefined}
          data-speaker={cue.speakerLabel ?? undefined} data-playing={selected && playing ? "" : undefined}
          tabIndex={0} aria-keyshortcuts="Enter Space"
          onKeyDown={event => {
            if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return;
            event.preventDefault();
            if (!event.repeat) onSelect(index);
          }}
          onClick={event => {
            // Tapping a dictionary token or selecting text must leave playback alone.
            if (event.defaultPrevented || window.getSelection()?.isCollapsed === false) return;
            if (event.target instanceof Element && event.target.closest("button, [data-ja-word], [data-passage-insert]")) return;
            onSelect(index);
          }}>
          <CueText cue={cue} currentAsk={track.ask !== undefined && cue.ask === track.ask} />
        </li>;
      })}
    </ol>
    {dialog && <footer className="shrink-0 px-3 py-3 sm:px-5 sm:py-4">{children}</footer>}
  </>;
}
