"use client";

import { useI18n } from "@/lib/i18n";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { PracticeQuestion } from "@/data/practice-question";
import QuestionBody from "@/components/question-body";
import ListeningPlayer, { ListeningWorkspace, useInlineListening } from "@/components/listening-player";
import PassageTranslationMode from "@/components/passage-translation-mode";
import { passageTranslationLocation } from "@/data/passage-translation";
import { articleGroup, articleGroupKey, usesArticleDrawer } from "./article-questions";
import type { QuestionStatus } from "./question-overview";

const statusLabels: Record<QuestionStatus, string> = { empty: "未作答", draft: "待提交", correct: "回答正确", incorrect: "回答错误", answered: "已作答" };
interface ReadingWorkspaceProps {
  mobile: boolean;
  articleTools: HTMLDivElement | null;
  question: PracticeQuestion;
  questions: readonly PracticeQuestion[];
  questionIndex: number;
  reviewing?: boolean;
  onNavigate: (index: number) => void;
  getStatus: (question: PracticeQuestion) => QuestionStatus;
  translateInline: boolean;
  children: ReactNode;
}

export default function ReadingWorkspace(props: ReadingWorkspaceProps) {
  if (!usesArticleDrawer(props.question, props.questions)) return props.children;
  const key = articleGroupKey(props.question);
  const listening = props.question.category === "听力";
  const content = props.mobile && listening ? <MobileSharedListening key={key} {...props} />
    : <ReadingSheet key={key} {...props} />;
  return listening ? <ListeningWorkspace question={props.question} reviewing={props.translateInline}>{content}</ListeningWorkspace> : content;
}

function Subquestions({ group, listening, questionIndex, getStatus, onNavigate }: Pick<ReadingWorkspaceProps, "questionIndex" | "getStatus" | "onNavigate"> & {
  group: ReturnType<typeof articleGroup>;
  listening: boolean;
}) {
  const { t } = useI18n();
  return (
    <nav aria-label={t(listening ? "同段听力子题" : "同篇文章子题")} className="reading-subquestions">
      {group.map(({ item, index }) => {
        const status = getStatus(item);
        const current = index === questionIndex;
        return <button key={item.id} type="button" onClick={() => onNavigate(index)} aria-current={current ? "step" : undefined}
          aria-label={t(`本篇第 ${index + 1} 题，${statusLabels[status]}`)}
          className={`question-number question-${status}${current ? " question-current" : ""}`}>{index + 1}</button>;
      })}
    </nav>
  );
}

function InstructionToggle({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const { t } = useI18n();
  return <button type="button" className="instruction-toggle" onClick={onToggle} aria-expanded={open} aria-label={t("题型说明")} title={t("题型说明")}>
    <svg className="instruction-info" aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
      <circle cx="10" cy="10" r="8" /><path d="M10 9v5M10 6v.3" />
    </svg>
    <span>{t("题型说明")}</span>
    <svg className="instruction-chevron" aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="m4 6 4 4 4-4" />
    </svg>
  </button>;
}

function MobileSharedListening({ question, questions, questionIndex, getStatus, onNavigate, translateInline, children }: ReadingWorkspaceProps) {
  const [instructions, setInstructions] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    container.current?.closest(".session-content")?.scrollTo({ top: 0 });
  }, [question.id, instructions]);

  // A shared recording stays mounted across subquestions, submissions and transcript review.
  return <div ref={container} className="reading-workspace shared-listening">
    <div className="shared-listening-head">
      {question.media?.audio && <ListeningPlayer reference={question.media.audio} questionId={articleGroupKey(question)} />}
      <div className="flex items-center justify-between gap-2">
        <Subquestions group={articleGroup(questions, question)} listening questionIndex={questionIndex} getStatus={getStatus} onNavigate={onNavigate} />
        {question.instruction && <InstructionToggle open={instructions} onToggle={() => setInstructions(!instructions)} />}
      </div>
    </div>
    <QuestionBody question={question} part="passage" hideAudio hideInstruction={!instructions} lookup={translateInline} />
    {children}
  </div>;
}

function sheetBounds(sheet: HTMLElement, header: HTMLElement) {
  const styles = window.getComputedStyle(sheet);
  const minimum = header.getBoundingClientRect().height + parseFloat(styles.paddingBottom) + parseFloat(styles.borderTopWidth) + parseFloat(styles.borderBottomWidth);
  const viewport = window.visualViewport?.height ?? window.innerHeight;
  const topSpace = parseFloat(styles.getPropertyValue("--sheet-top-space")) || 16;
  const bottomSpace = parseFloat(styles.bottom) || 0;
  const cssMaximum = parseFloat(styles.maxHeight) || Infinity;
  return { minimum, maximum: Math.max(minimum, Math.min(cssMaximum, viewport - topSpace - bottomSpace)) };
}

function passageEnding(article: HTMLElement): Element | Range {
  const last = article.querySelector(".passage-pen-surface > .flow-root")?.lastElementChild;
  if (!last?.classList.contains("question-passage")) return last ?? article;
  // Track the final glyph independently of trailing whitespace and paragraph padding.
  const walker = document.createTreeWalker(last, NodeFilter.SHOW_TEXT);
  for (let node = walker.lastChild(); node; node = walker.previousNode()) {
    if (node.parentElement?.closest("button, [hidden]")) continue;
    const end = node.textContent?.trimEnd().length;
    if (end) {
      const range = document.createRange();
      range.setStart(node, end - 1);
      range.setEnd(node, end);
      return range;
    }
  }
  return last;
}

function ReadingSheet({ question, questions, questionIndex, reviewing = false, onNavigate, getStatus, translateInline, children, mobile, articleTools }: ReadingWorkspaceProps) {
  const { t } = useI18n();
  const [instructions, setInstructions] = useState(false);
  const [expanded, setExpanded] = useState(reviewing);
  const [height, setHeight] = useState<number | null>(null);
  const id = useId();
  const sheetRef = useRef<HTMLElement>(null);
  const questionsRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<HTMLButtonElement>(null);
  const heightRef = useRef<number | null>(null);
  const sizeMode = useRef<"min" | "max" | "custom">(reviewing ? "max" : "min");
  const articleRef = useRef<HTMLElement>(null);
  const drag = useRef<{ x: number; y: number; height: number; pointerId: number; resizing: boolean } | null>(null);
  const suppressClick = useRef(false);
  const group = articleGroup(questions, question);
  const listening = question.category === "听力";
  const inline = useInlineListening() !== "off";
  const pinnedAudio = expanded && inline && question.media?.audio;
  const translationId = group[0].item.id;
  const translation = passageTranslationLocation(translationId);
  const hasPassageText = Boolean(question.passage?.trim());
  const [bySentence, setBySentence] = useState(translation?.level === "N1");
  const inlineTranslation = translation && { questionId: translationId, enabled: translateInline, bySentence: hasPassageText && bySentence };
  const articleTitle = listening ? "听力材料" : question.category === "语法" ? "语法文章" : "阅读文章";
  const controls = <>
    {mobile && question.instruction && <InstructionToggle open={instructions} onToggle={() => {
      if (!instructions) articleRef.current?.scrollIntoView({ block: "start" });
      setInstructions(!instructions);
    }} />}
    {translateInline && translation && hasPassageText && <PassageTranslationMode bySentence={bySentence} onChange={setBySentence} />}
  </>;

  useLayoutEffect(() => {
    const sheet = sheetRef.current;
    const article = articleRef.current;
    const content = article?.closest<HTMLElement>(".session-content");
    const layout = content?.closest<HTMLElement>(".session-layout");
    if (!sheet || !article || !content || !layout) return;
    let previousTop: number | undefined;
    const measure = () => {
      const contentStyle = getComputedStyle(content);
      const scrollsInPanel = contentStyle.overflowY === "auto";
      const contentBounds = content.getBoundingClientRect();
      const bottom = scrollsInPanel ? Math.max(0, window.innerHeight - contentBounds.bottom) : 0;
      layout.style.setProperty("--reading-sheet-bottom", `${bottom}px`);
      const bounds = sheet.getBoundingClientRect();
      layout.style.setProperty("--reading-sheet-height", `${bounds.height}px`);

      const priorTop = previousTop;
      const rising = priorTop !== undefined && bounds.top < priorTop;
      if (!listening && (scrollsInPanel || rising)) {
        const ending = passageEnding(article);
        const end = ending.getBoundingClientRect();
        if (scrollsInPanel && ending instanceof Range) {
          // Keep the last line inside the article viewport even at the end of its scroll range.
          const trailingSpace = article.getBoundingClientRect().bottom - end.top + parseFloat(contentStyle.paddingBottom);
          layout.style.setProperty("--reading-end-padding-limit", `${Math.max(0, contentBounds.height - trailingSpace - 4)}px`);
        } else {
          layout.style.removeProperty("--reading-end-padding-limit");
        }
        if (rising && end.bottom <= priorTop + 1) {
          const pen = layout.querySelector(":scope > .passage-pen-tools")?.getBoundingClientRect();
          const overlapsPen = pen && end.right > pen.left && end.left < pen.right;
          const limit = Math.min(bounds.top, overlapsPen ? pen.top : Infinity) - 8;
          if (end.bottom > limit) (scrollsInPanel ? content : document.scrollingElement)?.scrollBy(0, end.bottom - limit);
        }
      }
      previousTop = bounds.top;
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(sheet, { box: "border-box" });
    observer.observe(content);
    if (!listening) observer.observe(article);
    return () => {
      observer.disconnect();
      layout.style.removeProperty("--reading-sheet-height");
      layout.style.removeProperty("--reading-sheet-bottom");
      layout.style.removeProperty("--reading-end-padding-limit");
    };
  }, [listening]);

  useEffect(() => { articleRef.current?.scrollIntoView({ block: "start" }); }, []);

  useEffect(() => {
    if (!listening) questionsRef.current?.scrollTo({ top: 0 });
  }, [listening, question.id]);

  useEffect(() => {
    const navigation = toolbarRef.current?.querySelector("nav");
    if (navigation && navigation.scrollWidth > navigation.clientWidth) {
      navigation.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }, [expanded, question.id]);

  const resizeSheet = useCallback((requested: number, commit = true) => {
    const sheet = sheetRef.current;
    const header = toolbarRef.current ?? handleRef.current;
    if (!sheet || !header) return;
    const { minimum, maximum } = sheetBounds(sheet, header);
    let next = Math.min(maximum, Math.max(minimum, requested));
    const open = next > minimum + 1;
    if (!open) next = minimum;
    heightRef.current = next;
    sizeMode.current = !open ? "min" : maximum - next <= 1 ? "max" : "custom";
    // Move immediately with the pointer; commit React state when the gesture ends.
    sheet.style.height = `${next}px`;
    setExpanded(open);
    if (commit) setHeight(next);
  }, []);

  useEffect(() => {
    function fitViewport() {
      if (heightRef.current === null) return;
      const mode = sizeMode.current;
      resizeSheet(mode === "max" ? Infinity : mode === "min" ? 0 : heightRef.current);
      // A viewport change should preserve whether the user snapped or dragged.
      sizeMode.current = mode;
    }
    const viewport = window.visualViewport;
    window.addEventListener("resize", fitViewport);
    viewport?.addEventListener("resize", fitViewport);
    return () => {
      window.removeEventListener("resize", fitViewport);
      viewport?.removeEventListener("resize", fitViewport);
    };
  }, [resizeSheet]);

  function startDrag(event: PointerEvent<HTMLElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    suppressClick.current = false;
    const target = event.target;
    if (!(target instanceof Element) || !target.closest(".reading-sheet-toolbar, .reading-sheet-handle, .reading-subquestions")) return;
    drag.current = { x: event.clientX, y: event.clientY, height: event.currentTarget.getBoundingClientRect().height, pointerId: event.pointerId, resizing: false };
    // Keep the original tap target until we know this is a vertical drag.
    if (event.pointerType === "mouse") target.setPointerCapture(event.pointerId);
  }

  function moveDrag(event: PointerEvent<HTMLElement>) {
    const start = drag.current;
    if (!start || start.pointerId !== event.pointerId) return;
    const dy = event.clientY - start.y;
    if (!start.resizing) {
      if (Math.abs(dy) < 6 || Math.abs(dy) < Math.abs(event.clientX - start.x)) return;
      // The sheet remains mounted even if dragging down hides the question buttons.
      event.currentTarget.setPointerCapture(event.pointerId);
      event.currentTarget.setAttribute("data-resizing", "true");
      start.resizing = true;
    }
    event.preventDefault();
    resizeSheet(start.height - dy, false);
  }

  function endDrag(event: PointerEvent<HTMLElement>) {
    const start = drag.current;
    if (!start || start.pointerId !== event.pointerId) return;
    drag.current = null;
    event.currentTarget.removeAttribute("data-resizing");
    if (start.resizing) {
      suppressClick.current = true;
      if (heightRef.current !== null) resizeSheet(heightRef.current);
    } else if (event.type === "pointerup" && event.pointerType === "touch" && event.target instanceof Element) {
      // Browsers may drop the first click after a fast drag. Activate a stationary
      // tap on release and ignore any subsequent native click from the same touch.
      const button = event.target.closest("button");
      if (button && Math.hypot(event.clientX - start.x, event.clientY - start.y) < 8) {
        suppressClick.current = true;
        button.click();
      }
    }
  }

  function toggle() {
    const sheet = sheetRef.current;
    const header = toolbarRef.current ?? handleRef.current;
    if (!sheet || !header) return;
    if (!expanded && !listening) {
      // Let short questions use their natural height until the reader drags the sheet.
      sheet.style.removeProperty("height");
      heightRef.current = null;
      setHeight(null);
      setExpanded(true);
      return;
    }
    const { minimum, maximum } = sheetBounds(sheet, header);
    resizeSheet(expanded ? minimum : maximum);
  }

  function resizeWithKeyboard(event: KeyboardEvent<HTMLButtonElement>) {
    const sheet = sheetRef.current;
    const header = toolbarRef.current ?? handleRef.current;
    if (!sheet || !header) return;
    const { minimum, maximum } = sheetBounds(sheet, header);
    const current = sheet.getBoundingClientRect().height;
    const targets: Record<string, number> = { ArrowUp: current + 32, ArrowDown: current - 32, Home: minimum, End: maximum };
    if (!(event.key in targets)) return;
    event.preventDefault();
    resizeSheet(targets[event.key]);
  }

  const action = <span className="text-xs text-indigo-600">{t(expanded ? "收起题目 ↓" : "展开题目 ↑")}</span>;
  const handle = (
    <button ref={handleRef} type="button" className="reading-sheet-handle" title={t("上下拖动调整高度；点击展开或收起；方向键微调高度")} aria-expanded={expanded} aria-controls={id}
      onKeyDown={resizeWithKeyboard} onClick={toggle}>
      <span aria-hidden="true" className="reading-grip" />
      {listening ? <span className="flex w-full items-center justify-between gap-3">
        <span>{t("第 {0} 题 · 本段 {1} 题", { 0: questionIndex + 1, 1: group.length })}</span>
        {action}
      </span> : action}
    </button>
  );
  const subquestions = group.length > 1 && <Subquestions group={group} listening={listening} questionIndex={questionIndex} getStatus={getStatus}
    onNavigate={index => {
      if (!expanded) toggle();
      onNavigate(index);
    }} />;

  return (
    <div className={`reading-workspace${listening ? "" : " reading-workspace-written"}`}>
      <article ref={articleRef} tabIndex={listening ? undefined : 0} aria-label={t(articleTitle)} className="reading-article rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
        {mobile && articleTools ? createPortal(controls, articleTools) : <div className="article-heading flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <h2 className="text-lg font-bold">{t(articleTitle)}</h2>
          {controls}
        </div>}
        <p className="mt-2 hidden text-xs leading-6 text-slate-500 lg:block">{t(listening ? "本段共" : "本篇共")}{group.length} {t("题 · 拖动底部题目栏调整高度，点击可展开或收起。")}</p>
        <QuestionBody question={question} part="passage" hideInstruction={mobile && !instructions} hideAudio={Boolean(pinnedAudio)} audioGroupId={listening ? articleGroupKey(question) : undefined} inlineTranslation={inlineTranslation} lookup={translateInline} />
      </article>
      <section ref={sheetRef}
        onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag}
        onLostPointerCapture={event => { if (event.target === event.currentTarget) endDrag(event); }}
        onClickCapture={event => {
          if (suppressClick.current && event.detail > 0) {
            suppressClick.current = false;
            event.preventDefault();
            event.stopPropagation();
          }
        }}
        style={height === null ? undefined : { height }} aria-label={t(listening ? "听力题目抽屉" : question.category === "语法" ? "语法题目抽屉" : "阅读题目抽屉")} className={`reading-sheet ${expanded ? "reading-sheet-expanded" : ""}${height === null && !listening ? " reading-sheet-auto" : ""}`}>
        {listening ? handle : <div ref={toolbarRef} className="reading-sheet-toolbar">{(expanded || mobile) && subquestions}{handle}</div>}
        <div ref={questionsRef} id={id} hidden={!expanded} className="reading-sheet-content">
          {pinnedAudio ? <div className="listening-sheet-head">
            {subquestions}
            <ListeningPlayer reference={pinnedAudio} questionId={articleGroupKey(question)} />
          </div> : listening && subquestions}
          {children}
        </div>
      </section>
    </div>
  );
}
