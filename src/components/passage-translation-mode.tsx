"use client";

import { useI18n } from "@/lib/i18n";

export default function PassageTranslationMode({ bySentence, onChange }: {
  bySentence: boolean;
  onChange: (bySentence: boolean) => void;
}) {
  const { t } = useI18n();
  return <div role="group" aria-label={t("翻译方式")} className="translation-actions w-fit max-w-full">
    {([false, true] as const).map(sentence => <button data-feature="practice.translateMode" key={String(sentence)} type="button" aria-pressed={bySentence === sentence}
      onClick={() => { if (bySentence !== sentence) onChange(sentence); }}
      className="relative after:absolute after:inset-x-0 after:-inset-y-1.5 hover:text-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500">
      {t(sentence ? "按句翻译" : "按段翻译")}
    </button>)}
  </div>;
}
