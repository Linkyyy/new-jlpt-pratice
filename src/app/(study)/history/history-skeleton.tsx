"use client";

import { useI18n } from "@/lib/i18n";

function Block({ className }: { className: string }) {
  return <span className={`block rounded-lg bg-[var(--jl-line)] ${className}`} />;
}

export default function HistorySkeleton() {
  const { t } = useI18n();
  return <div role="status" aria-busy="true" aria-label={t("正在读取学习记录……")}>
    <div className="jl-history motion-safe:animate-pulse" aria-hidden="true">
      <div className="jl-history-switch">
        <Block className="h-[46px] flex-1" /><Block className="h-[46px] flex-1" />
      </div>
      <section className="jl-stat-grid">
        {[0, 1, 2, 3].map(index => <div key={index}>
          <Block className="mt-[3px] h-3 w-1/2 min-[681px]:mt-1" />
          <Block className="mt-4 h-6 w-1/3 min-[681px]:h-8" />
          <Block className="mt-3 h-1.5 w-full min-[681px]:mt-4" />
          <Block className="mt-3 mb-1 h-3 w-2/3" />
        </div>)}
      </section>
      <div className="jl-history-workspace">
        <section>
          <div className="flex items-center gap-2">
            <div className="grid flex-1 grid-cols-2 gap-1 rounded-xl bg-[var(--jl-bg)] p-1">
              <Block className="h-10" /><Block className="h-10" />
            </div>
            <Block className="size-11" />
          </div>
          <Block className="mt-3 h-3 w-1/3" />
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[0, 1, 2, 3].map(index => <Block className="h-[84px]" key={index} />)}
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <div className="grid min-h-[215px] grid-cols-7 items-center gap-2 rounded-xl border border-[var(--jl-line)] p-3">
              {Array.from({ length: 7 }, (_, index) => <Block className="mx-auto h-18 w-full max-w-6" key={index} />)}
            </div>
            <div className="space-y-6 rounded-xl border border-[var(--jl-line)] p-3">
              <Block className="h-4 w-1/2" />
              {[0, 1, 2, 3].map(index => <Block className="h-3 w-full" key={index} />)}
              <Block className="h-5 w-1/3" />
            </div>
          </div>
          <Block className="mt-3 h-[42px] lg:mt-[18px] lg:mb-1.5 lg:h-3 lg:w-5/6" />
        </section>
        <section className="jl-history-feed">
          <div className="jl-history-toolbar"><Block className="h-5 w-1/4" /><Block className="h-11 w-26" /></div>
          <div className="grid grid-cols-5 gap-1 rounded-xl bg-[var(--jl-bg)] p-1">
            {[0, 1, 2, 3, 4].map(index => <Block key={index} className="h-9" />)}
          </div>
          <div className="grid gap-2">
            {[0, 1, 2].map(index => <div key={index} className="flex items-center justify-between rounded-xl border border-[var(--jl-line)] p-4">
              <div className="w-2/3 space-y-3">
                <Block className="h-4 w-2/3" /><Block className="h-3 w-3/4" /><Block className="h-1.5 w-full" />
              </div>
              <Block className="h-9 w-17" />
            </div>)}
          </div>
        </section>
      </div>
    </div>
  </div>;
}

export function StudyDetailSkeleton() {
  const { t } = useI18n();
  return <main className="jl-results motion-safe:animate-pulse" aria-busy="true" aria-label={t("正在读取作答记录……")}>
    <div className="jl-results-top h-11" aria-hidden="true">
      <Block className="h-4 w-1/2 max-w-28" /><Block className="h-5 w-20" /><Block className="h-3 w-16 justify-self-end" />
    </div>
    <div className="jl-results-layout" aria-hidden="true">
      <div className="jl-score">
        <Block className="min-h-40 flex-1 min-[900px]:min-h-48" />
        <div className="jl-score-metrics">
          {[0, 1, 2, 3].map(index => <div key={index}>
            <Block className="h-3 w-9" /><Block className="mb-1 h-7 w-7" />
          </div>)}
        </div>
      </div>
      <div className="jl-results-actions"><Block className="h-12 w-full min-[900px]:h-[52px]" /></div>
      <div className="jl-result-review">
        <header><Block className="h-5 w-20" /><Block className="h-6 w-24" /></header>
        <div className="jl-result-filters"><Block className="h-9 w-20" /><Block className="h-9 w-20" /></div>
        <div className="jl-result-scroll">
          <Block className="mb-3 h-5 w-1/4" />
          <HistorySheetSkeleton count={20} grouped={false} />
        </div>
      </div>
    </div>
  </main>;
}

export function HistorySheetSkeleton({ count, grouped }: { count: number; grouped: boolean }) {
  const { t } = useI18n();
  const blockSize = 20;
  return <div role="status" aria-label={t("正在读取作答记录……")} aria-busy="true" className="question-overview overview-results motion-safe:animate-pulse">
    {grouped && <Block className="mb-3 h-5 w-1/4" />}
    {Array.from({ length: Math.ceil(count / blockSize) }, (_, index) => <div className="jl-sheet-block" key={index}>
      {(grouped || count > blockSize) && <h3 aria-hidden="true"><Block className="h-[1.5em] w-14" /></h3>}
      <div aria-hidden="true" className="overview-numbers">
        {Array.from({ length: Math.min(blockSize, count - index * blockSize) }, (_, i) => <Block key={i} className="h-[39px]" />)}
      </div>
    </div>)}
  </div>;
}
