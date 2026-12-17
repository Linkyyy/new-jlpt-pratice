"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useI18n } from "@/lib/i18n";
import { useStudyClock } from "@/lib/use-study-clock";
import { getStudyRecommendations } from "@/lib/study-insights";
import { latestStudyAttempt, studyAttemptUrl, studyModeLabel, studyScore, type StudyData } from "@/lib/study-store";
import { attemptTitle } from "./study-dashboard";

const mobileQuery = "(max-width: 1023px)";
const motionQuery = "(prefers-reduced-motion: reduce)";
function subscribeLayout(update: () => void) {
  const queries = [mobileQuery, motionQuery].map(query => window.matchMedia(query));
  queries.forEach(query => query.addEventListener("change", update));
  return () => queries.forEach(query => query.removeEventListener("change", update));
}
function layout() {
  if (!window.matchMedia(mobileQuery).matches) return "desktop";
  return window.matchMedia(motionQuery).matches ? "reduced" : "mobile";
}

type LearningCard = {
  label: string;
  title?: string;
  detail: string;
  href: string;
  action: string;
};

const reportHref = "/history#weekly-report";

export default function LearningNextCard({ data, ready }: { data: StudyData; ready: boolean }) {
  const { t } = useI18n();
  const now = useStudyClock(data);
  const display = useSyncExternalStore(subscribeLayout, layout, () => "desktop");
  const latest = latestStudyAttempt(data);
  const answered = latest ? latest.mode === "exam" ? Object.keys(latest.answers).length : studyScore(latest).answered : 0;
  const advice = useMemo(() => getStudyRecommendations(data, now), [data, now]);
  if (!ready || !now || !data.attempts.length) return null;
  const due = advice.dueQuestionIds.length;
  const weak = advice.weakCategories[0];
  const resume = latest && {
    label: t("上次未完成"),
    title: attemptTitle(latest, t),
    detail: t(studyModeLabel(latest)) + " · " + t(latest.mode === "exam" ? "已选择 {0}/{1} 题" : "已提交 {0}/{1} 题", { 0: answered, 1: latest.questions.length }),
    href: studyAttemptUrl(latest),
    action: t("继续上次"),
  };
  const review = {
    label: t(due ? "到期复习" : "学习建议"),
    detail: due ? t("有 {0} 道错题到期，建议先复习，再开始新题。", { 0: due })
      : weak ? t("{0}正确率为 {1}%，建议回顾错题并补充同类练习。", { 0: t(weak.category), 1: weak.accuracy })
      : t("保持规律练习；答错后次日复习，连续答对后逐步延长间隔。"),
    href: due ? "/favorites/practice?view=due&fresh=1" : "/favorites?view=mistakes",
    action: t(due ? "开始复习" : "查看错题"),
  };

  if (display !== "desktop") {
    const suggestion = due ? { ...review, title: t("有 {0} 道错题到期", { 0: due }), detail: t("建议先复习，再开始新题。") } : review;
    return <MobileLearningCards key={latest?.id} cards={resume ? [resume, suggestion] : [suggestion]} reducedMotion={display === "reduced"} />;
  }

  return <section aria-label={t("继续学习与复习")} className="rounded-2xl border border-indigo-200 bg-indigo-50 p-4 sm:px-6">
    {resume && <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div className="min-w-0 flex-1 basis-40">
        <p className="text-xs font-semibold text-indigo-600">{resume.label}</p>
        <p className="mt-1 text-sm font-semibold leading-6 text-slate-800">{resume.title}</p>
        <p className="mt-1 text-xs leading-5 text-slate-500">{resume.detail}</p>
      </div>
      <Link href={resume.href} className="inline-flex min-h-11 shrink-0 items-center rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700">{resume.action}</Link>
    </div>}
    <div className={`${resume ? "mt-3 border-t border-indigo-200 pt-3" : ""} flex flex-wrap items-center justify-between gap-x-4 gap-y-2`}>
      <div className="min-w-0 flex-1 basis-40 text-xs leading-6 text-slate-600">
        <p className="font-semibold text-indigo-800">{review.label}</p>
        <p>{review.detail}</p>
      </div>
      <div className="flex shrink-0 items-center gap-4">
        <Link href={review.href} className="inline-flex min-h-11 items-center text-xs font-semibold text-indigo-700 hover:underline">{t(due ? "开始复习 →" : "查看错题 →")}</Link>
        <Link href={reportHref} className="inline-flex min-h-11 items-center text-xs font-semibold text-indigo-700 hover:underline">{t("学习周报")}</Link>
      </div>
    </div>
  </section>;
}

function MobileLearningCards({ cards, reducedMotion }: { cards: LearningCard[]; reducedMotion: boolean }) {
  const { t } = useI18n();
  const track = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const multiple = cards.length > 1;
  const rotating = multiple && !reducedMotion && !paused;

  useEffect(() => {
    const element = track.current;
    if (!element || !rotating) return;
    let timer: number | undefined;
    let visible = false;
    const schedule = () => {
      window.clearTimeout(timer);
      if (!visible || document.hidden) return;
      timer = window.setTimeout(() => {
        const next = (active + 1) % cards.length;
        element.scrollTo({ left: next * element.clientWidth, behavior: "smooth" });
      }, 8000);
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio >= 0.75;
      schedule();
    }, { threshold: 0.75 });
    observer.observe(element);
    document.addEventListener("visibilitychange", schedule);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [active, cards.length, rotating]);

  function show(index: number) {
    setPaused(true);
    const element = track.current;
    if (element) element.scrollTo({ left: index * element.clientWidth, behavior: reducedMotion ? "instant" : "smooth" });
  }

  return <section aria-label={t("继续学习与复习")} aria-roledescription={multiple ? t("轮播") : undefined}
    className="overflow-hidden rounded-2xl border border-indigo-200 bg-indigo-50">
    <div ref={track} aria-live={rotating ? "off" : "polite"}
      className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      onPointerDown={() => setPaused(true)} onFocus={() => setPaused(true)}
      onWheel={event => { if (event.deltaX) setPaused(true); }}
      onScroll={event => {
        const { scrollLeft, clientWidth } = event.currentTarget;
        if (clientWidth) setActive(Math.max(0, Math.min(cards.length - 1, Math.round(scrollLeft / clientWidth))));
      }}>
      {cards.map((card, index) => <div key={card.href} inert={index !== active} aria-hidden={index !== active} role="group" aria-label={card.label}
        className="flex w-full shrink-0 snap-start items-center justify-between gap-3 px-4 pt-3 pb-2.5">
        <div className="min-w-0 flex-1 wrap-anywhere">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-indigo-800">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d={index === 0 && multiple ? "M3 11a9 9 0 1 1 2.6 7.4M3 5v6h6M12 7v5l3 2" : "M3 10a9 9 0 0 1 15.4-4.4L21 9m0-6v6h-6M21 14a9 9 0 0 1-15.4 4.4L3 15m0 6v-6h6"} />
            </svg>
            {card.label}
          </p>
          {card.title && <p className="mt-1.5 text-[15px] font-bold leading-6 text-slate-900">{card.title}</p>}
          <p className="mt-1 text-xs leading-5 text-slate-600 tabular-nums">{card.detail}</p>
        </div>
        <Link href={card.href} className="inline-flex min-h-11 max-w-[42%] items-center justify-center rounded-xl bg-indigo-600 px-3 py-2 text-center text-sm leading-5 font-semibold text-balance max-[360px]:px-2.5 max-[360px]:text-[13px] text-white active:bg-indigo-700">
          {card.action}
        </Link>
      </div>)}
    </div>
    <div className="mx-4 flex items-center justify-between border-t border-indigo-200">
      <Link href={reportHref} onFocus={() => setPaused(true)} className="inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-indigo-800">
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 3v17h18M8 15v-4m5 4V5m5 10V8" />
        </svg>
        {t("学习周报")}
        <svg aria-hidden="true" className="max-[360px]:hidden" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 3 5 5-5 5" /></svg>
      </Link>
      {multiple && <div className="-mr-2 flex items-center">
        {cards.map((card, index) => <button key={card.href} type="button" aria-label={t("显示「{0}」卡片", { 0: card.label })}
          aria-current={active === index ? "true" : undefined} onClick={() => show(index)} onFocus={() => setPaused(true)}
          className="grid h-11 w-8 place-items-center rounded-lg focus-visible:outline-2 focus-visible:outline-indigo-500">
          <span className={`h-1.5 rounded-full motion-safe:transition-all ${active === index ? "w-5 bg-indigo-600" : "w-1.5 bg-slate-500"}`} />
        </button>)}
        {!reducedMotion && <button type="button" aria-label={t(paused ? "继续轮播" : "暂停轮播")} onClick={() => setPaused(value => !value)}
          className="grid size-11 place-items-center rounded-lg text-slate-600 focus-visible:outline-2 focus-visible:outline-indigo-500">
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
            <path d={paused ? "M4 2 14 8 4 14Z" : "M3 2h3v12H3zm7 0h3v12h-3z"} />
          </svg>
        </button>}
      </div>}
    </div>
  </section>;
}
