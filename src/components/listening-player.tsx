"use client";

import { useI18n } from "@/lib/i18n";

import { createContext, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import type { PracticeQuestion } from "@/data/practice-question";
import { cueIndexAt, listeningSource, loadListeningTrack, sentenceSeek, type ListeningSource, type ListeningTrack } from "@/data/listening-subtitles";
import { getAudioUrl } from "@/lib/audio-url.mjs";
import { setUserPreferences, useUserPreferences } from "@/lib/user-preferences";
import ListeningTranscript from "./listening-transcript";

function formatTime(value: number) {
  if (!Number.isFinite(value) || value < 0) return "0:00";
  return `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, "0")}`;
}

interface ListeningReview {
  inline: boolean;
  dialogOpen: boolean;
  setDialogOpen: (open: boolean) => void;
  track?: ListeningTrack;
  transcript: ReactNode;
}

const ReviewContext = createContext<ListeningReview | null>(null);
const ControlsContext = createContext<ReactNode>(undefined);
// Keep the question and explanation independent of playback clock updates.
const InlineStatusContext = createContext<"off" | "pending" | "ready">("off");

export function useInlineListening() {
  return useContext(InlineStatusContext);
}

export function useListeningReview() {
  return useContext(ReviewContext);
}

// Own the audio above both the question and the answer. Changing the review
// layout or switching between questions on the same recording keeps its clock.
export function ListeningWorkspace({ question, reviewing, children }: {
  question: PracticeQuestion;
  reviewing: boolean;
  children: ReactNode;
}) {
  const source = listeningSource(question);
  if (!source) return children;
  return <AudioControls key={source.reference} url={getAudioUrl(source.reference)} source={reviewing ? source : undefined}>
    {children}
  </AudioControls>;
}

export default function ListeningPlayer({ reference, questionId }: { reference: string; questionId: string }) {
  const controls = useContext(ControlsContext);
  if (controls !== undefined) return controls;
  return <AudioControls key={`${questionId}:${reference}`} url={getAudioUrl(reference)} />;
}

function AudioControls({ url, source, children }: { url: string | null; source?: ListeningSource; children?: ReactNode }) {
  const { t } = useI18n();
  const audioRef = useRef<HTMLAudioElement>(null);
  const pendingSeek = useRef<number | null>(null);
  const mounted = useRef(false);
  const id = useId();
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [position, setPosition] = useState(0);
  const [mediaDuration, setDuration] = useState(0);
  const [current, setCurrent] = useState(0);
  const [continuous, setContinuous] = useState(false);
  const preferences = useUserPreferences();
  const { playbackRate: rate, listeningLayout = "inline" } = preferences.data.practice;
  const inline = Boolean(source && listeningLayout === "inline");
  const [dialogRequested, setDialogOpen] = useState(false);
  const dialogOpen = Boolean(source && !inline && dialogRequested);
  const [loaded, setLoaded] = useState<ListeningTrack | "failed" | null>(null);
  const [retry, setRetry] = useState(0);
  const active = inline || dialogOpen;
  const { reference, file, ask } = source ?? {};
  // Two questions can share one recording without restarting the active cue.
  const track = useMemo(() => active && loaded && loaded !== "failed" ? { ...loaded, ask } : undefined, [active, loaded, ask]);
  const cue = track?.cues[current];
  const duration = mediaDuration || track?.duration || 0;

  useEffect(() => {
    if (!active || !reference || !file) return;
    let cancelled = false;
    loadListeningTrack({ reference, file }).then(data => {
      if (cancelled) return;
      const audio = audioRef.current;
      setCurrent(cueIndexAt(data.cues, pendingSeek.current ?? audio?.currentTime ?? 0));
      // Revealing an answer must not cut off a recording already in progress.
      if (audio && !audio.paused) setContinuous(true);
      setLoaded(data);
    }).catch(() => { if (!cancelled) setLoaded("failed"); });
    return () => { cancelled = true; };
  }, [active, reference, file, retry]);

  function showDialog(open: boolean) {
    audioRef.current?.pause();
    setDialogOpen(open);
  }

  useEffect(() => {
    if (audioRef.current) { audioRef.current.defaultPlaybackRate = rate; audioRef.current.playbackRate = rate; }
  }, [rate]);

  useEffect(() => {
    mounted.current = true;
    const audio = audioRef.current;
    if (audio && url) audio.src = url;
    return () => {
      mounted.current = false;
      if (audio) {
        audio.pause();
        audio.removeAttribute("src");
        audio.load();
      }
    };
  }, [url]);

  // Some cues are shorter than one timeupdate interval. Schedule the next
  // boundary against the media clock and recheck after buffering or seeking.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !track || !cue || !playing) return;
    let timer: number;
    const sync = () => {
      window.clearTimeout(timer);
      if (audio.paused || audio.seeking || audio.readyState < 2) return;
      const time = audio.currentTime;
      let boundary = cue.end;
      if (continuous) {
        const index = cueIndexAt(track.cues, time);
        setCurrent(index);
        const next = track.cues[index + 1];
        if (!next) return;
        boundary = next.start;
      } else if (time >= boundary) {
        audio.pause();
        audio.currentTime = boundary;
        setPosition(boundary);
        return;
      }
      timer = window.setTimeout(sync, Math.max(10, (boundary - time) * 1000 / audio.playbackRate));
    };
    const events = ["playing", "timeupdate", "seeked", "ratechange"];
    events.forEach(event => audio.addEventListener(event, sync));
    timer = window.setTimeout(sync, 0);
    return () => {
      window.clearTimeout(timer);
      events.forEach(event => audio.removeEventListener(event, sync));
    };
  }, [continuous, cue, playing, track]);

  function seek(seconds: number, single = !continuous) {
    const audio = audioRef.current;
    if (!audio) return;
    if (track) {
      const target = single ? sentenceSeek(track.cues, seconds) : { index: cueIndexAt(track.cues, seconds), time: seconds };
      setCurrent(target.index);
      seconds = target.time;
    }
    if (audio.readyState === 0) pendingSeek.current = seconds;
    else audio.currentTime = seconds;
    setPosition(seconds);
  }

  function changeMode(nextContinuous: boolean) {
    const audio = audioRef.current;
    if (!nextContinuous && continuous && audio && cue && audio.currentTime >= cue.end) {
      seek(audio.currentTime, true);
    }
    setContinuous(nextContinuous);
  }

  async function play(retry = false, start?: number) {
    const audio = audioRef.current;
    if (!audio || !url) return;
    setError(null);
    setLoading(audio.paused || audio.readyState < 3);
    if (retry) audio.load();
    const time = pendingSeek.current ?? audio.currentTime;
    if (start !== undefined) seek(start);
    else if (cue && (retry || !continuous && (time < cue.start || time >= cue.end))) seek(cue.start);
    audio.playbackRate = rate;
    try { await audio.play(); }
    catch (failure) {
      if (!mounted.current || failure instanceof DOMException && failure.name === "AbortError") return;
      setLoading(false);
      setPlaying(false);
      setError(failure instanceof DOMException && failure.name === "NotAllowedError"
        ? "浏览器暂未允许播放，请点击重试。"
        : "音频未找到或加载失败，请重试。");
    }
  }

  function failed() {
    if (!mounted.current) return;
    setPlaying(false);
    setLoading(false);
    setError("音频未找到或加载失败，请重试。");
  }

  const ready = Number.isFinite(duration) && duration > 0;
  const audio = url && (
    <audio ref={audioRef} data-listening-player preload="none" aria-label={t("本题听力音频")}
      onPlay={() => setPlaying(true)} onPause={() => { setPlaying(false); setLoading(false); }}
      onPlaying={() => setLoading(false)} onWaiting={() => setLoading(true)}
      onEnded={() => { setPlaying(false); setLoading(false); }} onError={failed}
      onLoadedMetadata={(event) => {
        setDuration(event.currentTarget.duration);
        if (pendingSeek.current !== null) {
          event.currentTarget.currentTime = pendingSeek.current;
          pendingSeek.current = null;
        }
      }}
      onDurationChange={(event) => setDuration(event.currentTarget.duration)}
      onTimeUpdate={(event) => setPosition(event.currentTarget.currentTime)} />
  );
  const controls = <section aria-label={t("听力播放器")} data-pen-control
    className={inline ? "listening-bar listening-bar-pinned" : dialogOpen ? "listening-bar" : "listening-bar mt-5"}>
    {url ? <>
      <div className="flex h-12 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2 sm:gap-3 sm:px-3">
        <button type="button" aria-label={t(playing ? "暂停听力" : "播放听力")} aria-pressed={playing}
          onClick={() => { if (playing) audioRef.current?.pause(); else void play(Boolean(error)); }}
          title={t(playing ? "暂停" : "播放")}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-indigo-600 hover:bg-indigo-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600">
          {loading ? <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 animate-spin fill-none stroke-current" strokeWidth="2"><path d="M20 12a8 8 0 1 1-8-8" /></svg>
            : <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 fill-current"><path d={playing ? "M6 5h4v14H6zM14 5h4v14h-4z" : "M8 5v14l11-7z"} /></svg>}
        </button>
        <label htmlFor={`${id}-seek`} className="sr-only">{t("听力进度")}</label>
        <input id={`${id}-seek`} type="range" min="0" max={ready ? duration : 1} step={track ? "0.01" : "0.1"} value={ready ? Math.min(position, duration) : 0} disabled={!ready || Boolean(error)}
          aria-valuetext={`${formatTime(position)} / ${formatTime(duration)}`}
          onChange={(event) => seek(Number(event.target.value))}
          className="h-9 min-w-0 flex-1 accent-indigo-600 disabled:opacity-40" />
        <span className="shrink-0 whitespace-nowrap text-[11px] tabular-nums text-slate-500 sm:text-xs">{formatTime(position)} / {formatTime(duration)}</span>
        <select value={rate} aria-label={t("听力播放速度")} onChange={(event) => { setUserPreferences("practice", { playbackRate: Number(event.target.value) }); }} className="h-9 w-14 shrink-0 rounded-lg bg-transparent pl-1 text-xs text-slate-700 focus-visible:outline-2 focus-visible:outline-indigo-600 sm:w-16 sm:text-sm">
          {[.75, 1, 1.25, 1.5].map((value) => <option key={value} value={value}>{value}x</option>)}
        </select>
      </div>
      <span role="status" className="sr-only">{t(loading ? "音频加载中" : playing ? "正在播放" : "已暂停")}</span>
      {error && <div role="alert" className="mt-2 flex items-center gap-2 text-xs leading-6 text-rose-700">
        <p>{t(error)}</p><button type="button" aria-label={t("重试音频")} title={t("重试音频")} onClick={() => void play(true)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-rose-600"><svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current" strokeWidth="2"><path d="M20 7v5h-5M20 12a8 8 0 1 0-2.3 5.7" /></svg></button>
      </div>}
    </> : <p role="alert" className="mt-2 text-sm text-rose-700">{t("本题音频地址尚未配置，请联系管理员。")}</p>}
    {preferences.error && <p role="alert" className="mt-2 text-xs text-amber-800">{t(preferences.error)}</p>}
  </section>;

  if (!children) return <>{audio}{controls}</>;

  const transcript = track
    ? <ListeningTranscript track={track} current={current} playing={playing} continuous={continuous}
        onModeChange={changeMode} onSelect={index => void play(Boolean(error), track.cues[index].start)}>
        {dialogOpen && controls}
      </ListeningTranscript>
    : <div className="m-auto p-5 text-center text-sm text-slate-600">
        {loaded === "failed" ? <>
          <p role="alert">{t("暂时无法加载听力字幕。")}</p>
          <button type="button" className="mt-2 min-h-11 px-4 font-semibold text-indigo-600"
            onClick={() => { setLoaded(null); setRetry(value => value + 1); }}>{t("重试")}</button>
        </> : <p role="status">{t("正在加载听力字幕…")}</p>}
      </div>;

  return <ControlsContext.Provider value={dialogOpen ? null : controls}>
    {audio}
    <ReviewContext.Provider value={source ? { inline, dialogOpen, setDialogOpen: showDialog, track, transcript } : null}>
      <InlineStatusContext.Provider value={!inline ? "off" : track ? "ready" : "pending"}>
        {children}
      </InlineStatusContext.Provider>
    </ReviewContext.Provider>
  </ControlsContext.Provider>;
}
