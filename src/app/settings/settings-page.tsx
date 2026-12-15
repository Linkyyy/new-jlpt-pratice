"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useI18n } from "@/lib/i18n";

export default function SettingsPage({ title, subpage = false, headerAction, children }: { title: string; subpage?: boolean; headerAction?: ReactNode; children: ReactNode }) {
  const { t } = useI18n();
  return <main className="flex-1 bg-slate-50 px-4 py-5 text-slate-900 sm:px-8 sm:py-8">
    <div className="mx-auto max-w-2xl space-y-4">
      <header>
        {subpage
          ? <Link href="/settings" className="inline-flex min-h-11 items-center text-sm font-semibold text-indigo-600 hover:underline">← {t("设置")}</Link>
          : <Link href="/" className="hidden min-h-11 items-center text-sm font-semibold text-indigo-600 hover:underline lg:inline-flex">{t("← 首页")}</Link>}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">{t(title)}</h1>
          {headerAction}
        </div>
      </header>
      <div className="space-y-4">{children}</div>
    </div>
  </main>;
}
