import Link, { useV11 } from "@/components/v11-link";
import type { MouseEventHandler, Ref } from "react";
import type { PracticeQuestion } from "@/data/practice-question";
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
  const modern = useV11();
  const back = t(returnHref === "/" ? "← 首页 / 选择练习" : "← 返回收藏题库");
  const period = translatePeriod(paper.periodLabel ?? `${paper.year} 原创版`, paper.source, t);
  if (modern) {
    return (
      <div className="session-topline jl-session-bar">
        <Link href={returnHref} aria-label={t(returnHref === "/" ? "返回首页" : "返回收藏题库")} onClick={onHomeClick}>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 12H4m7-7-7 7 7 7" />
          </svg>
          {!articleToolsRef && <span>{t(returnHref === "/" ? "返回首页" : "返回收藏题库")}</span>}
        </Link>
        <span title={period}>
          <strong className="session-level">{level}</strong>
          <span className="truncate">{period}</span>
          {!articleToolsRef && <span className="jl-session-type">{t(paper.typeLabel)}</span>}
        </span>
        {articleToolsRef && <div ref={articleToolsRef} className="article-tools" />}
      </div>
    );
  }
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

export function QuestionHeading({ question, index, showSource }: { question: PracticeQuestion; index: number; showSource: boolean }) {
  const { t } = useI18n();
  const modern = useV11();
  const title = t("第 {0} 题 · {1}", { 0: index + 1, 1: t(question.category) });
  const source = showSource && question.sourceQuestionNumber != null && (!modern || question.sourceQuestionNumber !== index + 1)
    ? t(" · 原题号 {0}", { 0: question.sourceQuestionNumber }) : null;
  if (!modern) return <>{title}{source}</>;
  return (
    <span className="jl-question-meta">
      <span className="sr-only">{title}</span>
      <span aria-hidden="true" className="jl-question-index">{String(index + 1).padStart(2, "0")}</span>
      <span aria-hidden="true">{t(question.category)}</span>
      {source && <small>{source}</small>}
    </span>
  );
}
