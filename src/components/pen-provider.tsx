"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { useI18n } from "@/lib/i18n";
import { useUserPreferences } from "@/lib/user-preferences";
import type { InkScope } from "./passage-pen-geometry";

interface DrawingArea {
  element: HTMLDivElement;
  scope: InkScope;
  hasInk: boolean;
  undo: () => void;
  clear: () => void;
}

const PenContext = createContext<{
  drawing: boolean;
  registerArea: (area: DrawingArea) => () => void;
  activateArea: (element: HTMLDivElement) => void;
} | null>(null);

export function usePen() {
  return useContext(PenContext);
}

export default function PenProvider({ questionId, children }: { questionId?: string; children: ReactNode }) {
  const { t } = useI18n();
  const { passagePenEnabled = true } = useUserPreferences().data.practice;
  const [pen, setPen] = useState({ questionId, drawing: false });
  const [areas, setAreas] = useState<DrawingArea[]>([]);
  const [visible, setVisible] = useState<ReadonlySet<Element>>(() => new Set());
  const [lastArea, setLastArea] = useState<HTMLDivElement | null>(null);
  const observer = useRef<IntersectionObserver | null>(null);
  const penButton = useRef<HTMLButtonElement>(null);
  const drawing = passagePenEnabled && pen.questionId === questionId && pen.drawing;
  if (pen.questionId !== questionId || !passagePenEnabled && pen.drawing) setPen({ questionId, drawing: false });

  const registerArea = useCallback((area: DrawingArea) => {
    setAreas(previous => [...previous, area]);
    observer.current ??= new IntersectionObserver(entries => {
      setVisible(previous => {
        const next = new Set(previous);
        for (const entry of entries) {
          if (entry.isIntersecting) next.add(entry.target);
          else next.delete(entry.target);
        }
        return next;
      });
    });
    observer.current.observe(area.element);
    return () => {
      observer.current?.unobserve(area.element);
      setAreas(previous => previous.filter(item => item !== area));
      setVisible(previous => {
        if (!previous.has(area.element)) return previous;
        const next = new Set(previous);
        next.delete(area.element);
        return next;
      });
    };
  }, []);

  const context = useMemo(() => ({ drawing, registerArea, activateArea: setLastArea }), [drawing, registerArea]);
  const active = areas.find(area => area.element === lastArea && visible.has(area.element))
    ?? areas.find(area => area.hasInk && visible.has(area.element))
    ?? areas.find(area => visible.has(area.element));
  const label = t("画笔");

  return <PenContext.Provider value={context}>
    {children}
    {passagePenEnabled && areas.length > 0 && <div className="passage-pen-tools" role="group" aria-label={label}>
      {(drawing || active?.hasInk) && <button data-feature="practice.erase" type="button"
        aria-label={t(active?.scope === "passage" ? "清除本篇全部笔迹" : "清除本题全部笔迹")}
        disabled={!active?.hasInk} onClick={() => { active?.clear(); penButton.current?.focus({ preventScroll: true }); }}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 6h16M9 6V3h6v3m3 0-1 15H7L6 6m4 4v7m4-7v7" />
        </svg>
      </button>}
      {drawing && <button data-feature="practice.undo" type="button" aria-label={t("撤销上一笔")} disabled={!active?.hasInk} onClick={() => active?.undo()}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="m9 5-5 5 5 5M4 10h10a6 6 0 0 1 0 12" transform="translate(0 -2)" />
        </svg>
      </button>}
      <button data-feature="practice.pen" ref={penButton} type="button" aria-label={label} title={label} aria-pressed={drawing} onClick={() => setPen({ questionId, drawing: !drawing })}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="m14.5 5.5 4 4M3 21l4.5-1 13-13a2.8 2.8 0 0 0-4-4l-13 13L3 21Z" />
        </svg>
      </button>
    </div>}
  </PenContext.Provider>;
}
