import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

function load(file, globals = {}) {
  const exports = {};
  const source = fs.readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  vm.runInNewContext(outputText, { exports, Date, ...globals }, { filename: file });
  return exports;
}

const { jlptCalendar } = load("lib/jlpt-calendar.ts");
const notices = load("lib/jlpt-notices.server.ts");
const { readJlptNotices, resultArticle } = notices;

// All dates and notice fragments below are synthetic test fixtures.
test("December results belong to the previous year's exam throughout January", () => {
  const december = jlptCalendar("2032-12-31");
  const january = jlptCalendar("2033-01-01");
  for (const calendar of [december, january]) {
    assert.equal(calendar.previous.key, "2032-12");
    assert.equal(calendar.resultMonth, "2033-01");
    assert.equal(calendar.showEstimate, true);
    assert.equal(calendar.next.date, "2033-07-03");
    assert.equal(calendar.next.confirmed, false);
  }
  assert.equal(december.next.days, 184);
  assert.equal(january.next.days, 183);
});

test("an unconfirmed result estimate expires at the end of the following month", () => {
  for (const [last, expired] of [["2032-08-31", "2032-09-01"], ["2033-01-31", "2033-02-01"]]) {
    assert.equal(jlptCalendar(last).showEstimate, true);
    assert.equal(jlptCalendar(expired).showEstimate, false);
    assert.equal(jlptCalendar(expired).resultDate, undefined);
  }
});

test("a published exam date overrides the estimate and stays current through exam day", () => {
  const dates = readJlptNotices(['<img alt="試験日：２０３２年７月１１日（日）">']);
  assert.equal(jlptCalendar("2032-07-10", dates).next.days, 1);
  const today = jlptCalendar("2032-07-11", dates);
  assert.deepEqual(structuredClone(today.next), { key: "2032-07", date: "2032-07-11", confirmed: true, days: 0 });
  assert.equal(today.previous.key, "2031-12");
  const tomorrow = jlptCalendar("2032-07-12", dates);
  assert.equal(tomorrow.previous.key, "2032-07");
  assert.equal(tomorrow.next.key, "2032-12");
  assert.equal(tomorrow.resultMonth, "2032-08");
});

test("exam dates require Sunday, a valid date and an exam announcement", () => {
  const { exams } = readJlptNotices([
    "2032年12月12日（日曜日）に日本語能力試験を実施します。",
    "試験実施日：2032年7月10日", "試験日程：2032年7月32日", "申込締切：2032年7月11日",
    "<script>試験日：2032年7月11日</script>",
  ]);
  assert.deepEqual({ ...exams }, { "2032-12": "2032-12-12" });
});

test("online results match the corresponding July or December exam, including Japanese ruby and time", () => {
  const dates = readJlptNotices([
    "2032年第１回日本語能力試験の<ruby>試験結果<rt>しけんけっか</rt></ruby>は、2032年8月23日（月）午前10時（日本時間）から閲覧できます。",
    "2032年12月の合否結果は&nbsp;2033年1月19日 10:00 より閲覧できます。",
  ]);
  assert.deepEqual({ ...dates.results }, { "2032-07": "2032-08-23", "2032-12": "2033-01-19" });
  assert.equal(jlptCalendar("2033-02-01", dates).resultDate, "2033-01-19");
});

test("publication, registration, deadline and unrelated session dates are not result dates", () => {
  const { results } = readJlptNotices([
    "2032年8月10日掲載：2032年7月の試験結果について",
    "2032年7月の試験結果は2032年8月31日まで閲覧できます。",
    "2032年12月試験結果は未定。次回の申込は2033年1月19日から開始。",
    "2031年第2回の試験結果は2033年1月20日から閲覧できます。",
    "2032年7月の試験結果は2032年8月32日より閲覧できます。",
  ]);
  assert.deepEqual({ ...results }, {});
});

test("a later registration notice cannot replace the result date", () => {
  const { results } = readJlptNotices(["2032年7月の試験結果は2032年8月23日より閲覧できます。次回申込期間は2032年8月26日から開始。"]);
  assert.equal(results["2032-07"], "2032-08-23");
});

test("only official result articles yield a constrained site-relative path", () => {
  const path = "topics/2033_01-19.html";
  for (const prefix of ["", "./", "/", "https://www.jlpt.jp/"]) {
    assert.equal(resultArticle(`<a href="${prefix}${path}"><b>試験結果</b>について</a>`), path);
  }
  for (const href of [
    `https://example.invalid/${path}`, `//example.invalid/${path}`, `https://www.jlpt.jp.example.invalid/${path}`,
    "../topics/12.html", "topics/../../12.html", "topics/news.html", "topics/12.html?redirect=1", "topics/12.pdf",
  ]) {
    assert.equal(resultArticle(`<a href="${href}">試験結果</a>`), undefined);
  }
  assert.equal(resultArticle(`<a href="${path}">受験申込</a>`), undefined);
  assert.equal(resultArticle(`<a data-href="${path}">試験結果</a>`), undefined);
});

async function getNotices(fetch) {
  const modules = {
    "@/lib/jlpt-notices.server": notices,
    "next/cache": { cacheLife() {} },
    "next/server": { async connection() {} },
  };
  const { GET } = load("app/api/jlpt/route.ts", {
    require: name => modules[name], fetch, AbortSignal, Response,
  });
  const response = await GET();
  assert.equal(response.status, 200);
  return response.json();
}

test("offline requests fall back to the same unconfirmed calendar as an initial page load", async () => {
  const dates = await getNotices(async () => { throw new Error("offline"); });
  assert.deepEqual(dates, { exams: {}, results: {} });
  assert.deepEqual(jlptCalendar("2032-12-31", dates), jlptCalendar("2032-12-31"));
});

test("a failed homepage request leaves results available without confirming the next exam", async () => {
  const dates = await getNotices(async url => {
    if (url === "https://www.jlpt.jp/guideline/results_online.html") {
      return new Response("2032年7月の試験結果は2032年8月23日から閲覧できます。");
    }
    throw new Error("offline");
  });
  const calendar = jlptCalendar("2032-08-01", dates);
  assert.equal(calendar.resultDate, "2032-08-23");
  assert.equal(calendar.next.confirmed, false);
});

test("an unavailable results page still allows the homepage and linked article to supply dates", async () => {
  const dates = await getNotices(async url => {
    if (url === "https://www.jlpt.jp/") return new Response('試験日：2032年12月12日<a href="/topics/123.html">試験結果</a>');
    if (url === "https://www.jlpt.jp/topics/123.html") return new Response("2032年12月の試験結果は2033年1月19日から閲覧できます。");
    return new Response("2032年7月の試験結果は2032年8月25日から閲覧できます。", { status: 503 });
  });
  assert.deepEqual(dates, { exams: { "2032-12": "2032-12-12" }, results: { "2032-12": "2033-01-19" } });
});
