"use client";

import type { FormEvent } from "react";
import { useI18n } from "@/lib/i18n";

interface PaginationProps {
  label: string;
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
  className?: string;
  summarySuffix?: string;
}

const buttonClass = "min-h-11 shrink-0 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-indigo-600 hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 disabled:opacity-40";

export default function Pagination({ label, page, pageCount, onPageChange, className = "", summarySuffix }: PaginationProps) {
  const { t } = useI18n();

  function jump(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const target = Number(new FormData(form).get("page"));
    if (!Number.isSafeInteger(target) || target < 1 || target > pageCount) return;
    form.reset();
    if (target !== page) onPageChange(target);
  }

  return (
    <nav aria-label={t(label)} className={`flex flex-wrap items-center gap-3 ${className}`}>
      <div className="flex min-w-0 flex-1 basis-60 items-center justify-between gap-2">
        <button data-feature="list.paginate" type="button" disabled={page <= 1} onClick={() => onPageChange(page - 1)} className={buttonClass}>{t("上一页")}</button>
        <p aria-live="polite" className="text-center text-xs tabular-nums text-slate-500">{t("第 {0} / {1} 页", { 0: page, 1: pageCount })}{summarySuffix && ` · ${summarySuffix}`}</p>
        <button data-feature="list.paginate" type="button" disabled={page >= pageCount} onClick={() => onPageChange(page + 1)} className={buttonClass}>{t("下一页")}</button>
      </div>
      {pageCount >= 5 && <form className="ml-auto flex items-center gap-2" onSubmit={jump}>
        <input name="page" type="number" inputMode="numeric" required min={1} max={pageCount} step={1} aria-label={t("页码")} placeholder={t("页码")} className="min-h-11 w-24 rounded-xl border border-slate-200 bg-white px-2 text-center text-sm tabular-nums text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500" />
        <button data-feature="list.paginate" type="submit" className={buttonClass}>{t("跳转")}</button>
      </form>}
    </nav>
  );
}
