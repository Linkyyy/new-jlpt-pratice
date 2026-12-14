"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "@/lib/i18n";
import { japaneseDictionaryUrl, japaneseWordRanges, lookupJapanese, selectedJapaneseWords, type DictionaryResult } from "@/lib/japanese-dictionary";
import { textCaretFromPoint } from "@/lib/text-caret";

interface Lookup {
  id: number;
  region: HTMLElement;
  range: Range;
  x: number;
  y: number;
  words: string[];
}

function lookupRegion(node: EventTarget | null) {
  const element = node instanceof Element ? node : node instanceof Node ? node.parentElement : null;
  if (!element || element.closest("[data-drawing], [data-passage-insert], button, a, input, select, textarea, rt")) return null;
  return element.closest<HTMLElement>("[data-ja-lookup]");
}

function rectAtPoint(range: Range, x: number, y: number) {
  return Array.from(range.getClientRects()).find(rect => rect.left <= x && x <= rect.right && rect.top <= y && y <= rect.bottom);
}

function tappedWord(region: HTMLElement, x: number, y: number) {
  const caret = textCaretFromPoint(x, y);
  if (!(caret?.node instanceof Text) || lookupRegion(caret.node) !== region) return null;

  const range = document.createRange();
  for (const { word, start, end } of japaneseWordRanges(caret.node.data)) {
    if (caret.offset < start || caret.offset > end) continue;
    range.setStart(caret.node, start);
    range.setEnd(caret.node, end);
    // The browser's caret can land on either side of a character.
    if (rectAtPoint(range, x, y)) return { word, range };
  }
  return null;
}

export default function JapaneseDictionary() {
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const close = useCallback(() => setLookup(null), []);

  useEffect(() => {
    const touch = window.matchMedia("(pointer: coarse)");
    let selectionFrame = 0;
    let selectedFrom: HTMLElement | null = null;
    let nextId = 0;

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
        const words = selectedJapaneseWords(fragment.textContent ?? "");
        if (words.length) setLookup({ id: ++nextId, region, range, x, y, words });
      });
    }

    function tap(event: MouseEvent) {
      if (!touch.matches || event.detail === 0 || window.getSelection()?.isCollapsed === false) return;
      const region = lookupRegion(event.target);
      if (!region) return;
      const { clientX: x, clientY: y } = event;
      const match = tappedWord(region, x, y);
      if (match) setLookup({ id: ++nextId, region, range: match.range, x, y, words: [match.word] });
    }

    document.addEventListener("pointerdown", startSelection, true);
    document.addEventListener("pointerup", finishSelection, true);
    document.addEventListener("click", tap, true);
    return () => {
      window.cancelAnimationFrame(selectionFrame);
      document.removeEventListener("pointerdown", startSelection, true);
      document.removeEventListener("pointerup", finishSelection, true);
      document.removeEventListener("click", tap, true);
    };
  }, [close]);

  return lookup && <DictionaryPopup key={lookup.id} lookup={lookup} close={close} />;
}

type LookupState = { status: "loading" | "failed" } | { status: "ready"; results: DictionaryResult[] };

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
    lookupJapanese(lookup.words, request.signal).then(results => {
      if (!request.signal.aborted) setState({ status: "ready", results });
    }).catch(() => {
      if (!request.signal.aborted) setState({ status: "failed" });
    }).finally(() => window.clearTimeout(timeout));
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

  return createPortal(<aside ref={popup} role="dialog" aria-label={t("日语查词")} className="dictionary-lookup">
    <header className="mb-2 flex items-center justify-between gap-2">
      <h2 className="text-sm font-semibold">{t("日语查词")}</h2>
      <button type="button" onClick={close} aria-label={t("关闭")} className="settings-toggle">×</button>
    </header>
    {state.status === "loading" && <p role="status" className="mb-2 text-sm text-slate-600">{t("正在查词…")}</p>}
    {state.status === "failed" && <div className="mb-2 flex items-center justify-between gap-2 text-sm">
      <p role="status" className="text-slate-600">{t("查词失败，请重试。")}</p>
      <button type="button" onClick={() => { setState({ status: "loading" }); setRetry(attempt => attempt + 1); }} className="min-h-11 shrink-0 px-2 font-semibold text-indigo-600">{t("重试")}</button>
    </div>}
    <div aria-live="polite" aria-busy={state.status === "loading"} className="divide-y divide-slate-200">
      {lookup.words.map((word, index) => {
        const result = state.status === "ready" ? state.results[index] : undefined;
        return <section key={word} className="py-2">
          <div className="flex items-center justify-between gap-2">
            <h3 lang="ja" className="min-w-0 break-words font-bold">{word}</h3>
            <a href={japaneseDictionaryUrl(word)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 shrink-0 items-center gap-1 px-1 text-sm font-semibold text-indigo-600 hover:underline">{t("详情")} <span aria-hidden="true">↗</span></a>
          </div>
          {result?.status === "not_found" && <p className="mt-1 text-sm text-slate-600">{t("词库中未找到这个词。")}</p>}
          {result?.status === "ok" && <ul className="mt-1 space-y-2 text-sm">
            {result.entries.map(({ word: headword, reading, meanings }, entryIndex) => <li key={entryIndex}>
              <p lang="ja"><strong>{headword}</strong>{reading && reading !== headword && <span className="ml-2 text-slate-500">{reading}</span>}</p>
              {meanings.length > 0 && <ul lang="zh-CN" className="mt-1 space-y-1 text-slate-700">{meanings.map(meaning => <li key={meaning}>{meaning}</li>)}</ul>}
            </li>)}
          </ul>}
        </section>;
      })}
    </div>
  </aside>, lookup.region.closest("dialog[open]") ?? document.body);
}
