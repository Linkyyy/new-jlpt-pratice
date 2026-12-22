"use client";

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import ExternalLinkIcon from "@/components/external-link-icon";
import { useI18n } from "@/lib/i18n";
import { useUserPreferences } from "@/lib/user-preferences";
import { japaneseDictionaryUrl, lookupJapanese, selectedJapaneseWord, type DictionaryResult } from "@/lib/japanese-dictionary";
import { loadFallbackGrades, loadSegmenter, paperForQuestion, type FallbackGrades, type LookupWord, type Segment } from "@/lib/japanese-tokenizer/browser";
import type { TextContext } from "@/lib/japanese-tokenizer/text.mjs";
import type { JLPTLevel, PracticeQuestion } from "@/data/practice-question";

const wordTapQuery = "(any-pointer: coarse), (max-width: 1023px)";
const WordTapContext = createContext<((token: HTMLElement, x: number, y: number) => boolean) | null>(null);
const LookupLevelContext = createContext<JLPTLevel | undefined>(undefined);
const SegmentContext = createContext<Segment | null>(null);

export function JapaneseLookupScope({ question, enabled, children }: {
  question: PracticeQuestion;
  enabled?: boolean;
  children: ReactNode;
}) {
  const tapWord = useContext(WordTapContext);
  const level = question.level;
  const paper = enabled && tapWord ? paperForQuestion(question.id, level) : undefined;
  const [loaded, setLoaded] = useState<{ paper: string; segment: Segment } | null>(null);

  useEffect(() => {
    if (!paper || loaded?.paper === paper) return;
    let current = true;
    loadSegmenter(paper, level).then(segment => {
      if (current) setLoaded({ paper, segment });
    }).catch(() => { /* The original text remains selectable offline. */ });
    return () => { current = false; };
  }, [level, paper, loaded]);

  return <SegmentContext.Provider value={loaded && loaded.paper === paper ? loaded.segment : null}>
    {children}
  </SegmentContext.Provider>;
}

function subscribeWordTaps(listener: () => void) {
  const media = window.matchMedia(wordTapQuery);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}

function wordTapsEnabled() {
  return navigator.maxTouchPoints > 0 || window.matchMedia(wordTapQuery).matches;
}

export function JapaneseDictionaryHint() {
  const { t } = useI18n();
  const tapWord = useContext(WordTapContext);
  const level = useContext(LookupLevelContext);
  const { dictionaryLookupEnabled = true } = useUserPreferences().data.practice;
  const hint = level ? "点按虚线标注的词查询" : "已按题目等级筛选，点按虚线标注的词查询";
  return dictionaryLookupEnabled && <p className="mt-2 text-xs text-slate-500">{t(tapWord ? hint : "划选日文查词")}</p>;
}

export function JapaneseWordText({ text, context, sourceNode, sourceOffset = 0 }: {
  text: string; context?: TextContext; sourceNode?: number; sourceOffset?: number;
}) {
  const tapWord = useContext(WordTapContext);
  const level = useContext(LookupLevelContext);
  const segment = useContext(SegmentContext);
  const [grades, setGrades] = useState<FallbackGrades>();
  const terms = segment?.(context?.text ?? text, grades, level);
  const needsGrades = terms === null;
  useEffect(() => {
    if (!needsGrades) return;
    let current = true;
    loadFallbackGrades().then(data => { if (current) setGrades(data); }).catch(() => {});
    return () => { current = false; };
  }, [needsGrades]);
  const touchTarget = useRef<Element | null | undefined>(undefined);
  if (!tapWord) return text;
  const blockStart = context ? context.start + sourceOffset : 0;
  if (!terms?.length && sourceNode === undefined) return text;

  function startTap(event: ReactPointerEvent<HTMLElement>) {
    // Touch hit adjustment can send a tap on plain text to the next clickable word.
    touchTarget.current = event.pointerType === "touch"
      ? document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-ja-word]") ?? null
      : undefined;
  }

  function click(event: ReactMouseEvent<HTMLElement>) {
    const target = touchTarget.current;
    touchTarget.current = undefined;
    if (event.detail > 0 && target !== undefined && target !== event.currentTarget) return;
    const pointer = event.nativeEvent as PointerEvent;
    if (pointer.pointerType === "mouse" && window.getSelection()?.isCollapsed === false) return;
    if (tapWord?.(event.currentTarget, event.clientX, event.clientY)) event.preventDefault();
  }
  function activate(event: ReactKeyboardEvent<HTMLElement>) {
    if (event.key !== "Enter" && event.key !== " ") return;
    const bounds = event.currentTarget.getBoundingClientRect();
    if (tapWord?.(event.currentTarget, bounds.left, bounds.bottom)) {
      event.preventDefault();
      event.stopPropagation();
    }
  }
  function fragment(start: number, end: number, word?: LookupWord) {
    return <span key={start} data-passage-node={sourceNode} data-passage-offset={sourceNode === undefined ? undefined : sourceOffset + start}
      data-ja-word={word?.word} data-ja-lemma={word?.lemma} role={word ? "button" : undefined}
      aria-label={word && word.word.length !== end - start ? word.word : undefined}
      tabIndex={word && word.start >= blockStart ? 0 : undefined}
      onPointerDown={word ? startTap : undefined} onClick={word ? click : undefined} onKeyDown={word ? activate : undefined}>{text.slice(start, end)}</span>;
  }

  const fragments: ReactNode[] = [];
  let offset = 0;
  for (const term of terms ?? []) {
    if (term.end <= blockStart) continue;
    if (term.start >= blockStart + text.length) break;
    // A single inflected word can cross an underline, ruby or translation
    // boundary. Both pieces query the whole word and retain their ink offsets.
    const start = Math.max(0, term.start - blockStart);
    const end = Math.min(text.length, term.end - blockStart);
    if (offset < start) fragments.push(fragment(offset, start));
    fragments.push(fragment(start, end, term));
    offset = end;
  }
  if (offset < text.length) fragments.push(fragment(offset, text.length));
  return <span>{fragments}</span>;
}

interface Lookup {
  id: number;
  region: HTMLElement;
  range: Range;
  x: number;
  y: number;
  word: string;
  lemma?: string;
}

function lookupRegion(node: EventTarget | null) {
  const element = node instanceof Element ? node : node instanceof Node ? node.parentElement : null;
  if (!element || element.closest("[data-ja-lookup-disabled], [data-drawing], [data-passage-insert], button, a, input, select, textarea, rt")) return null;
  return element.closest<HTMLElement>("[data-ja-lookup]");
}

function rectAtPoint(range: Range, x: number, y: number) {
  return Array.from(range.getClientRects()).find(rect => rect.left <= x && x <= rect.right && rect.top <= y && y <= rect.bottom);
}

export default function JapaneseDictionary({ children }: { children: ReactNode }) {
  const { dictionaryLookupEnabled = true, dictionaryLookupLevel } = useUserPreferences().data.practice;
  const canTapWords = useSyncExternalStore(subscribeWordTaps, wordTapsEnabled, () => false);
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const nextId = useRef(0);
  const close = useCallback(() => setLookup(null), []);
  const open = useCallback((request: Omit<Lookup, "id">) => setLookup({ ...request, id: ++nextId.current }), []);
  const tapWord = useCallback((token: HTMLElement, x: number, y: number) => {
    const region = lookupRegion(token);
    const word = token.dataset.jaWord;
    if (!region || !word) return false;
    const range = document.createRange();
    range.selectNodeContents(token);
    open({ region, range, x, y, word, lemma: token.dataset.jaLemma });
    return true;
  }, [open]);

  useEffect(() => {
    if (!dictionaryLookupEnabled) return;
    let selectionFrame = 0;
    let selectedFrom: HTMLElement | null = null;

    function startSelection(event: PointerEvent) {
      window.cancelAnimationFrame(selectionFrame);
      selectedFrom = null;
      if (event.target instanceof Element && event.target.closest(".dictionary-lookup")) return;
      close();
      if (event.pointerType === "mouse" && event.button === 0) selectedFrom = lookupRegion(event.target);
    }

    function finishSelection(event: PointerEvent) {
      const region = selectedFrom;
      selectedFrom = null;
      if (!region || event.pointerType !== "mouse" || event.button !== 0) return;
      const { clientX: x, clientY: y } = event;
      selectionFrame = window.requestAnimationFrame(() => {
        const selection = window.getSelection();
        if (!selection?.rangeCount || selection.isCollapsed) return;
        const range = selection.getRangeAt(0).cloneRange();
        if (lookupRegion(range.startContainer) !== region || lookupRegion(range.endContainer) !== region) return;
        const fragment = range.cloneContents();
        fragment.querySelectorAll("[data-passage-insert], rt").forEach(element => element.remove());
        const word = selectedJapaneseWord(fragment.textContent ?? "");
        if (word) open({ region, range, x, y, word });
      });
    }

    document.addEventListener("pointerdown", startSelection, true);
    document.addEventListener("pointerup", finishSelection, true);
    return () => {
      window.cancelAnimationFrame(selectionFrame);
      document.removeEventListener("pointerdown", startSelection, true);
      document.removeEventListener("pointerup", finishSelection, true);
      close();
    };
  }, [close, open, dictionaryLookupEnabled]);

  return <WordTapContext.Provider value={dictionaryLookupEnabled && canTapWords ? tapWord : null}>
    <LookupLevelContext.Provider value={dictionaryLookupLevel === "question" ? undefined : dictionaryLookupLevel}>
      {children}
    </LookupLevelContext.Provider>
    {dictionaryLookupEnabled && lookup && <DictionaryPopup key={lookup.id} lookup={lookup} close={close} />}
  </WordTapContext.Provider>;
}

type LookupState = { status: "loading" | "failed" } | { status: "ready"; result: DictionaryResult };

function DictionaryPopup({ lookup, close }: { lookup: Lookup; close: () => void }) {
  const { t } = useI18n();
  const popup = useRef<HTMLElement>(null);
  const [state, setState] = useState<LookupState>({ status: "loading" });
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const request = new AbortController();
    const timeout = window.setTimeout(() => {
      request.abort();
      setState({ status: "failed" });
    }, 12000);
    // An effect can be cancelled immediately when a card remounts. Don't
    // start a duplicate network lookup for a popup that has already closed.
    queueMicrotask(async () => {
      if (request.signal.aborted) return;
      try {
        const result = await lookupJapanese(lookup.word, request.signal, [], lookup.lemma);
        if (!request.signal.aborted) setState({ status: "ready", result });
      } catch {
        if (!request.signal.aborted) setState({ status: "failed" });
      } finally {
        window.clearTimeout(timeout);
      }
    });
    return () => { window.clearTimeout(timeout); request.abort(); };
  }, [lookup, retry]);

  useLayoutEffect(() => {
    const panel = popup.current;
    if (!panel) return;
    const { range, region, x, y } = lookup;
    const viewport = window.visualViewport;
    const initialText = range.toString();
    const margin = 12;
    const gap = 8;
    function place() {
      if (!panel) return;
      if (!region.isConnected || lookupRegion(range.startContainer) !== region || range.toString() !== initialText) {
        close();
        return;
      }
      const anchor = rectAtPoint(range, x, y) ?? range.getBoundingClientRect();
      if (!anchor.height) { close(); return; }
      const width = viewport?.width ?? window.innerWidth;
      const height = viewport?.height ?? window.innerHeight;
      const left = (viewport?.offsetLeft ?? 0) + margin;
      const top = (viewport?.offsetTop ?? 0) + margin;
      const right = left + width - 2 * margin;
      const bottom = top + height - 2 * margin;
      panel.style.setProperty("--dictionary-width", `${width - 2 * margin}px`);
      panel.style.setProperty("--dictionary-height", `${height - 2 * margin}px`);
      const bounds = panel.getBoundingClientRect();
      const below = bottom - anchor.bottom - gap;
      const above = anchor.top - gap - top;
      const yPosition = below >= bounds.height || below >= above ? anchor.bottom + gap : anchor.top - gap - bounds.height;
      panel.style.left = `${Math.max(left, Math.min(anchor.left, right - bounds.width))}px`;
      panel.style.top = `${Math.max(top, Math.min(yPosition, bottom - bounds.height))}px`;
    }
    function onScroll(event: Event) {
      if (!(event.target instanceof Node) || !panel?.contains(event.target)) close();
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      close();
    }
    place();
    const size = new ResizeObserver(place);
    size.observe(panel);
    const content = new MutationObserver(place);
    content.observe(document.body, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ["open", "hidden", "data-drawing", "data-ja-lookup"] });
    document.addEventListener("keydown", escape, true);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", place);
    viewport?.addEventListener("resize", place);
    return () => {
      size.disconnect();
      content.disconnect();
      document.removeEventListener("keydown", escape, true);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", place);
      viewport?.removeEventListener("resize", place);
    };
  }, [lookup, close]);

  const result = state.status === "ready" ? state.result : undefined;
  const query = result?.query ?? lookup.word;
  const headword = result?.entries[0]?.word ?? query;
  const primaryReading = result?.entries[0]?.reading;

  return createPortal(<aside ref={popup} role="dialog" aria-label={t("日语查词")} className="dictionary-lookup">
    <section aria-live="polite" aria-busy={state.status === "loading"} className="flex min-w-0 flex-col justify-between wrap-anywhere">
      {query !== lookup.word && <p className="text-xs text-slate-500">{t(result?.inflection ? "词典原形" : "相近词")}</p>}
      <h2 lang="ja" className="flex flex-wrap items-baseline gap-x-2 font-bold">
        <span>{headword}</span>
        {primaryReading && primaryReading !== headword && <span className="text-sm font-normal text-slate-500">{primaryReading}</span>}
      </h2>
      {state.status === "loading" && <p role="status" className="mt-1 text-sm text-slate-600">{t("正在查词…")}</p>}
      {state.status === "failed" && <div className="mt-1 flex items-center justify-between gap-2 text-sm">
        <p role="status" className="text-slate-600">{t("查词失败，请重试。")}</p>
        <button type="button" onClick={() => { setState({ status: "loading" }); setRetry(attempt => attempt + 1); }} className="min-h-11 shrink-0 px-2 font-semibold text-indigo-600">{t("重试")}</button>
      </div>}
      {result?.status === "not_found" && <p className="mt-1 text-sm text-slate-600">{t("词库中未找到这个词。")}</p>}
      {result?.status === "ok" && <ul className="mt-1 space-y-2 text-sm">
        {result.entries.map(({ reading, pos, meanings }, entryIndex) => <li key={entryIndex}>
          {reading && reading !== primaryReading && reading !== headword && <p lang="ja" className="text-slate-500">{reading}</p>}
          {pos && <p lang="zh-CN" className="mb-1 flex flex-wrap gap-1">
            {pos.split("/").map(value => value.trim()).filter(Boolean).map((tag, index) => (
              <span key={index} className="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-800">{tag}</span>
            ))}
          </p>}
          {meanings.length > 0 && <ul lang="zh-CN" className="mt-1 space-y-1 text-slate-700">{meanings.map(meaning => <li key={meaning}>{meaning}</li>)}</ul>}
        </li>)}
      </ul>}
    </section>
    <div className="flex flex-col items-end justify-between">
      <button type="button" onClick={close} aria-label={t("关闭")} className="grid size-11 shrink-0 place-items-center rounded-full border-0 bg-transparent text-slate-500 hover:bg-slate-100">
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
      </button>
      <a data-feature="tools.dictionary" href={japaneseDictionaryUrl(query)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 px-1 text-sm font-semibold text-indigo-600 hover:underline">{t("详情")} <ExternalLinkIcon /></a>
    </div>
  </aside>, lookup.region.closest("dialog[open]") ?? document.body);
}
