"use client";

import Link from "./v11-link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useI18n } from "@/lib/i18n";
import { useStudyClock } from "@/lib/use-study-clock";
import { getStudyRecommendations } from "@/lib/study-insights";
import { latestStudyAttempt, studyAttemptUrl, studyModeLabel, studyScore, type StudyData } from "@/lib/study-store";
import ExternalLinkIcon from "./external-link-icon";
import { useJlptCards } from "./jlpt-cards";
import { attemptTitle } from "./study-dashboard";

const motionQuery = "(prefers-reduced-motion: reduce)";
function subscribeMotion(update: () => void) {
  const media = window.matchMedia(motionQuery);
  media.addEventListener("change", update);
  return () => media.removeEventListener("change", update);
}
const icons = {
  resume: "M3 11a9 9 0 1 1 2.6 7.4M3 5v6h6M12 7v5l3 2",
  review: "M3 10a9 9 0 0 1 15.4-4.4L21 9m0-6v6h-6M21 14a9 9 0 0 1-15.4 4.4L3 15m0 6v-6h6",
  results: "M5 3h10l4 4v14H5zM14 3v5h5M9 12h6M9 16h4",
  exam: "M3 5h18v16H3zM3 10h18M8 3v4m8-4v4M8 15h3m3 0h2",
  tip: "M4 7l2 2 4-5m3 3h7M4 16l2 2 4-5m3 3h7",
  registration: "M12 5H4v15h15v-8M10 11l8-8 3 3-8 8-4 1z",
};

type LearningCard = {
  kind: keyof typeof icons;
  label: string;
  title?: string;
  detail: string;
  href: string;
  action: string;
};

const actionClass = "inline-flex min-h-11 max-w-[42%] shrink-0 items-center justify-center gap-1 rounded-xl bg-indigo-600 px-3 py-2 text-center text-sm leading-5 font-semibold text-balance max-[360px]:px-2.5 max-[360px]:text-[13px] text-white hover:bg-indigo-700 active:bg-indigo-700 lg:min-w-28 lg:px-5";
const reportHref = "/history#weekly-report";

export default function LearningNextCard({ data, ready }: { data: StudyData; ready: boolean }) {
  const { t } = useI18n();
  const now = useStudyClock(data);
  const news = useJlptCards(now);
  const latest = latestStudyAttempt(data);
  const answered = latest ? latest.mode === "exam" ? Object.keys(latest.answers).length : studyScore(latest).answered : 0;
  const advice = useMemo(() => getStudyRecommendations(data, now), [data, now]);
  if (!ready || !now) return null;
  const due = advice.dueQuestionIds.length;
  const weak = advice.weakCategories[0];
  const cards: LearningCard[] = [];
  if (latest) cards.push({
    kind: "resume",
    label: t("上次未完成"),
    title: attemptTitle(latest, t),
    detail: t(studyModeLabel(latest)) + " · " + t(latest.mode === "exam" ? "已选择 {0}/{1} 题" : "已提交 {0}/{1} 题", { 0: answered, 1: latest.questions.length }),
    href: studyAttemptUrl(latest),
    action: t("继续上次"),
  });
  if (data.attempts.length) cards.push({
    kind: "review",
    label: t(due ? "到期复习" : "学习建议"),
    title: due ? t("有 {0} 道错题到期", { 0: due }) : undefined,
    detail: due ? t("建议先复习，再开始新题。")
      : weak ? t("{0}正确率为 {1}%，建议回顾错题并补充同类练习。", { 0: t(weak.category), 1: weak.accuracy })
      : t("保持规律练习；答错后次日复习，连续答对后逐步延长间隔。"),
    href: due ? "/favorites/practice?view=due&fresh=1" : "/favorites?view=mistakes",
    action: t(due ? "开始复习" : "查看错题"),
  });
  return <LearningCards key={latest?.id} cards={[...cards, ...news]} />;
}

function LearningCards({ cards }: { cards: LearningCard[] }) {
  const { t } = useI18n();
  const reducedMotion = useSyncExternalStore(subscribeMotion, () => window.matchMedia(motionQuery).matches, () => false);
  const track = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState(0);
  const active = Math.min(position, cards.length - 1);
  const [paused, setPaused] = useState(false);
  const multiple = cards.length > 1;
  const rotating = multiple && !reducedMotion && !paused;

  useEffect(() => {
    const element = track.current;
    if (!element || !rotating) return;
    let timer: number | undefined;
    let visible = false;
    const schedule = () => {
      window.clearInterval(timer);
      if (!visible || document.hidden) return;
      timer = window.setInterval(() => {
        const width = element.clientWidth;
        if (!width) return;
        const next = (Math.round(element.scrollLeft / width) + 1) % cards.length;
        element.scrollTo({ left: next * width, behavior: next ? "smooth" : "instant" });
      }, 5000);
    };
    const hover = (event: PointerEvent) => {
      if (event.pointerType === "mouse") window.clearInterval(timer);
    };
    element.addEventListener("pointerenter", hover);
    element.addEventListener("pointerleave", schedule);
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio >= 0.75;
      schedule();
    }, { threshold: 0.75 });
    observer.observe(element);
    document.addEventListener("visibilitychange", schedule);
    return () => {
      window.clearInterval(timer);
      observer.disconnect();
      element.removeEventListener("pointerenter", hover);
      element.removeEventListener("pointerleave", schedule);
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [cards.length, rotating]);

  function show(index: number) {
    setPaused(true);
    const element = track.current;
    if (element) element.scrollTo({ left: index * element.clientWidth, behavior: reducedMotion ? "instant" : "smooth" });
  }

  return <section aria-label={t("学习与考试资讯")} aria-roledescription={multiple ? t("轮播") : undefined}
    className="overflow-hidden rounded-2xl border border-indigo-200 bg-indigo-50">
    <div ref={track} aria-live={rotating ? "off" : "polite"}
      className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      onPointerDown={() => setPaused(true)} onFocus={() => setPaused(true)}
      onWheel={event => { if (event.deltaX) setPaused(true); }}
      onScroll={event => {
        const { scrollLeft, clientWidth } = event.currentTarget;
        if (clientWidth) setPosition(Math.max(0, Math.min(cards.length - 1, Math.round(scrollLeft / clientWidth))));
      }}>
      {/* Keep the snap position when a registration card arrives before the exam card. */}
      {cards.map((card, index) => <div key={`${index}-${card.href}`} inert={index !== active} aria-hidden={index !== active} role="group" aria-label={card.label}
        className="flex w-full shrink-0 snap-start items-center justify-between gap-3 px-4 pt-3 pb-2.5 lg:gap-6 lg:px-6 lg:py-4">
        <div className="min-w-0 flex-1 wrap-anywhere">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-indigo-800 lg:text-sm">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d={icons[card.kind]} />
            </svg>
            {card.label}
          </p>
          {card.title && <p className="mt-1.5 text-[15px] font-bold leading-6 text-slate-900 lg:text-lg">{card.title}</p>}
          <p className="mt-1 text-xs leading-5 text-slate-600 tabular-nums lg:text-sm">{card.detail}</p>
        </div>
        {card.href.startsWith("https://") ?
          <a href={card.href} target="_blank" rel="noopener noreferrer" className={actionClass}>{card.action} <ExternalLinkIcon /></a> :
          <Link href={card.href} className={actionClass}>{card.action}</Link>}
      </div>)}
    </div>
    <div className="mx-4 flex items-center justify-between border-t border-indigo-200 lg:mx-6">
      <Link href={reportHref} aria-label={t("学习周报")} onFocus={() => setPaused(true)} className="inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-indigo-800">
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 3v17h18M8 15v-4m5 4V5m5 10V8" />
        </svg>
        <span className="hidden min-[420px]:inline">{t("学习周报")}</span>
        <span className="min-[420px]:hidden">{t("周报")}</span>
        <svg aria-hidden="true" className="max-[360px]:hidden" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 3 5 5-5 5" /></svg>
      </Link>
      {multiple && <div className="-mr-2 flex items-center">
        {cards.map((card, index) => <button key={card.href} type="button" aria-label={t("显示「{0}」卡片", { 0: card.label })}
          aria-current={active === index ? "true" : undefined} onClick={() => show(index)} onFocus={() => setPaused(true)}
          title={card.label} className="grid h-11 w-7 max-[360px]:w-6 sm:w-8 place-items-center rounded-lg focus-visible:outline-2 focus-visible:outline-indigo-500">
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
