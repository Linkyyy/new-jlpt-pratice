/** Run against a production build. Deliberately uses no cookies or credentials. */
import assert from "node:assert/strict";

const origin = new URL(process.argv[2] ?? "http://localhost:3000").origin;
async function page(path) {
  const response = await fetch(origin + path, { signal: AbortSignal.timeout(30000) });
  assert.equal(response.status, 200, path);
  assert.equal(new URL(response.url).pathname, path.split("?")[0].replace(/\/$/, "") || "/");
  return response.text();
}

const classic = await page("/");
assert.match(classic, /name="level"/);
assert.doesNotMatch(classic, /class="jl11 /);
const hub = await page("/v1.1/");
assert.match(hub, /class="jl11 jl11-home"/);
assert.match(hub, /class="jl-papers"/);
assert.match(hub, /src="\/v1\.1\/flight\.svg"/);
for (const kind of ["vocabulary", "grammar", "reading", "listening"]) {
  assert.ok(hub.includes(`data-kind="${kind}"`), "Missing drill: " + kind);
}
for (const href of ["/", "/v1.1/history", "/v1.1/favorites", "/v1.1/settings", "/v1.1/frequency"]) {
  assert.ok(hub.includes(`href="${href}"`), href);
}

let classicGate;
for (const prefix of ["", "/v1.1"]) {
  const paper = await page(prefix + "/practice?source=imported&level=N2&year=202412&type=vocabulary");
  assert.ok(paper.includes("imported:202412:N2:1:1:1"), "Missing question files for " + prefix + "/practice");
  const path = prefix + "/frequency?level=N2";
  const response = await fetch(origin + path, { redirect: "manual", signal: AbortSignal.timeout(30000) });
  if (response.status === 307) {
    const to = new URL(response.headers.get("location"), origin);
    assert.equal(to.pathname, prefix + "/access");
    assert.equal(to.searchParams.get("returnTo"), path);
    assert.match(response.headers.get("cache-control"), /no-store/);
  } else {
    assert.equal(response.status, 200);
  }
  if (!prefix) {
    classicGate = response.status;
  } else {
    assert.equal(response.status, classicGate, "The two editions must enforce the same access policy");
  }
}
console.log("Classic and v1.1 home, practice, navigation and frequency access checks passed.");
