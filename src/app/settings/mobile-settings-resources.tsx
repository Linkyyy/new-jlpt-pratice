"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { BankHelp, ToolLinks } from "@/components/home-resources";
import { useI18n } from "@/lib/i18n";

function ResourceDialog({ title, children }: { title: string; children: ReactNode }) {
  const { t } = useI18n();
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)");
    function closeOnDesktop() { if (desktop.matches) dialog.current?.close(); }
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  return <>
    <button type="button" data-feature={title === "说明与帮助" ? "tools.help" : "tools.tools"} aria-haspopup="dialog" aria-controls={id} onClick={() => dialog.current?.showModal()}
      className="flex min-h-12 w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm font-semibold text-indigo-600 hover:bg-indigo-50">
      {t(title)} <span aria-hidden="true">›</span>
    </button>
    <dialog ref={dialog} id={id} className="mobile-drawer panel-dialog" aria-labelledby={`${id}-title`}>
      <div className="panel-inner">
        <header className="panel-heading">
          <h2 id={`${id}-title`} className="text-lg font-bold">{t(title)}</h2>
          <button type="button" autoFocus aria-label={t("关闭")} className="panel-close" onClick={() => dialog.current?.close()}>×</button>
        </header>
        {children}
      </div>
    </dialog>
  </>;
}

export default function MobileSettingsResources() {
  return <section className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white p-2 lg:hidden">
    <div><ResourceDialog title="说明与帮助"><BankHelp /></ResourceDialog></div>
    <div><ResourceDialog title="更多的工具"><ToolLinks /></ResourceDialog></div>
  </section>;
}
