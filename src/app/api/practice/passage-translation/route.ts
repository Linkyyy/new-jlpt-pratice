import { loadFavoriteQuestions } from "@/data/imported-papers.server";
import { hasReadingBlank, reviewPassageTranslation } from "@/data/passage-answers";
import { passageTranslationLocation, passageTranslationQuestionIds, type PassageTranslation } from "@/data/passage-translation";
import n1Passages from "@/data/passage-translations/n1.zh.json";
import n2Passages from "@/data/passage-translations/n2.zh.json";
import n3Passages from "@/data/passage-translations/n3.zh.json";

const passages: Record<"N1" | "N2" | "N3", readonly PassageTranslation[]> = { N1: n1Passages, N2: n2Passages, N3: n3Passages };

export async function GET(request: Request) {
  const questionId = new URL(request.url).searchParams.get("id");
  const location = questionId ? passageTranslationLocation(questionId) : undefined;
  const passage = location && passages[location.level][location.position];
  if (!location || !passage) return new Response(null, { status: 404 });
  const section = questionId?.split(":")[3];
  const hasBlanks = section === "2" || section === "3" && hasReadingBlank(passage);
  const questions = hasBlanks ? await loadFavoriteQuestions(passageTranslationQuestionIds(location)) : [];
  return Response.json(reviewPassageTranslation(passage, questions.map(({ question }) => question)));
}
