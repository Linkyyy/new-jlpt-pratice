"use client";

import { useEffect, useState } from "react";
import { correctOptionText } from "@/data/grammar-answers";
import { useI18n } from "@/lib/i18n";
import type { StudyAttempt } from "@/lib/study-store";
import type { articleGroup } from "./article-questions";

interface ListeningFeedbackProps {
  group: ReturnType<typeof articleGroup>;
  answers: StudyAttempt["answers"];
  inline?: boolean;
}

export default function ListeningFeedback({ group, answers, inline = false }: ListeningFeedbackProps) {
  const { t } = useI18n();
  // The parent keys this component by question. Never announce restored or revisited submissions.
  const [pending] = useState(() => group.filter(({ item }) => !answers[item.id]?.submitted));
  const [dismissed, setDismissed] = useState(false);
  const visible = !dismissed && pending.length > 0 && pending.every(({ item }) => answers[item.id]?.submitted);

  useEffect(() => {
    // Inline feedback stays above the transcript until dismissed. It should
    // not shift the text while someone is reading in sync with the audio.
    if (!visible || inline) return;
    const timer = window.setTimeout(() => setDismissed(true), 5000);
    return () => window.clearTimeout(timer);
  }, [visible, inline]);

  return (
    <div tabIndex={inline && visible ? -1 : undefined} data-pen-control={inline || undefined}
      className={visible ? inline ? "jl-listening-result" : "listening-feedback pointer-events-none fixed inset-x-3 bottom-[var(--answer-card-height,0px)] mb-14 lg:mb-4 z-20 mx-auto flex w-fit max-w-[min(22rem,calc(100%-1.5rem))] items-center gap-2 rounded-2xl border border-slate-200 bg-white py-2 pr-1 pl-3 text-sm text-slate-900 shadow-lg" : "sr-only"}>
      <div role="status" aria-live="polite" aria-atomic="true" className="min-w-0 space-y-2">
        {visible && pending.map(({ item, index }) => {
          const correct = answers[item.id]?.selectedOptionId === item.correctOptionId;
          const optionIndex = item.options.findIndex(option => option.id === item.correctOptionId);
          const option = item.options[optionIndex];
          const text = correctOptionText(item);
          return (
            <div key={item.id} className="listening-feedback-row">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold">
                {group.length > 1 && <span className="text-slate-600">#{index + 1}</span>}
                {option ? <>
                  <span className={correct ? "text-emerald-700" : "text-rose-700"}>
                    <span aria-hidden="true">{correct ? "✓ " : "✕ "}</span>{t(correct ? "回答正确" : "回答错误")}
                  </span>
                  <span>{t("正确答案：")}{option.label ?? optionIndex + 1}</span>
                </> : <span>{t(item.reviewOptionId ? "未计分" : "参考答案待补充")}</span>}
              </div>
              {text && !/^\d+$/u.test(text.normalize("NFKC")) && <p lang="ja" className="mt-0.5 truncate text-slate-600">{text}</p>}
            </div>
          );
        })}
      </div>
      {visible && <button type="button" aria-label={t("关闭提示")} onClick={() => setDismissed(true)}
        className="pointer-events-auto grid size-11 shrink-0 place-items-center rounded-full text-xl text-slate-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-600">
        <span aria-hidden="true">×</span>
      </button>}
    </div>
  );
}
