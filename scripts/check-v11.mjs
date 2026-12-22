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
const displayModes = ["light", "dark", "green"];
function checkResourcePanel(html) {
  const id = html.match(/<dialog [^>]*id="(jl-resource-[^"]+)"/)?.[1];
  assert.ok(id, "Missing the shared resources dialog");
  const buttons = [...html.matchAll(/<button [^>]*aria-controls="([^"]+)"[^>]*>([\s\S]*?)<\/button>/g)]
    .filter(match => match[1] === id);
  assert.equal(buttons.length, 2);
  assert.match(buttons[0][2], /说明与帮助/);
  assert.match(buttons[1][2], /更多的工具/);
}
function checkMenu(html, home, prefix = "") {
  assert.match(html, /<button [^>]*class="mobile-nav-trigger"[^>]*popoverTarget=/i);
  const menu = html.match(/<nav [^>]*class="mobile-nav-menu"[^>]*>([\s\S]*?)<\/nav>/)?.[1];
  assert.ok(menu, "Missing floating navigation");
  const links = [...menu.matchAll(/<a [^>]*href="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(links, [home, prefix + "/history", prefix + "/favorites", prefix + "/settings"]);
  assert.match(menu, /<button [^>]*aria-haspopup="dialog"/);
  if (prefix === "/old") {
    assert.doesNotMatch(html, /class="jl-menu-(?:mark|art)"/);
  } else {
    const toggle = html.match(/<button [^>]*class="jl-theme"[^>]*>[\s\S]*?<\/button>/)?.[0];
    assert.ok(toggle, "Missing header mode toggle");
    assert.doesNotMatch(toggle, /popoverTarget/i);
    assert.deepEqual([...toggle.matchAll(/data-mode="([^"]+)"/g)].map(match => match[1]), displayModes);
    assert.match(html, /class="jl-menu-mark"/);
    assert.equal(menu.match(/class="jl-menu-art"/g)?.length, 5);
    assert.ok(menu.indexOf("<button ") < menu.indexOf("<a "), "The account row should precede the four navigation links");
    assert.deepEqual([...menu.matchAll(/data-section="([^"]+)"/g)].map(match => match[1]), ["practice", "history", "favorites", "settings"]);
  }
}
for (const [home, href] of [[hub, "/"], [variant, "/v1"]]) {
  checkMenu(home, href);
  checkResourcePanel(home);
  assert.doesNotMatch(home, /href="\/settings\/(help|tools)"/);
  assert.equal(home.match(/class="jl-symbol"/g)?.length, 6);
  assert.match(home, /class="jl-ring"/);
  assert.match(home, /class="jl-mountain"/);
  assert.equal(home.match(/<a [^>]*aria-current="page"[^>]*href="([^"]+)"/)?.[1], href);
  assert.match(home, /class="jl11 jl11-home"/);
  assert.match(home, /class="jl-papers"/);
  assert.ok(!home.includes(notice), "The free-use notice belongs in Help");
  assert.ok(home.includes('href="https://wohi.applicat.cloud/"'), "Missing Wohi dictionary link");
  assert.match(home, /class="jl-logo"/);
  for (const kind of ["vocabulary", "grammar", "reading", "listening"]) {
    assert.ok(home.includes(`data-kind="${kind}"`), "Missing drill: " + kind);
  }
  assert.ok(home.includes('href="/old"'));
}
assert.match(await page("/v1.1/flight.svg"), /<svg/);
const settings = await page("/settings");
checkMenu(settings, "/");
const appearance = settings.match(/<button [^>]*class="jl-appearance-toggle"[^>]*>/)?.[0];
assert.ok(appearance && appearance.includes('aria-expanded="false"'), "Missing collapsed appearance toggle");
const panelId = appearance.match(/aria-controls="([^"]+)"/)?.[1];
assert.ok(panelId && settings.includes(`class="jl-appearance" id="${panelId}"`));
const slider = settings.match(/<input [^>]*id="([^"]+-day-color)"[^>]*>/);
assert.ok(slider && settings.includes(`<label for="${slider[1]}">日间配色</label>`), "Missing day color slider label");
for (const attr of ['type="range"', 'min="1"', 'max="4"', 'step="1"', 'value="3"', 'aria-valuetext="靛蓝色"']) {
  assert.ok(slider[0].includes(attr), "Missing slider attribute " + attr);
}
assert.deepEqual([...settings.matchAll(/<i [^>]*data-day-color="([^"]+)"/g)].map(m => m[1]), ["lake", "sky", "indigo", "navy"]);
for (const [name, choices] of [["design", ["1", "2", "7", "10"]], ["mode", displayModes]]) {
  const group = settings.match(new RegExp('<fieldset [^>]*data-appearance="' + name + '"[^>]*>([\\s\\S]*?)</fieldset>'))?.[1];
  assert.ok(group, "Missing display choices: " + name);
  const choiceClass = name === "design" ? "jl-appearance-card" : "jl-appearance-mode";
  assert.equal(group.match(new RegExp('class="' + choiceClass + '"', "g"))?.length, choices.length, "Unstyled appearance options");
  const choicesInGroup = new RegExp('<input [^>]*name="[^"]+-' + name + '"[^>]*value="([^"]+)"', 'g');
  assert.deepEqual([...group.matchAll(choicesInGroup)].map(m => m[1]), choices);
}
assert.ok(settings.includes('href="/old"'));
checkResourcePanel(settings);
const help = await page("/settings/help");
assert.match(help, /href="mailto:/);
assert.ok(help.indexOf(notice) > help.indexOf("mailto:"), "Missing free-use notice after contact info");
assert.match(await page("/settings/tools"), /href="\/frequency"/);

const classic = await page("/old");
checkMenu(classic, "/old", "/old");
assert.match(classic, /name="level"/);
assert.match(classic, /action="\/old\/practice"/);
assert.doesNotMatch(classic, /class="jl11 /);

for (const [prefix, home] of [["", hub], ["/old", classic]]) {
  for (const suffix of ["", "/history", "/favorites", "/settings", "/frequency"]) {
    const href = prefix + suffix || "/";
    assert.ok(home.includes(`href="${href}"`), href);
  }
  const paper = await page(prefix + "/practice?source=imported&level=N2&year=202412&type=vocabulary");
  assert.doesNotMatch(paper, /class="mobile-nav-trigger"/);
  assert.ok(paper.includes("imported:202412:N2:1:1:1"), "Missing question files for " + prefix + "/practice");
  const path = prefix + "/frequency?level=N2";
  const frequency = await page(path);
  assert.doesNotMatch(frequency, /id="activation-title"/);
  if (!prefix) checkMenu(frequency, "/");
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
