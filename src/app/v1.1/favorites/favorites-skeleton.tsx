"use client";

import { questionCategories } from "@/data/practice-question";
import { useI18n } from "@/lib/i18n";
import { LibraryIcon } from "@/components/library-art";

export function PendingCollectionPractice() {
  const { t } = useI18n();
  return (
    <span className="jl-practice-pending" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round">
        <path d="m9 5 11 7-11 7Z" />
      </svg>
      {t("练习")}
    </span>
  );
}

export function FavoritesBrowserSkeleton({
  count = 6,
  detail = false,
  cards = false,
  pen = true,
}: {
  count?: number;
  detail?: boolean;
  cards?: boolean;
  pen?: boolean;
}) {
  return (
    <div
      className="favorites-browser jl-favorites-placeholder"
      data-mobile-detail={detail}
      data-view-mode={cards ? "cards" : "preview"}
      aria-hidden="true"
      inert
    >
      <div className="favorites-list">
        {Array.from({ length: Math.min(count, 6) }, (_, index) => (
          <div key={index} className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex h-6 items-center justify-between">
              <i className="w-3/5" /><i className="w-7" />
            </div>
            <i className="my-4 w-full" />
            <i className="w-3/4" />
            <i className="mt-6 w-2/5" />
            <i className="mt-2 mb-1 w-1/2" />
          </div>
        ))}
      </div>
      <div className="favorites-detail-pane">
        {!cards && (detail || count > 1) && (
          <nav className={detail ? "jl-reader-controls" : "mb-3 flex items-center justify-between"}>
            <i className="w-16" /><i className="w-10" /><i className="w-16" />
          </nav>
        )}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
          <div className="mb-4 flex h-11 items-center justify-between">
            <i className="w-24" /><i className="w-14" />
          </div>
          <i className="w-1/2" />
          <i className="mt-3 w-1/3" />
          <i className="mt-2 w-1/5" />
          <div className="mt-6 border-t border-slate-200 pt-5">
            <i className="mb-8 h-16 rounded-xl" />
            <i className="mb-4 w-4/5" />
            <i className="mb-6 w-2/5" />
            {[1, 2, 3, 4].map(n => <i className="mt-2 h-14 rounded-xl" key={n} />)}
          </div>
        </div>
      </div>
      {pen && <div className="passage-pen-tools"><i className="size-11 rounded-xl" /></div>}
    </div>
  );
}

// Static route fallback and local storage hydration use the same layout.
// The real tabs and toolbar stay usable while only the question bank is pending.
export default function FavoritesSkeleton() {
  const { t } = useI18n();
  return (
    <main className="favorites-page" aria-busy="true">
      <span role="status" className="sr-only">{t("正在读取本地收藏……")}</span>
      <div className="favorites-shell">
        <header className="jl-library-heading"><h1>{t("收藏与错题")}</h1></header>
        <div className="collection-tabs" aria-hidden="true" inert>
          {["收藏", "错题本", "待复习"].map(label => (
            <button key={label} type="button" disabled>
              {t(label)}<span className="h-4 w-5 rounded-md bg-slate-100" />
            </button>
          ))}
        </div>
        <div className="collection-toolbar jl-toolbar-placeholder" aria-hidden="true" inert>
          <div className="floating-settings">
            <div className="collection-filter-trigger">
              <LibraryIcon symbol="filter" />
              <span className="mr-auto h-3 max-w-24 rounded-md bg-slate-100" />
              <svg viewBox="0 0 20 20" width="16" height="16" fill="currentColor"><path d="m5 7 5 6 5-6Z" /></svg>
            </div>
          </div>
          <div className="jl-category-filter">
            {["全部", ...questionCategories].map(label => <button type="button" disabled key={label}>{t(label)}</button>)}
          </div>
          <div className="collection-toolbar-actions">
            <PendingCollectionPractice />
            <div className="collection-icon-action">⋮</div>
          </div>
        </div>
        <FavoritesBrowserSkeleton />
      </div>
    </main>
  );
}
