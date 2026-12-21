"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import LoadingSkeleton from "@/components/loading-skeleton";
import { useV11 } from "@/components/v11-link";
import { useI18n } from "@/lib/i18n";
import { useUserPreferences } from "@/lib/user-preferences";

function Block({ className = "" }: { className?: string }) {
  return <span className={`block rounded-lg bg-[var(--jl-line)] motion-safe:animate-pulse ${className}`} />;
}

function SheetPlaceholder() {
  return <aside className="answer-card-panel">
    <Block className="mx-auto h-8 w-16 lg:hidden" />
    <div className="panel-dialog hidden h-[calc(100dvh-48px)] overflow-hidden! lg:block">
      <div className="panel-heading flex items-center justify-between">
        <Block className="h-5 w-20" /><Block className="h-9 w-22" />
      </div>
      <div className="jl-sheet-summary">
        <Block className="h-[62px]" /><Block className="h-9" />
      </div>
      <div className="question-overview">
        {[0, 1, 2].map(i => <div key={i} className="mb-5">
          <Block className="mb-3 h-4 w-14" />
          <div className="overview-numbers">
            {Array.from({ length: 20 }, (_, n) => <Block key={n} className="h-[39px]" />)}
          </div>
        </div>)}
      </div>
    </div>
  </aside>;
}

function QuestionPlaceholder({ listening }: { listening: boolean }) {
  return <div className="question-card">
    <header className="flex h-11 items-center justify-between">
      <Block className="h-5 w-20" /><Block className="h-9 w-24" />
    </header>
    <Block className="mt-2.5 h-16 lg:mt-5 lg:h-[68px]" />
    {listening && <Block className="mt-4 h-19" />}
    <Block className="mt-6 h-5 w-3/4 lg:mt-8" />
    <div className="mt-5 grid gap-2 lg:gap-3">
      {[1, 2, 3, 4].map(n => <div key={n} className="answer-option flex items-center gap-3 rounded-2xl border border-slate-200">
        <Block className="size-7 rounded-full" />
        <Block className={`h-3 ${n % 2 ? "w-2/5" : "w-1/3"}`} />
      </div>)}
    </div>
    <div className="answer-actions mt-5 hidden! gap-2 lg:flex!">
      <Block className="h-12 w-26" /><Block className="h-12 flex-1" /><Block className="h-12 w-26" />
    </div>
  </div>;
}

function ExamPlaceholder() {
  return <section className="session-content exam-ready rounded-2xl lg:col-span-2">
    <Block className="h-8 w-2/5" /><Block className="mt-5 h-4 w-3/5" /><Block className="mt-4 h-14" />
    <div className="mt-8 grid gap-6">
      {[1, 2, 3, 4, 5].map(n => <Block key={n} className={`h-4 ${n % 2 ? "w-full" : "w-3/4"}`} />)}
    </div>
    <Block className="mt-12 h-12 lg:w-44" />
  </section>;
}

// Reuse the real session grid, including the pen rail and safe-area dock.
function SessionFrame({ exam = false, type }: { exam?: boolean; type?: string | null }) {
  const { passagePenEnabled = true } = useUserPreferences().data.practice;
  const reading = type === "reading";
  return <div className="session-layout" aria-hidden="true" inert>
    <header className="session-header">
      <div className="session-topline jl-session-bar min-h-11">
        <Block className="h-6 w-7 lg:w-32" /><Block className="h-6 w-28 lg:w-44" />
      </div>
      <div className="hidden h-[19px] items-center lg:flex"><Block className="h-3 w-1/3" /></div>
    </header>
    {exam ? <ExamPlaceholder /> : <>
      <div className="session-progress"><Block className="h-[3px]" /></div>
      <SheetPlaceholder />
      <section className="session-content">
        {reading ? <div className="reading-workspace reading-workspace-written">
          <div className="reading-article">
            <Block className="mb-7 h-20" />
            {Array.from({ length: 14 }, (_, i) => <Block key={i} className={`mb-4 h-3 ${i % 4 === 3 ? "w-3/5" : "w-full"}`} />)}
          </div>
        </div> : <>
          <QuestionPlaceholder listening={type === "listening"} />
          <Block className="mt-6 hidden h-4 w-2/5 lg:block" />
        </>}
      </section>
      {passagePenEnabled && <div className="passage-pen-tools"><Block className="size-11" /></div>}
      <div className="answer-actions lg:hidden!">
        {!reading && <Block className="size-12" />}
        <Block className="h-12 flex-1" />
        {!reading && <Block className="size-12" />}
      </div>
    </>}
  </div>;
}

function SelectedFrame() {
  const params = useSearchParams();
  return <SessionFrame exam={params.get("mode") === "exam" && !params.has("attempt")} type={params.get("type")} />;
}

export default function SessionLoading({ label = "正在准备练习卷……" }: { label?: string }) {
  const { t } = useI18n();
  const modern = useV11();
  if (!modern) return <LoadingSkeleton label={label} variant="question" fullPage />;
  return <main className="session-page min-h-screen px-4 py-4 sm:px-8 sm:py-6" aria-busy="true">
    <span role="status" className="sr-only">{t(label)}</span>
    <Suspense fallback={<SessionFrame />}><SelectedFrame /></Suspense>
  </main>;
}
