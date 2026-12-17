"use client";

import { useI18n } from "@/lib/i18n";
import { articleGroupKey, isWrittenPassage } from "@/app/practice/article-questions";
import type { ReactNode } from "react";

import QuestionImage from "./question-image";
import type { PracticeQuestion } from "@/data/practice-question";
import RichContent, { richContentText } from "./rich-content";
import ListeningPlayer, { ListeningWorkspace } from "./listening-player";
import PassagePen from "./passage-pen";
import InlinePassageTranslation from "./inline-passage-translation";
import { JapaneseLookupScope } from "./japanese-dictionary";

interface QuestionBodyProps {
  question: PracticeQuestion;
  part?: "all" | "passage" | "question";
  audioGroupId?: string;
  hideAudio?: boolean;
  hideInstruction?: boolean;
  compact?: boolean;
  lookup?: boolean;
  preview?: boolean;
  reviewing?: boolean;
  inlineTranslation?: { questionId: string; enabled: boolean; bySentence: boolean };
  children?: ReactNode;
}

export default function QuestionBody({ question, part = "all", audioGroupId, hideAudio, hideInstruction, compact, inlineTranslation, lookup, preview = false, reviewing = lookup, children }: QuestionBodyProps) {
  const { t } = useI18n();
  const passageText = question.passage;
  const comparableText = (text: string) => (question.richText ? richContentText(text) : text).replace(/\s/gu, "");
  const referencesPassage = part !== "passage" && passageText !== undefined && passageText.trim() !== "" && (
    passageText === question.prompt || comparableText(passageText) === comparableText(question.prompt)
  );
  const placeholder = compact && question.prompt.trim().match(/^请选择第\s*(\d+)\s*题的答案（对应文章(?:或音频)?中的题号）。$/);
  const audioPlaceholder = compact && question.category === "听力" &&
    (placeholder || /^听力第\s*\d+\s*题：请听音频后选择答案。$/.test(question.prompt.trim()));
  const prompt = placeholder && question.category === "语法" ? t("第 {0} 空", { 0: placeholder[1] }) : referencesPassage
    ? question.category === "语法" ? t("请选择文章中{0}的答案。", { 0: question.sourceQuestionNumber != null ? t("第 {0} 空", { 0: question.sourceQuestionNumber }) : t("当前空格") }) : t("请根据上方文章选择答案。")
    : question.prompt;
  const written = isWrittenPassage(question);
  const shared = part === "passage" || part === "all" && written;
  const passageKey = shared && (written || question.passage?.trim() || question.media?.images.length) ? articleGroupKey(question) : null;
  const instruction = question.instruction && <RichContent text={question.instruction} html={question.richText} lang="ja" lookup={lookup && "selection"} inkPart="instruction" className="question-instruction mt-5 rounded-xl border border-indigo-100 bg-indigo-50 p-3 text-indigo-900" />;
  const passageClassName = `question-text question-passage mt-6 ${part === "passage" && question.richText && question.passage ? "whitespace-normal" : "whitespace-pre-line"} rounded-xl bg-slate-50 p-4 sm:p-5`;
  const passageLookup = lookup && (question.category === "阅读" ? true : "selection" as const);
  const translation = inlineTranslation && <InlinePassageTranslation key={inlineTranslation.questionId} {...inlineTranslation} text={question.passage} html={question.richText} lookup={passageLookup} className={passageClassName} />;
  const passage = <>
    {question.passage && (translation || <RichContent text={question.passage} html={question.richText} lang="ja" lookup={passageLookup} inkPart={shared ? undefined : "passage"} className={passageClassName} />)}
    {question.media?.images.map(src => <QuestionImage key={src} reference={src} />)}
    {!question.passage && translation}
  </>;
  const materials = part !== "question" && <>
    {!hideInstruction && instruction}
    {passageKey && !preview ? <PassagePen key={passageKey} contentKey={passageKey}>{passage}</PassagePen> : passage}
    {!hideAudio && question.media?.audio && <ListeningPlayer reference={question.media.audio} questionId={audioGroupId ?? question.id} />}
  </>;
  const content = <>
    {!shared && materials}
    {!audioPlaceholder && <RichContent text={prompt} html={question.richText && !referencesPassage} lang={referencesPassage ? undefined : "ja"} lookup={lookup && !referencesPassage} inkPart={referencesPassage ? "passage-reference" : "prompt"} className="question-prompt question-text mt-4 sm:mt-7 whitespace-pre-line" />}
    {question.media?.questionImages?.map(src => <QuestionImage key={src} reference={src} />)}
    {children}
  </>;
  const body = part === "passage" ? materials : <>
    {shared && materials}
    {preview ? content : <PassagePen key={question.id} contentKey={question.id} scope="question">{content}</PassagePen>}
  </>;
  return <JapaneseLookupScope question={question} enabled={lookup}>{part === "all" && question.category === "听力"
    ? <ListeningWorkspace question={question} reviewing={Boolean(reviewing)}>{body}</ListeningWorkspace>
    : body}</JapaneseLookupScope>;
}
