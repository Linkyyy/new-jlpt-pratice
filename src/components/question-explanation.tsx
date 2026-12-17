"use client";

import { useI18n } from "@/lib/i18n";
import { completedGrammarSentence } from "@/data/grammar-answers";
import type { PracticeQuestion } from "@/data/practice-question";
import { JapaneseDictionaryHint } from "@/components/japanese-dictionary";
import IntensiveListening from "@/components/intensive-listening";
import PassageTranslationButton from "@/components/passage-translation";
import RichContent from "@/components/rich-content";

export default function QuestionExplanation({ question, showTranslation = true }: { question: PracticeQuestion; showTranslation?: boolean }) {
  const { t } = useI18n();
  const { orderedSentence, explanation, richText } = question;
  const sentence = orderedSentence?.original ?? completedGrammarSentence(question);

  return <>
    {sentence && <dl className="mt-3 space-y-2 rounded-lg border border-slate-200 bg-white p-3 sm:p-4">
      <div>
        <dt className="text-xs font-semibold text-slate-500">{t("完整句子")}</dt>
        <dd><RichContent text={sentence} lang="ja" lookup="selection" inkPart={orderedSentence ? "ordered-sentence" : "completed-sentence"} className="question-text mt-1 whitespace-pre-line" /></dd>
      </div>
      {orderedSentence && <div>
        <dt className="text-xs font-semibold text-slate-500">{t("中文参考译文")}</dt>
        <dd><RichContent text={orderedSentence.translation} lang="zh-CN" inkPart="ordered-sentence-translation" className="question-text mt-1 whitespace-pre-line text-slate-700" /></dd>
      </div>}
    </dl>}
    {question.category === "听力" && <IntensiveListening question={question} />}
    <JapaneseDictionaryHint />
    {showTranslation && <PassageTranslationButton questionId={question.id} segmentOriginal={question.category === "阅读"} />}
    {explanation.map((paragraph, index) => <RichContent key={index} text={paragraph} html={richText} lookup="selection" inkPart={`explanation-${index}`} className="question-text mt-2 text-slate-700" />)}
  </>;
}
