import { memo, useEffect, useId, useRef, useState } from "react";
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
}

// Avoid repeating Japanese segmentation on every update of the progress bar.
const CueText = memo(function CueText({ cue, currentAsk }: { cue: ListeningCue; currentAsk: boolean }) {
  const { t, locale } = useI18n();
  const english = locale === "en" ? cue.en : undefined;
  const voice = cue.speakerLabel.match(/^([男女])(\d*)$/u);
  const label = voice ? t(voice[1]) + voice[2] : t(cue.speakerLabel);
  const title = cue.speakerLabel === "Q" ? t("题目播报")
    : locale === "zh" ? cue.speaker
    : voice ? t(voice[1] === "男" ? "男声" : "女声") : label;
  return <>
    <span className="listening-speaker" title={title}>{label}</span>
    {cue.optionNumber && <span className="listening-option-number">{cue.optionNumber}</span>}
    <span className="question-text min-w-0 flex-1 break-words">
      <span lang="ja" data-ja-lookup=""><JapaneseWordText text={cue.text} /></span>
      {currentAsk && <span className="ml-2 rounded bg-indigo-100 px-1.5 py-0.5 text-xs font-semibold text-indigo-800">{t("本题提问")}</span>}
      <TranslationToggle bySentence lang={english ? "en" : "zh-CN"} entry={{ translation: english ?? cue.zh }} />
    </span>
  </>;
});

export default function ListeningTranscript({ track, current, playing, continuous, onModeChange, onSelect }: TranscriptProps) {
  const { t, locale } = useI18n();
  const listId = useId();
  const [expanded, setExpanded] = useState(true);
  const active = useRef<HTMLLIElement>(null);
  const previous = useRef<number | null>(null);
  const { cues } = track;

  useEffect(() => {
    if (!expanded) {
      previous.current = null;
      return;
    }
    const follow = previous.current === null ? playing : previous.current !== current;
    previous.current = current;
    if (!follow || window.getSelection()?.isCollapsed === false || document.querySelector(".dictionary-lookup")) return;
    // A shared recording keeps playing while the user switches back to the choices.
    // Only follow it while the transcript is in view, away from the top of the question.
    const shared = active.current?.closest(".shared-listening");
    if (shared) {
      const scroller = shared.closest(".session-content");
      const list = active.current?.parentElement?.getBoundingClientRect();
      const header = shared.querySelector(".shared-listening-head");
      if (!scroller?.scrollTop || !list || !header || list.bottom <= header.getBoundingClientRect().bottom ||
          list.top >= scroller.getBoundingClientRect().bottom) return;
    }
    active.current?.scrollIntoView({ block: "nearest" });
  }, [current, expanded, playing]);

  const title = t(locale === "en" ? "精听" : "逐句精听");
  return <>
    <div className="listening-modes">
      <button type="button" className="listening-heading" aria-expanded={expanded} aria-controls={listId} onClick={() => setExpanded(!expanded)}>
        {title}
      </button>
      <output className="tabular-nums">{current + 1} / {cues.length}</output>
      <div role="group" aria-label={t("播放方式")} className="listening-actions">
        {[false, true].map(mode => <button key={String(mode)} type="button" aria-pressed={continuous === mode} onClick={() => onModeChange(mode)}>
          {t(mode ? "连续播放" : "单句播放")}
        </button>)}
      </div>
    </div>
    {expanded && track.incomplete && <p className="px-3 pt-2 text-xs text-slate-500">{t("部分语句缺少独立时间戳，完整原文见题库解析。")}</p>}
    <ol id={listId} hidden={!expanded} aria-label={t("听力原文")} className="listening-transcript">
      {cues.map((cue, index) => {
        const selected = index === current;
        return <li key={cue.start} ref={selected ? active : undefined} aria-current={selected ? "true" : undefined}
          data-speaker={cue.speakerLabel} data-playing={selected && playing ? "" : undefined}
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
    {expanded && track.draft && <p className="px-3 pb-2 text-xs text-slate-500">{t("字幕和译文由自动识别与翻译生成，仅供参考。")}</p>}
  </>;
}
