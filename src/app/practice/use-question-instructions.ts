"use client";

import { useMemo, useState } from "react";
import type { PracticePaper } from "@/data/practice-papers";
import type { PracticeQuestion } from "@/data/practice-question";
import { firstInstructionIds } from "./question-overview-format";

export function useQuestionInstructions(paper: PracticePaper, question: PracticeQuestion, mobile: boolean) {
  const first = useMemo(() => mobile ? firstInstructionIds(paper) : undefined, [mobile, paper]);
  const [choice, setChoice] = useState<{ id: string; open: boolean }>();
  // Reset just the disclosure, without remounting a shared player or reading pane.
  if (choice && choice.id !== question.id) setChoice(undefined);
  if (!first || !question.instruction?.trim()) return;
  const open = choice?.open ?? first.has(question.id);
  return { open, onToggle: () => setChoice({ id: question.id, open: !open }) };
}
