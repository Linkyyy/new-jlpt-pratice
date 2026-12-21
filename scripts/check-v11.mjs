/** Run against a production build. Deliberately uses no cookies or credentials. */
import assert from "node:assert/strict";

const origin = new URL(process.argv[2] ?? "http://localhost:3000").origin;
async function get(path) {
  return fetch(origin + path, { redirect: "manual", signal: AbortSignal.timeout(30000) });
}

async function page(path) {
  const response = await get(path);
  assert.equal(response.status, 200, path);
  return response.text();
}

async function redirect(path, target, status = 308) {
  const response = await get(path);
  assert.equal(response.status, status, path);
  const url = new URL(response.headers.get("location"), origin);
  assert.equal(url.href, origin + target, path);
  await response.body?.cancel();
}

const hub = await page("/");
const variant = await page("/v1");
const notice = "网站所有功能永久开源免费，禁止拿来出售盈利。";
assert.doesNotMatch(hub, /data-home="v1"|class="jl-illustration"/);
assert.match(variant, /data-home="v1"/);
assert.equal(variant.match(/class="jl-illustration"/g)?.length, 6);
assert.match(variant, /<a [^>]*aria-current="page"[^>]*href="\/v1"/);
for (const home of [hub, variant]) {
  assert.match(home, /class="jl11 jl11-home"/);
  assert.match(home, /class="jl-papers"/);
  assert.ok(!home.includes(notice), "The free-use notice belongs in Help");
  assert.ok(home.includes('href="https://wohi.applicat.cloud/"'), "Missing Wohi dictionary link");
  assert.match(home, /src="\/v1\.1\/flight\.svg"/);
  for (const kind of ["vocabulary", "grammar", "reading", "listening"]) {
    assert.ok(home.includes(`data-kind="${kind}"`), "Missing drill: " + kind);
  }
  assert.ok(home.includes('href="/old"'));
}
assert.match(await page("/v1.1/flight.svg"), /<svg/);
const settings = await page("/settings");
assert.ok(settings.includes('href="/old"'));
assert.equal(settings.match(/<button[^>]+aria-controls="jl-resource-panel"/g)?.length, 2);
assert.match(settings, /<dialog[^>]+id="jl-resource-panel"/);
const help = await page("/settings/help");
assert.match(help, /href="mailto:/);
assert.ok(help.indexOf(notice) > help.indexOf("mailto:"), "Missing free-use notice after contact info");
assert.match(await page("/settings/tools"), /href="\/frequency"/);

const classic = await page("/old");
assert.match(classic, /name="level"/);
assert.match(classic, /action="\/old\/practice"/);
assert.doesNotMatch(classic, /class="jl11 /);

for (const [prefix, home] of [["", hub], ["/old", classic]]) {
  for (const suffix of ["", "/history", "/favorites", "/settings", "/frequency"]) {
    const href = prefix + suffix || "/";
    assert.ok(home.includes(`href="${href}"`), href);
  }
  const paper = await page(prefix + "/practice?source=imported&level=N2&year=202412&type=vocabulary");
  assert.ok(paper.includes("imported:202412:N2:1:1:1"), "Missing question files for " + prefix + "/practice");
  const path = prefix + "/frequency?level=N2";
  assert.doesNotMatch(await page(path), /id="activation-title"/);
  await redirect(prefix + "/access?returnTo=" + encodeURIComponent(path), path, 307);
}

await redirect("/v1.1", "/");
for (const path of ["/frequency?level=N2&q=JLPT", "/favorites/practice?attempt=review184", "/history/reports?period=week", "/settings/tools"]) {
  await redirect("/v1.1" + path, path);
}
await redirect("/access?returnTo=%2Fv1.1%2Ffrequency%3Flevel%3DN1", "/frequency?level=N1", 307);
await redirect("/access?returnTo=https://example.com", "/frequency", 307);
const results = JSON.parse(await page("/api/frequency?level=N2&q=学校"));
assert.ok(results.rows.some((row) => row.label === "学校"), "Public frequency query failed");
console.log("New home, /old, shared papers, previous bookmarks and public frequency checks passed.");
