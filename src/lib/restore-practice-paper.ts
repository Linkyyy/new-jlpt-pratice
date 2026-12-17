import type { PracticeMode } from "@/data/practice-modes";
import type { PracticePaper } from "@/data/practice-papers";
import type { PracticeQuestion } from "@/data/practice-question";
import type { StudyAttempt, StudyQuestion } from "./study-store";

function matchesQuestions(saved: readonly StudyQuestion[], questions: readonly PracticeQuestion[], allowNewListeningKeys = false): boolean {
  return saved.length === questions.length && saved.every((question, index) => {
    const next = questions[index];
    return question.id === next.id && question.category === next.category && question.level === next.level
      && (question.correctOptionId === next.correctOptionId || allowNewListeningKeys && question.category === "听力" && question.correctOptionId === null)
      && question.optionIds.join() === next.options.map(option => option.id).join();
  });
}

/** Restore complete snapshots from before listening and remote reading images were added. */
export function restorePracticePaper(paper: PracticePaper, attempt: StudyAttempt, mode: PracticeMode): PracticePaper | null {
  if (attempt.paperId !== paper.id || attempt.mode !== mode || attempt.source !== (paper.source ?? "original")
    || attempt.year !== paper.year || attempt.level !== paper.level
    || paper.source !== "favorites" && !paper.id.endsWith(`-${attempt.type}`)) return null;
  if (matchesQuestions(attempt.questions, paper.questions)) return paper;

  // These two three-choice sections used to include a fourth placeholder.
  // Preserve the exact option list of existing attempts, including a possible D answer.
  const originalQuestions = paper.questions.map((question, index) => {
    if (question.category !== "听力" || question.options.length !== 3
      || attempt.questions[index]?.optionIds.join() !== "A,B,C,D"
      || !/^audio\/(?:201107n2\/(?:1[7-9]|2[0-7])|202407n3\/1[6-9])\.mp3$/.test(question.media?.audio ?? "")) return question;
    return { ...question, options: [...question.options, { id: "D" as const, label: "4", text: "4" }] };
  });

  // A missing key in an old attempt only freezes grading for answers already
  // submitted. Drafts and unanswered questions use the current key on submission.
  if (matchesQuestions(attempt.questions, originalQuestions, true)) {
    const questions = originalQuestions.map((question, index) => {
      const locked = attempt.status === "completed" || attempt.answers[question.id]?.submitted;
      if (locked && attempt.questions[index].correctOptionId === null && question.correctOptionId !== null) {
        return { ...question, reviewOptionId: question.correctOptionId, correctOptionId: null };
      }
      return question;
    });
    return { ...paper, questions };
  }

  if (paper.source === "favorites" || attempt.source === "favorites" || attempt.questions.length === 0) return null;

  const beforeReadingImages = paper.questions.filter(question => !(question.category === "阅读" && question.media?.images.some(image => image.startsWith("pic/"))));
  if ((attempt.type === "all" || attempt.type === "reading") && beforeReadingImages.length < paper.questions.length
    && matchesQuestions(attempt.questions, beforeReadingImages)) return { ...paper, questions: beforeReadingImages, typeLabel: attempt.typeLabel };

  if (!paper.id.endsWith("-all") || attempt.type !== "all" || attempt.questions.some(question => question.category === "听力")
    || !paper.questions.some(question => question.category === "听力")) return null;

  const writtenQuestions = paper.questions.filter(question => question.category !== "听力");
  if (matchesQuestions(attempt.questions, writtenQuestions)) return { ...paper, questions: writtenQuestions, typeLabel: attempt.typeLabel };

  const beforeListeningAndImages = beforeReadingImages.filter(question => question.category !== "听力");
  return matchesQuestions(attempt.questions, beforeListeningAndImages)
    ? { ...paper, questions: beforeListeningAndImages, typeLabel: attempt.typeLabel }
    : null;
}
