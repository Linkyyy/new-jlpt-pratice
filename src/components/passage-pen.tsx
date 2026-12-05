"use client";

import { useCallback, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode, type TouchEvent } from "react";
import { useI18n } from "@/lib/i18n";
import { findInkAnchor, inkFrame, inkTextNodes, type InkScope, type InkStroke } from "./passage-pen-geometry";
import { usePen } from "./pen-provider";

const inkChanged = "jlpt-practice:passage-ink-changed";
const optionDragThreshold = 6;
type InkUpdate = { key: string; strokes: InkStroke[]; saveError: boolean };
type PointerSample = Pick<PointerEvent<HTMLDivElement>, "pointerId" | "clientX" | "clientY" | "target">;

function readStrokes(key: string): InkStroke[] {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(key) ?? "[]");
    if (Array.isArray(value)) return value.filter(stroke => stroke && typeof stroke.points === "string" &&
      (stroke.anchor?.kind === "surface" || stroke.anchor?.kind === "image" && Number.isInteger(stroke.anchor.index) ||
        stroke.anchor?.kind === "text" && Number.isInteger(stroke.anchor.node) && Number.isInteger(stroke.anchor.offset)));
  } catch { /* Reading and drawing also work with browser storage disabled. */ }
  return [];
}

type InkFrame = NonNullable<ReturnType<typeof inkFrame>>;

function transform(frame: InkFrame) {
  return `translate(${frame.x} ${frame.y}) scale(${frame.width} ${frame.height})`;
}

function insideAnswerOption(target: EventTarget) {
  return target instanceof Element && target.closest(".answer-option") !== null;
}

function crossedDragThreshold(start: PointerSample, end: PointerSample) {
  return Math.hypot(end.clientX - start.clientX, end.clientY - start.clientY) >= optionDragThreshold;
}

function isPenControl(target: EventTarget, scope: InkScope) {
  if (!(target instanceof Element)) return false;
  if (scope === "passage") return Boolean(target.closest("[data-passage-insert] button"));
  return !(target instanceof HTMLImageElement) && !insideAnswerOption(target)
    && Boolean(target.closest("[data-pen-control], button, a, input, select, textarea, audio, video, summary, dialog"));
}

interface PassagePenProps {
  contentKey: string;
  scope?: InkScope;
  children: ReactNode;
}

export default function PassagePen({ contentKey, scope = "passage", children }: PassagePenProps) {
  const { t } = useI18n();
  const { drawing = false, registerArea, activateArea } = usePen() ?? {};
  const key = `jlpt-practice.${scope}-ink.v1:${contentKey}`;
  const [strokes, setStrokes] = useState(() => readStrokes(key));
  const [saveError, setSaveError] = useState(false);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const savedRef = useRef<SVGGElement>(null);
  const previewRef = useRef<SVGPolylineElement>(null);
  const active = useRef<{ id: number; anchor: InkStroke["anchor"]; frame: InkFrame } | null>(null);
  const pendingOption = useRef<PointerSample | null>(null);
  const suppressOptionClick = useRef(false);
  const pan = useRef<{ scroller: Element; y: number } | null>(null);

  useLayoutEffect(() => {
    if (!drawing) {
      active.current = null;
      pendingOption.current = null;
      suppressOptionClick.current = false;
      pan.current = null;
      previewRef.current?.removeAttribute("points");
    }
  }, [drawing]);

  useLayoutEffect(() => {
    // Several favorite cards can show the same passage in one tab.
    function syncInk(event: Event) {
      const update = (event as CustomEvent<InkUpdate>).detail;
      if (update?.key !== key) return;
      if (!update.strokes.length) {
        active.current = null;
        previewRef.current?.removeAttribute("points");
      }
      setStrokes(update.strokes);
      setSaveError(update.saveError);
    }
    window.addEventListener(inkChanged, syncInk);
    return () => window.removeEventListener(inkChanged, syncInk);
  }, [key]);

  useLayoutEffect(() => {
    const content = contentRef.current;
    const saved = savedRef.current;
    if (!content || !saved || !strokes.length) return;
    const position = () => {
      const nodes = inkTextNodes(content, scope);
      strokes.forEach((stroke, i) => {
        const line = saved.children[i];
        const frame = inkFrame(content, nodes, stroke.anchor);
        if (!frame) line?.setAttribute("visibility", "hidden");
        else {
          line?.removeAttribute("visibility");
          line?.setAttribute("transform", transform(frame));
        }
      });
    };
    position();
    const observer = new ResizeObserver(position);
    observer.observe(content);
    const mutations = new MutationObserver(position);
    mutations.observe(content, { childList: true, subtree: true });
    content.addEventListener("scroll", position, true);
    content.addEventListener("load", position, true);
    return () => {
      observer.disconnect();
      mutations.disconnect();
      content.removeEventListener("scroll", position, true);
      content.removeEventListener("load", position, true);
    };
  }, [scope, strokes]);

  const save = useCallback((next: InkStroke[]) => {
    let failed = false;
    try {
      if (next.length) sessionStorage.setItem(key, JSON.stringify(next));
      else sessionStorage.removeItem(key);
    } catch { failed = true; }
    window.dispatchEvent(new CustomEvent<InkUpdate>(inkChanged, { detail: { key, strokes: next, saveError: failed } }));
  }, [key]);

  useLayoutEffect(() => {
    const element = surfaceRef.current;
    if (!element || !registerArea) return;
    return registerArea({ element, scope, hasInk: strokes.length > 0, undo: () => save(strokes.slice(0, -1)), clear: () => save([]) });
  }, [registerArea, scope, strokes, save]);

  function addPoint(event: PointerSample) {
    const stroke = active.current;
    const preview = previewRef.current;
    if (stroke?.id !== event.pointerId || !preview?.ownerSVGElement || !contentRef.current) return;
    const bounds = contentRef.current.getBoundingClientRect();
    const point = preview.ownerSVGElement.createSVGPoint();
    point.x = Number(((event.clientX - bounds.left - stroke.frame.x) / stroke.frame.width).toFixed(4));
    point.y = Number(((event.clientY - bounds.top - stroke.frame.y) / stroke.frame.height).toFixed(4));
    // Append just this sample during the gesture. Serialize once on pointer-up.
    preview.points.appendItem(point);
  }

  function startStroke(event: PointerEvent<HTMLDivElement>, start: PointerSample) {
    const content = contentRef.current;
    if (!content) return false;
    const nodes = inkTextNodes(content, scope);
    const anchor = findInkAnchor(content, nodes, start.target, start.clientX, start.clientY, scope);
    const frame = inkFrame(content, nodes, anchor);
    if (!frame) return false;
    event.preventDefault();
    activateArea?.(event.currentTarget);
    active.current = { id: event.pointerId, anchor, frame };
    previewRef.current?.setAttribute("transform", transform(frame));
    event.currentTarget.setPointerCapture(event.pointerId);
    addPoint(start);
    return true;
  }

  function begin(event: PointerEvent<HTMLDivElement>) {
    if (!drawing || !event.isPrimary || event.button !== 0 || active.current) return;
    if (!(event.target instanceof Node) || !event.currentTarget.contains(event.target) || isPenControl(event.target, scope)) return;
    pendingOption.current = null;
    suppressOptionClick.current = false;
    if (scope === "question" && insideAnswerOption(event.target)) {
      const { pointerId, clientX, clientY, target } = event;
      pendingOption.current = { pointerId, clientX, clientY, target };
      return;
    }
    startStroke(event, event);
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const start = pendingOption.current;
    if (start?.pointerId === event.pointerId) {
      if ((event.buttons & 1) === 0) {
        pendingOption.current = null;
        return;
      }
      if (!crossedDragThreshold(start, event)) return;
      pendingOption.current = null;
      suppressOptionClick.current = startStroke(event, start);
    }
    addPoint(event);
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    // Touch capture can transfer from the option to the surface as a drag begins.
    if (event.type === "lostpointercapture" && event.target !== event.currentTarget) return;
    const optionStart = pendingOption.current;
    if (optionStart?.pointerId === event.pointerId) {
      pendingOption.current = null;
      if (event.type === "pointerup" && crossedDragThreshold(optionStart, event)) suppressOptionClick.current = true;
      if (event.type === "pointerup" && !suppressOptionClick.current && (event.pointerType === "touch" || event.pointerType === "pen") && optionStart.target instanceof Element) {
        // A touch browser can omit the click after a drawing gesture.
        const radio = optionStart.target.closest<HTMLLabelElement>("label.answer-option")?.control;
        if (radio instanceof HTMLInputElement && !radio.matches(":disabled")) {
          suppressOptionClick.current = true;
          radio.focus({ preventScroll: true });
          radio.click();
        }
      }
    }
    const stroke = active.current;
    if (stroke?.id !== event.pointerId) return;
    if (event.type === "pointerup") {
      addPoint(event); // The two coincident endpoints of a tap make a round dot.
      const points = previewRef.current?.getAttribute("points");
      if (points) save([...strokes, { anchor: stroke.anchor, points }]);
    }
    active.current = null;
    previewRef.current?.removeAttribute("points");
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }

  function panWithTwoFingers(event: TouchEvent<HTMLDivElement>) {
    if (!drawing || event.touches.length !== 2) {
      pan.current = null;
      return;
    }
    const y = (event.touches[0].clientY + event.touches[1].clientY) / 2;
    if (event.type === "touchstart") {
      // Lift the pen as soon as a second finger joins the gesture.
      active.current = null;
      pendingOption.current = null;
      suppressOptionClick.current = true;
      previewRef.current?.removeAttribute("points");
      let pane = event.currentTarget.parentElement;
      while (pane && !["auto", "scroll"].includes(getComputedStyle(pane).overflowY)) pane = pane.parentElement;
      pan.current = { scroller: pane ?? document.scrollingElement ?? document.documentElement, y };
    } else if (pan.current) {
      pan.current.scroller.scrollTop += pan.current.y - y;
      pan.current.y = y;
    }
  }

  return <div className="passage-pen" data-pen-scope={scope}>
    {saveError && <p role="status" className="sr-only">{t("笔迹仅在当前页面保留。")}</p>}
    <div ref={surfaceRef} className="passage-pen-surface" data-drawing={drawing || undefined} onPointerDown={begin} onPointerMove={move}
      onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}
      onTouchStart={panWithTwoFingers} onTouchMove={panWithTwoFingers}
      onClickCapture={event => {
        if (drawing && event.target instanceof Node && event.currentTarget.contains(event.target) && !isPenControl(event.target, scope)) {
          if (scope === "question" && insideAnswerOption(event.target) && (event.detail === 0 || !suppressOptionClick.current)) return;
          suppressOptionClick.current = false;
          event.preventDefault();
          event.stopPropagation();
        }
      }}>
      <div ref={contentRef} className="flow-root">{children}</div>
      <svg aria-hidden="true" className="passage-ink">
        <g ref={savedRef}>{strokes.map((stroke, i) => <polyline key={i} points={stroke.points} />)}</g>
        <polyline ref={previewRef} />
      </svg>
    </div>
  </div>;
}
