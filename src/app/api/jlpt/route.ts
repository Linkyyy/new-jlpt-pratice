import { cacheLife } from "next/cache";
import { connection } from "next/server";
import { readJlptNotices, resultArticle } from "@/lib/jlpt-notices.server";

async function officialPage(path: string) {
  try {
    const response = await fetch(`https://www.jlpt.jp/${path}`, {
      signal: AbortSignal.timeout(3500), redirect: "error",
    });
    return response.ok ? await response.text() : "";
  } catch {
    // Each unavailable page falls back independently to clearly marked estimates.
    return "";
  }
}

async function notices() {
  "use cache";
  cacheLife("hours");
  const [home, results] = await Promise.all([officialPage(""), officialPage("guideline/results_online.html")]);
  const article = resultArticle(home);
  return readJlptNotices([home, results, article ? await officialPage(article) : ""]);
}

export async function GET() {
  await connection();
  return Response.json(await notices(), { headers: { "Cache-Control": "public, max-age=600" } });
}
