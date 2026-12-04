import { correctOptionText, plainQuestionText } from "./grammar-answers";
import { passageSentences } from "./passage-sentences";
import type { PassageTranslation, PassageTranslationReview, TranslatedSentence } from "./passage-translation";
import type { PracticeQuestion } from "./practice-question";

const bracketBlank = /[（(]\s*(?:([0-9０-９]+)\s*(?:[-－]?\s*([a-zａ-ｚ]))?|([①-⑳]))?\s*[）)]/giu;
const readingPromptBlank = /[（(]\s*([①-⑳]?)\s*[）)]\s*」?\s*に入[るれ]/u;
const endNumber = /[0-9０-９]+(?=\s*[。！？])/gu;
const originalMarker = new RegExp(`${bracketBlank.source}|(${endNumber.source})`, "giu");
const optionPart = /(?:^|[\s/／]+)([a-zａ-ｚ])(?=[^a-zａ-ｚ]|$)\s*[:：]?\s*/giu;
const numberKey = (text: string) => String(Number(text.normalize("NFKC")));
const partKey = (text: string) => text.normalize("NFKC").toLowerCase();
const blankKey = (number?: string, part?: string, circled?: string) => number
  ? numberKey(number) + (part ? `-${partKey(part)}` : "") : circled ?? "";

function blankKeys(text: string) {
  return [...text.matchAll(bracketBlank)].map(match => blankKey(match[1], match[2], match[3]));
}

export function hasReadingBlank(passage: PassageTranslation): boolean {
  return passage.paragraphs.some(entry => blankKeys(entry.original).some(key => !/^\d/u.test(key)));
}

function optionParts(text: string) {
  const parts = [...text.matchAll(optionPart)];
  return new Map(parts.map((part, index) => [partKey(part[1]), text.slice(part.index + part[0].length, parts[index + 1]?.index).trim()]));
}

function getBlankAnswers(originals: readonly string[], translations: ReadonlySet<string>, questions: readonly PracticeQuestion[]) {
  const byNumber = new Map<string, string[]>();
  for (const key of new Set([...originals, ...translations])) {
    const number = key.split("-")[0];
    const siblings = byNumber.get(number);
    if (siblings) siblings.push(key);
    else byNumber.set(number, [key]);
  }

  const answers = new Map<string, string>();
  for (const question of questions) {
    if (question.category !== "语法" && question.category !== "阅读") continue;
    const prompt = plainQuestionText(question.prompt, question.richText);
    const answer = correctOptionText(question);
    if (!answer) continue;
    if (question.category === "阅读") {
      const label = prompt.match(readingPromptBlank)?.[1];
      if (label !== undefined && originals.filter(key => key === label).length === 1) answers.set(label, answer);
      continue;
    }
    // Some N3 papers store a cumulative question number and show the printed blank in the prompt.
    const printed = prompt.match(/^[（(]\s*([0-9０-９]+)\s*[）)]$/u)?.[1];
    const number = printed ? numberKey(printed) : String(question.sourceQuestionNumber);
    const blanks = byNumber.get(number);
    if (!blanks?.length) continue;
    if (blanks.length === 1 && blanks[0] === number) {
      answers.set(number, answer);
      continue;
    }
    const parts = optionParts(answer);
    const values = blanks.map(key => parts.get(key.split("-")[1]));
    if (values.every((value): value is string => Boolean(value))) {
      blanks.forEach((key, index) => answers.set(key, values[index]));
    }
  }
  return answers;
}

function translatedAnswer(key: string, answer: string) {
  return `（${key ? `${key}：` : ""}${answer}）`;
}

export function reviewPassageTranslation(passage: PassageTranslation, questions: readonly PracticeQuestion[] = []): PassageTranslationReview {
  const sentences = passageSentences(passage);
  if (!questions.length) return { ...passage, sentences };

  const original = passage.paragraphs.map(entry => entry.original).join("\n");
  const originals = blankKeys(original);
  const translatedKeys = new Set(passage.paragraphs.flatMap(entry => blankKeys(entry.translation)));
  const answers = getBlankAnswers(originals, translatedKeys, questions);
  if (!answers.size) return { ...passage, sentences };

  // A few source passages print a bare number at the end of the sentence. The
  // paired Chinese text supplies the blank marker, and the number is unique there.
  const endings = [...original.matchAll(endNumber)].map(match => numberKey(match[0]));
  const bareKeys = new Set(endings.filter((key, index) =>
    answers.has(key) && !originals.includes(key) && index === endings.indexOf(key) && index === endings.lastIndexOf(key)));

  function fill(entry: TranslatedSentence): TranslatedSentence {
    const completedOriginal = entry.original.replace(originalMarker, (match, number: string | undefined, part: string | undefined,
      circled: string | undefined, bare: string | undefined, offset: number) => {
      const key = bare ? numberKey(bare) : blankKey(number, part, circled);
      const answer = (!bare || bareKeys.has(key)) ? answers.get(key) : undefined;
      if (!answer) return match;
      return entry.original.slice(offset + match.length).trimStart() ? answer.replace(/。$/u, "") : answer;
    });
    const missingAnswers = blankKeys(entry.original).flatMap(key => {
      const answer = answers.get(key);
      return answer && !translatedKeys.has(key) ? [translatedAnswer(key, answer)] : [];
    });
    const translation = entry.translation.replace(bracketBlank, (match, number: string | undefined, part?: string, circled?: string) => {
      const key = blankKey(number, part, circled);
      const answer = answers.get(key);
      return answer ? translatedAnswer(key, answer) : match;
    }) + missingAnswers.join("");
    return completedOriginal === entry.original ? { ...entry, translation } : { ...entry, translation, completedOriginal };
  }

  return { ...passage, paragraphs: passage.paragraphs.map(fill), sentences: sentences.map(fill) };
}
