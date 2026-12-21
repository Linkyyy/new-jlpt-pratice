"use client";

import { useI18n } from "@/lib/i18n";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

const desktop = "(min-width: 1024px)";

function showInline(element: HTMLDialogElement) {
  const previousFocus = document.activeElement;
  const previousScroll = { left: window.scrollX, top: window.scrollY };
  if (element.open) element.close();
  element.show();
  if (previousFocus instanceof HTMLElement && previousFocus !== document.body && previousFocus.getClientRects().length > 0) previousFocus.focus({ preventScroll: true });
  else if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  window.scrollTo(previousScroll);
}

function revealCurrentQuestion(dialog: HTMLDialogElement, onlyIfHidden = false) {
  const current = dialog.querySelector('nav[data-question-overview] button[aria-current="step"]');
  if (!current || dialog.scrollHeight <= dialog.clientHeight) return;

  // Center below the sticky header without moving the page or changing keyboard focus.
  const panel = dialog.getBoundingClientRect();
  const summary = dialog.querySelector("[data-overview-summary]");
  const lastSticky = summary && getComputedStyle(summary).position === "sticky"
    ? summary : dialog.querySelector(".panel-heading");
  const visibleTop = lastSticky?.getBoundingClientRect().bottom ?? panel.top;
  const question = current.getBoundingClientRect();
  if (onlyIfHidden && question.top >= visibleTop + 2 && question.bottom <= panel.bottom - 2) return;
  dialog.scrollTop += (question.top + question.bottom - visibleTop - panel.bottom) / 2;
}

/** Share the sidebar controls with the modal version of the panel. */
export default function ResponsivePanel({ title, trigger, children, className = "", headerAction, overviewLabel, overviewIndex }: { title: string; trigger?: ReactNode; children: ReactNode; className?: string; headerAction?: ReactNode; overviewLabel?: string; overviewIndex?: number }) {
  const { t } = useI18n();
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const modalTrigger = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const media = window.matchMedia(desktop);
    function sync() {
      const element = dialog.current;
      if (!element) return;
      setExpanded(false);
      if (media.matches) {
        showInline(element);
        if (element.querySelector("[data-overview-summary]")) revealCurrentQuestion(element, true);
      } else if (element.open) element.close();
    }
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  // An inline sheet stays open across keyboard, direct and sequential navigation.
  // Keep the selected cell in view without scrolling the question itself.
  useEffect(() => {
    const element = dialog.current;
    if (overviewIndex === undefined || !element?.open) return;
    revealCurrentQuestion(element, true);
  }, [overviewIndex, expanded]);

  function openModal(triggerButton: HTMLButtonElement) {
    const element = dialog.current;
    if (!element || element.matches(":modal")) return;
    modalTrigger.current = triggerButton;
    if (element.open) element.close();
    element.showModal();
    revealCurrentQuestion(element, overviewIndex !== undefined);
    setExpanded(true);
  }

  return (
    <aside className={`responsive-panel ${className}`}>
      <button type="button" aria-haspopup="dialog" aria-controls={id} aria-expanded={expanded} onClick={event => openModal(event.currentTarget)} className="panel-trigger">{trigger ?? title} <span aria-hidden="true">☰</span></button>
      <dialog ref={dialog} id={id} aria-labelledby={`${id}-title`} className="mobile-drawer panel-dialog" onClose={event => {
        const element = event.currentTarget;
        if (element.open) return;
        const active = document.activeElement;
        const returnFocus = active === document.body || element.contains(active);
        setExpanded(false);
        if (window.matchMedia(desktop).matches) showInline(element);
        if (returnFocus) modalTrigger.current?.focus({ preventScroll: true });
        modalTrigger.current = null;
      }} onClick={event => {
        const element = event.currentTarget;
        if (event.target !== element || !element.matches(":modal")) return;
        const rect = element.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) element.close();
      }}>
        <div className="panel-inner" onClick={event => {
          if (event.target instanceof Element && event.target.closest('nav[data-question-overview] button') && dialog.current?.matches(":modal")) dialog.current.close();
        }}>
          <div className="panel-heading">
            <h2 id={`${id}-title`} className="font-bold text-slate-900">{title}</h2>
            <div className="panel-heading-actions">
              {overviewLabel && <button type="button" aria-haspopup="dialog" aria-controls={id} aria-expanded={expanded} aria-label={overviewLabel} onClick={event => openModal(event.currentTarget)} className="panel-overview hidden min-h-11 items-center whitespace-nowrap rounded-lg border border-slate-200 px-2 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 lg:inline-flex">{t("一览")}</button>}
              {headerAction}
              <button type="button" aria-label={t("关闭{0}", { 0: title })} onClick={() => dialog.current?.close()} className="panel-close">✕</button>
            </div>
          </div>
          {children}
        </div>
      </dialog>
    </aside>
  );
}
