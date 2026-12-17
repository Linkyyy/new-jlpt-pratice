"use client";

import { useI18n } from "@/lib/i18n";

import { useId, type ReactNode } from "react";

export default function FloatingSettings({ title = "练习设置", hideTitle, children, icon, trigger, triggerClassName }: {
  title?: string;
  hideTitle?: boolean;
  children: ReactNode;
  icon?: ReactNode;
  trigger?: ReactNode;
  triggerClassName?: string;
}) {
  const { t } = useI18n();
  const id = useId();
  return (
    <div className="floating-settings">
      <button type="button" popoverTarget={id} aria-haspopup="dialog" aria-controls={id} aria-label={title} title={title} className={triggerClassName ?? "settings-toggle"}>
        {trigger ?? icon ?? <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><path d="M4 7h16M4 17h16" /><circle cx="9" cy="7" r="3" fill="var(--surface)" /><circle cx="15" cy="17" r="3" fill="var(--surface)" /></svg>}
      </button>
      <section id={id} popover="auto" role="dialog" aria-labelledby={`${id}-title`} className="floating-settings-window mobile-drawer">
        <div className={hideTitle ? "absolute top-1 right-3" : "floating-settings-heading"}>
          <h2 id={`${id}-title`} className={hideTitle ? "sr-only" : "text-lg font-bold"}>{title}</h2>
          <button type="button" popoverTarget={id} popoverTargetAction="hide" aria-label={t("隐藏{0}", { 0: title })}
            className={hideTitle ? "grid size-11 place-items-center rounded-full text-slate-500 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-600" : "settings-toggle"}>✕</button>
        </div>
        {children}
      </section>
    </div>
  );
}
