import { cacheLife } from "next/cache";
import { connection } from "next/server";
import { readJlptNotices, readRegistration, registrationArticle, resultArticle } from "@/lib/jlpt-notices.server";

async function officialPage(url: string) {
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(3500), redirect: "error",
    });
    return response.ok ? await response.text() : "";
  } catch {
    // Missing pages must never cause an estimated registration period to be announced.
    return "";
  }
}

async function registration(region: "CN" | "JP") {
  const home = await officialPage(region === "JP" ? "https://info.jees-jlpt.jp/" : "https://jlpt-main.neea.cn/");
  const published = readRegistration(home, region);
  if (published) return published;
  const article = registrationArticle(home, region);
  const fallback = region === "JP" ? "https://info.jees-jlpt.jp/application/" : "https://jlpt.neea.cn/";
  return readRegistration(await officialPage(article ?? fallback), region);
}

async function examNotices() {
  const site = "https://www.jlpt.jp/";
  const [home, results] = await Promise.all([officialPage(site), officialPage(site + "guideline/results_online.html")]);
  const article = resultArticle(home);
  return readJlptNotices([home, results, article ? await officialPage(site + article) : ""]);
}

async function notices() {
  "use cache";
  cacheLife("hours");
  const [dates, cn, jp] = await Promise.all([examNotices(), registration("CN"), registration("JP")]);
  const registrations = [cn, jp].filter(item => item !== undefined);
  return registrations.length ? { ...dates, registrations } : dates;
}

export async function GET() {
  await connection();
  return Response.json(await notices(), { headers: { "Cache-Control": "public, max-age=600" } });
}
