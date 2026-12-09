import { getBankPeriods, isQuestionType } from "@/data/bank-catalog";
import { loadPracticePaper } from "@/data/imported-papers.server";
import { levels } from "@/data/practice-question";
import { isRandomPeriod, RANDOM_PERIOD } from "@/data/random-practice";
import { checkApiRateLimit } from "@/lib/request-limits";
import { questionOverviewFormat } from "@/app/practice/question-overview-format";

export async function GET(request: Request) {
  const limited = checkApiRateLimit(request, { scope: "practice-overview", limit: 60, windowSeconds: 60 });
  if (limited) return limited;
  const params = new URL(request.url).searchParams;
  const level = levels.find(value => value === params.get("level"));
  const source = params.get("source"), period = params.get("year"), type = params.get("type");
  if ((source !== "original" && source !== "imported") || !level || !period || !isQuestionType(type)
    || !getBankPeriods(source, level).includes(period) && (!isRandomPeriod(period) || period === RANDOM_PERIOD || type === "all")) {
    return Response.json({ error: "未找到这份练习卷" }, { status: 404 });
  }
  const paper = await loadPracticePaper(source, level, period, type);
  return Response.json(questionOverviewFormat(paper));
}
