import { richContentText } from "@/components/rich-content";
import type { PracticeQuestion } from "./practice-question";

const blank = /[（(]\s*[）)]|\[\s*\]|［\s*］|[_＿]{2,}/gu;

export function plainQuestionText(text: string, html?: boolean): string {
  return (html ? richContentText(text.replace(/<br\s*\/?\s*>|<\/(?:p|div)\s*>/gi, "\n")) : text).trim();
}

export function correctOptionText(question: PracticeQuestion): string | undefined {
  const option = question.options.find(item => item.id === question.correctOptionId);
  return option ? plainQuestionText(option.text, question.richText) || undefined : undefined;
}

export function completedGrammarSentence(question: PracticeQuestion): string | undefined {
  if (question.category !== "语法" || question.passage?.trim() || question.media?.images.length) return;
  const prompt = plainQuestionText(question.prompt, question.richText);
  if (/[★☆]/u.test(prompt)) return;
  const slots = [...prompt.matchAll(blank)].length;
  const answer = correctOptionText(question);
  if (!slots || !answer) return;
  const parts = slots === 1 ? [answer] : answer.split(/[\/／]/u).map(part => part.trim());
  if (parts.length !== slots || parts.some(part => !part)) return;
  let index = 0;
  return prompt.replace(blank, () => parts[index++]);
}
