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

const { activeRegistrations, jlptCalendar } = load("lib/jlpt-calendar.ts");
const notices = load("lib/jlpt-notices.server.ts");
const { readJlptNotices, readRegistration, resultArticle } = notices;

// All dates and notice fragments below are synthetic test fixtures.
test("tips run from one calendar month before the exam through the preceding day", () => {
  const notices = { exams: { "2032-07": "2032-07-11", "2032-12": "2032-12-12" }, results: {} };
  for (const [before, start, last, exam, after] of [
    ["06-10", "06-11", "07-10", "07-11", "07-12"],
    ["11-11", "11-12", "12-11", "12-12", "12-13"],
  ]) {
    const visible = day => jlptCalendar("2032-" + day, notices).showTip;
    assert.deepEqual([before, start, last, exam, after].map(visible), [false, true, true, false, false]);
  }
  assert.equal(jlptCalendar("2032-06-04").showTip, true);
  assert.equal(jlptCalendar("2032-12-31").showTip, false);
});

const japan = { region: "JP", session: "2027-07", start: "2027-03-17T10:00", end: "2027-04-07T17:00" };
const china = { region: "CN", session: "2027-07", start: "2027-03-18T14:00", end: "2027-03-26T14:00" };

test("Japanese registration dates retain the local morning and afternoon times across months", () => {
  const html = "受験申込受付期間：2027年3月17日（水）午前10時～4月7日（水）午後5時まで";
  assert.deepEqual(structuredClone(readRegistration(html, "JP")), japan);
});

test("Chinese exam enrollment is distinct from personal information registration", () => {
  const profile = "个人信息注册时间：2027年3月15日14:00至2027年3月26日14:00";
  const enrollment = "报名时间：2027年3月18日14:00至2027年3月26日14:00";
  assert.equal(readRegistration(profile, "CN"), undefined);
  assert.deepEqual(structuredClone(readRegistration(`<p>${profile}</p><p>${enrollment}</p>`, "CN")), china);
});

test("a December notice can supply the year for both registration dates", () => {
  const html = "<h1>2027年12月日本语能力测试（JLPT）报名通知</h1><p>报名时间：8月15日14:00至8月22日14:00</p>";
  assert.deepEqual(structuredClone(readRegistration(html, "CN")), {
    region: "CN", session: "2027-12", start: "2027-08-15T14:00", end: "2027-08-22T14:00",
  });
});

test("the application period must agree with the advertised exam session", () => {
  assert.equal(readRegistration("2027年12月日本语能力测试报名通知。报名时间：3月18日至3月26日", "CN"), undefined);
  assert.equal(readRegistration("2027年度第1回日本語能力試験。受験申込受付期間：2026年3月17日～4月7日まで", "JP"), undefined);
});

test("unpublished, incomplete, invalid and reversed registration ranges are ignored", () => {
  for (const [region, html] of [
    ["JP", "受験申込受付期間：未定"],
    ["CN", "报名时间：另行通知"],
    ["CN", "报名时间：3月18日至3月26日"],
    ["CN", "报名时间：2027年3月18日14:00起"],
    ["JP", "受験申込受付期間：2027年3月17日～4月31日まで"],
    ["CN", "报名时间：2027年3月18日25:00至2027年3月26日14:00"],
    ["CN", "报名时间：2027年3月18日14:00至2027年3月26日14:0"],
    ["CN", "报名时间：2027年3月26日14:00至2027年3月18日14:00"],
  ]) assert.equal(readRegistration(html, region), undefined, html);
});

test("registration opens at the first minute and closes at the stated cutoff in each local timezone", () => {
  const dates = { registrations: [japan, china] };
  for (const [utc, expected] of [
    ["03-17T00:59:59.999", []], ["03-17T01:00", [japan]],
    ["03-18T05:59:59.999", [japan]], ["03-18T06:00", [japan, china]],
    ["03-26T05:59:59.999", [japan, china]], ["03-26T06:00", [japan]],
    ["04-07T07:59:59.999", [japan]], ["04-07T08:00", []],
  ]) {
    assert.deepEqual(activeRegistrations(Date.parse(`2027-${utc}Z`), "2027-07", dates), expected, utc);
  }
});

test("date-only enrollment includes the entire last local day", () => {
  const dates = readRegistration("报名时间：2027年8月15日至2027年8月22日", "CN");
  assert.deepEqual(structuredClone(dates), { region: "CN", session: "2027-12", start: "2027-08-15", end: "2027-08-22" });
  const active = utc => activeRegistrations(Date.parse(utc), "2027-12", { registrations: [dates] }).length;
  assert.equal(active("2027-08-14T15:59:59.999Z"), 0);
  assert.equal(active("2027-08-14T16:00Z"), 1);
  assert.equal(active("2027-08-22T15:59:59.999Z"), 1);
  assert.equal(active("2027-08-22T16:00Z"), 0);
});

test("missing registration data or a different exam month or year cannot trigger a reminder", () => {
  const now = Date.parse("2027-03-20T00:00Z");
  assert.equal(activeRegistrations(now, "2027-07").length, 0);
  assert.equal(activeRegistrations(now, "2027-07", { exams: {}, results: {} }).length, 0);
  const dates = { registrations: [japan, china] };
  assert.equal(activeRegistrations(now, "2027-12", dates).length, 0);
  assert.equal(activeRegistrations(now, "2028-07", dates).length, 0);
});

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

test("the API reads signup notices independently of the international results site", async () => {
  const dates = await getNotices(async url => {
    if (url === "https://info.jees-jlpt.jp/") {
      return new Response("受験申込み期間：2027年3月17日午前10時から4月7日午後5時まで");
    }
    if (url === "https://jlpt-main.neea.cn/") {
      return new Response('<a href="/html1/report/2703/123-1.htm">2027年7月日本语能力测试报名工作的通知</a>');
    }
    if (url === "https://jlpt-main.neea.cn/html1/report/2703/123-1.htm") {
      return new Response("考试报名：2027年3月18日14:00至2027年3月26日14:00");
    }
    throw new Error("offline");
  });
  assert.deepEqual(dates, { exams: {}, results: {}, registrations: [china, japan] });
});

test("the Japanese application page remains usable when one region is offline", async () => {
  const dates = await getNotices(async url => {
    if (url === "https://info.jees-jlpt.jp/application/") {
      return new Response("申込受付期間：2027年3月17日10:00～4月7日17:00");
    }
    throw new Error("offline");
  });
  assert.deepEqual(dates.registrations, [japan]);
});

test("registration links are restricted to the corresponding organizer and announcement paths", () => {
  const { registrationArticle } = notices;
  assert.equal(registrationArticle('<a href="/application/">試験案内</a>', "JP"), "https://info.jees-jlpt.jp/application/");
  for (const [region, title, path] of [
    ["CN", "报名通知", "/html1/report/2703/123-1.htm"],
    ["JP", "受験申込み", "/application/"],
  ]) {
    for (const href of ["//example.invalid" + path, "https://example.invalid" + path, "/.." + path, path + "?redirect=1"]) {
      assert.equal(registrationArticle('<a href="' + href + '">' + title + "</a>", region), undefined);
    }
    assert.equal(registrationArticle('<a data-href="' + path + '">' + title + "</a>", region), undefined);
  }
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
