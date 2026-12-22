"use client";

import { useI18n } from "@/lib/i18n";
import { completedGrammarSentence } from "@/data/grammar-answers";
import { passageTranslationLocation } from "@/data/passage-translation";
import type { PracticeQuestion } from "@/data/practice-question";
import { JapaneseDictionaryHint } from "@/components/japanese-dictionary";
import { useInlineListening } from "@/components/listening-player";
import PassageTranslationButton from "@/components/passage-translation";
import RichContent from "@/components/rich-content";

export default function QuestionExplanation({ question, showTranslation = true, lookup = true }: { question: PracticeQuestion; showTranslation?: boolean; lookup?: boolean }) {
  const { t } = useI18n();
  const hasTranscript = useInlineListening() === "ready";
  const { orderedSentence, explanation, richText } = question;
  const sentence = orderedSentence?.original ?? completedGrammarSentence(question);

  return <>
    {sentence && <dl className="mt-3 space-y-2 rounded-lg border border-slate-200 bg-white p-3 sm:p-4">
      <div>
        <dt className="text-xs font-semibold text-slate-500">{t("完整句子")}</dt>
        <dd><RichContent text={sentence} lang="ja" lookup={lookup && "selection"} inkPart={orderedSentence ? "ordered-sentence" : "completed-sentence"} className="question-text mt-1 whitespace-pre-line" /></dd>
      </div>
      {orderedSentence && <div>
        <dt className="text-xs font-semibold text-slate-500">{t("中文参考译文")}</dt>
        <dd><RichContent text={orderedSentence.translation} lang="zh-CN" inkPart="ordered-sentence-translation" className="question-text mt-1 whitespace-pre-line text-slate-700" /></dd>
      </div>}
    </dl>}
    {lookup && !hasTranscript && <JapaneseDictionaryHint />}
    {showTranslation && <PassageTranslationButton questionId={question.id} segmentOriginal={question.category === "阅读"} />}
    {explanation.map((paragraph, index) => {
      // The N4/N5 index pairs the bank's own translation with the original text.
      // Keep the raw translation as a fallback for passages without an index.
      if ((question.level === "N4" || question.level === "N5") && paragraph.startsWith("<p><strong>文章译文</strong></p>")
        && passageTranslationLocation(question.id)) return null;
      const content = <RichContent key={index} text={paragraph} html={richText} lookup={lookup && "selection"}
        inkPart={`explanation-${index}`} className="question-text mt-2 text-slate-700" />;
      if (!hasTranscript || !paragraph.startsWith("<p>听力原文</p>")) return content;
      // The bank's own transcript can contain lines missing from the automatic captions.
      return <details key={`${question.id}-${index}`} className="mt-2">
        <summary data-feature="practice.explanation" className="cursor-pointer py-2 text-sm font-semibold text-indigo-700">
          {t(paragraph.includes("<p>听力译文</p>") ? "查看题库原文与译文" : "查看题库原文")}
        </summary>
        {content}
      </details>;
    })}
  </>;
}
