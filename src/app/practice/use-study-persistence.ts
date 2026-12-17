"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PracticePaper } from "@/data/practice-papers";
import { updateStudyAttempt, type StudyAttempt, type StudyPatch } from "@/lib/study-store";

export function useStudyPersistence(attempt: StudyAttempt, paper: PracticePaper, questionId: string, state: Omit<StudyPatch, "questionIndex">, initialError: string | null = null) {
  const previous = useRef<StudyPatch>(attempt);
  const [error, setError] = useState(initialError);
  const { answers, status, examStage, deadline, examDurationSeconds, examStartedAt, elapsedSeconds, timedOut, fontSize, mobileFontSize, mobilePassageFontSize } = state;
  // The saved position always refers to the question order in the attempt snapshot.
  const questionIndex = attempt.questions.findIndex(question => question.id === questionId);
  const save = useCallback(() => {
    const next = { answers, status, questionIndex, examStage, deadline, examDurationSeconds, examStartedAt, elapsedSeconds, timedOut, fontSize, mobileFontSize, mobilePassageFontSize };
    const old = previous.current;
    const changes = Object.fromEntries(Object.entries(answers).filter(([id, answer]) => answer?.selectedOptionId !== old.answers[id]?.selectedOptionId || answer?.submitted !== old.answers[id]?.submitted));
    if (!Object.keys(changes).length && status === old.status && questionIndex === old.questionIndex && examStage === old.examStage && deadline === old.deadline
      && examDurationSeconds === old.examDurationSeconds && examStartedAt === old.examStartedAt && elapsedSeconds === old.elapsedSeconds && timedOut === old.timedOut
      && fontSize === old.fontSize && mobileFontSize === old.mobileFontSize && mobilePassageFontSize === old.mobilePassageFontSize) return;
    const result = updateStudyAttempt(attempt.id, { ...next, answers: changes }, paper);
    if (result.ok) { previous.current = next; setError(null); }
    else setError(result.error);
  }, [attempt.id, paper, answers, status, questionIndex, examStage, deadline, examDurationSeconds, examStartedAt, elapsedSeconds, timedOut, fontSize, mobileFontSize, mobilePassageFontSize]);
  useEffect(() => { save(); }, [save]);
  useEffect(() => {
    window.addEventListener("pagehide", save);
    return () => window.removeEventListener("pagehide", save);
  }, [save]);
  return error;
}
