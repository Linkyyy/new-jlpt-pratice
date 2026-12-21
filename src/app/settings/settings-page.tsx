"use client";

import Link from "@/components/v11-link";
import type { ReactNode } from "react";
import { useI18n } from "@/lib/i18n";

export default function SettingsPage({ title, subpage = false, children }: { title: string; subpage?: boolean; children: ReactNode }) {
  const { t } = useI18n();
  return <main className="flex-1 bg-slate-50 px-4 py-5 text-slate-900 sm:px-8 sm:py-8">
    <div className="mx-auto max-w-2xl">
      <header className={subpage ? "mb-4" : "lg:mb-4"}>
        {subpage
          ? <Link href="/settings" className="inline-flex min-h-11 items-center text-sm font-semibold text-indigo-600 hover:underline">← {t("设置")}</Link>
          : <Link href="/" className="hidden min-h-11 items-center text-sm font-semibold text-indigo-600 hover:underline lg:inline-flex">{t("← 首页")}</Link>}
        <h1 className={subpage ? "text-2xl font-bold" : "sr-only"}>{t(title)}</h1>
      </header>
      <div className="space-y-4">{children}</div>
    </div>
  </main>;
}
