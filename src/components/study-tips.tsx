import type { ReactNode } from "react";

export default function StudyTips({ label, children }: { label: string; children: ReactNode }) {
  return <>
    <details className="rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs leading-6 text-slate-600 lg:hidden">
      <summary className="cursor-pointer py-2 font-medium text-slate-700">{label}</summary>
      <p className="pb-2">{children}</p>
    </details>
    <p className="hidden text-xs leading-6 text-slate-500 lg:block">{children}</p>
  </>;
}
