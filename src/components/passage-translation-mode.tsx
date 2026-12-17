"use client";

import { useI18n } from "@/lib/i18n";

export default function PassageTranslationMode({ bySentence, onChange }: {
  bySentence: boolean;
  onChange: (bySentence: boolean) => void;
}) {
  const { t } = useI18n();
  return <div role="group" aria-label={t("翻译方式")} className="inline-grid max-w-full grid-cols-2 rounded-xl border border-slate-200 bg-slate-50 p-0.5">
    {([false, true] as const).map(sentence => <button key={String(sentence)} type="button" aria-pressed={bySentence === sentence}
      onClick={() => { if (bySentence !== sentence) onChange(sentence); }}
      className="relative min-h-8 rounded-lg px-2.5 py-1 text-[13px] after:absolute after:inset-x-0 after:-inset-y-1.5 font-semibold leading-tight text-slate-600 hover:bg-indigo-50 hover:text-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 aria-pressed:bg-indigo-600 aria-pressed:text-white aria-pressed:shadow-sm">
      {t(sentence ? "按句翻译" : "按段翻译")}
    </button>)}
  </div>;
}
