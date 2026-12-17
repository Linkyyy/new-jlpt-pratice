import type { PracticeQuestion } from "@/data/practice-question";
import FavoriteButton from "./favorite-button";
import InstructionToggle, { type InstructionControl } from "./instruction-toggle";
import QuestionFeedback from "./question-feedback";

export default function QuestionActions({ questionId, question, instructions }: {
  questionId: string;
  question?: PracticeQuestion;
  instructions?: InstructionControl;
}) {
  return <div className="question-actions flex shrink-0 items-center gap-1">
    {instructions && <InstructionToggle iconOnly {...instructions} />}
    {question && <QuestionFeedback question={question} />}
    <FavoriteButton questionId={questionId} />
  </div>;
}
