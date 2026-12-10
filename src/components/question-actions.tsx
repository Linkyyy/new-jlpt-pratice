import type { PracticeQuestion } from "@/data/practice-question";
import FavoriteButton from "./favorite-button";
import QuestionFeedback from "./question-feedback";

export default function QuestionActions({ questionId, question }: { questionId: string; question?: PracticeQuestion }) {
  return <div className="flex shrink-0 items-center gap-1">
    {question && <QuestionFeedback question={question} />}
    <FavoriteButton questionId={questionId} />
  </div>;
}
