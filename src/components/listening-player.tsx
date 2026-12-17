"use client";

import { useI18n } from "@/lib/i18n";

import { useEffect, useId, useRef, useState } from "react";
import { cueIndexAt, sentenceSeek, type ListeningTrack } from "@/data/listening-subtitles";
import { getAudioUrl } from "@/lib/audio-url.mjs";
import { setUserPreferences, useUserPreferences } from "@/lib/user-preferences";
import ListeningTranscript from "./listening-transcript";

function formatTime(value: number) {
  if (!Number.isFinite(value) || value < 0) return "0:00";
  return `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, "0")}`;
}

export default function ListeningPlayer({ reference, questionId, track }: {
  reference: string;
  questionId: string;
  track?: ListeningTrack;
}) {
  const url = getAudioUrl(reference);
  // A shared listening drawer passes its group ID to keep playback between subquestions.
  // Navigating to a different question/group remounts and pauses the previous audio.
  return <AudioControls key={`${questionId}:${url}`} url={url} track={track} />;
}

function AudioControls({ url, track }: { url: string | null; track?: ListeningTrack }) {
  const { t } = useI18n();
  const audioRef = useRef<HTMLAudioElement>(null);
  const pendingSeek = useRef<number | null>(null);
  const mounted = useRef(false);
  const id = useId();
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(track?.duration ?? 0);
  const [current, setCurrent] = useState(0);
  const [continuous, setContinuous] = useState(false);
  const cue = track?.cues[current];
  const preferences = useUserPreferences();
  const rate = preferences.data.practice.playbackRate;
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
    if (start !== undefined) seek(start);
    else if (cue && (retry || !continuous && (audio.currentTime < cue.start || audio.currentTime >= cue.end))) seek(cue.start);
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
  const controls = <>
      {url ? <>
        <audio ref={audioRef} data-listening-player preload={track ? "metadata" : "none"} aria-label={t("本题听力音频")}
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
  </>;
  return <section aria-label={t("听力播放器")} data-pen-control className={track ? "flex min-h-0 flex-1 flex-col" : "mt-5"}>
    {track ? <ListeningTranscript track={track} current={current} playing={playing} continuous={continuous}
      onModeChange={changeMode} onSelect={index => void play(Boolean(error), track.cues[index].start)}>
      {controls}
    </ListeningTranscript> : controls}
  </section>;
}
