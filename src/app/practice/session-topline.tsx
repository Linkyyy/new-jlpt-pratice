import Link from "next/link";
import type { MouseEventHandler, Ref } from "react";
import type { PracticePaper } from "@/data/practice-papers";
import { useI18n } from "@/lib/i18n";
import { translatePeriod } from "@/lib/i18n/translate";

interface SessionToplineProps {
  paper: PracticePaper;
  level: string;
  returnHref?: string;
  onHomeClick: MouseEventHandler<HTMLAnchorElement>;
  articleToolsRef?: Ref<HTMLDivElement>;
}

export default function SessionTopline({ paper, level, returnHref = "/", onHomeClick, articleToolsRef }: SessionToplineProps) {
  const { t, locale } = useI18n();
  const back = t(returnHref === "/" ? "← 首页 / 选择练习" : "← 返回收藏题库");
  const period = translatePeriod(paper.periodLabel ?? `${paper.year} 原创版`, paper.source, t);
  return (
    <div className="session-topline mb-3 flex flex-wrap items-center justify-between gap-3 text-sm">
      <Link href={returnHref} onClick={onHomeClick} aria-label={back} className="font-semibold text-indigo-600 hover:underline">
        {articleToolsRef ? <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 12H4m7-7-7 7 7 7" />
        </svg> : back}
      </Link>
      <span className="ml-auto flex min-w-0 items-center text-slate-500" title={period}>
        <span className="truncate">{!articleToolsRef && "JLPT Practice · "}{period}</span>
        <span className="session-level shrink-0">{!articleToolsRef && locale === "en" && "\u00a0"}{level}</span>
      </span>
      {articleToolsRef && <div ref={articleToolsRef} className="article-tools" />}
    </div>
  );
}
