import { dateLabel, digest, jstDay, prepareAnalyticsTable, uuid } from "./analytics-storage.server";
import { queryCloudDatabase, type LoginObserver } from "./cloud-backup.server";
import type { LoginReport, LoginTotals } from "./login-analytics";
import { classifyLoginDevice } from "./login-device";
import { checkApiRateLimit } from "./request-limits";

// Also in migrations/0004-login-analytics.sql. Keep account activity separate
// from anonymous visitor IDs, click counters and answers.
const prepare = prepareAnalyticsTable(`CREATE TABLE IF NOT EXISTS login_activity (
  day INTEGER NOT NULL,
  account TEXT NOT NULL,
  device TEXT NOT NULL,
  logins INTEGER NOT NULL,
  registered INTEGER NOT NULL,
  device_type TEXT NOT NULL,
  system TEXT NOT NULL,
  browser TEXT NOT NULL,
  seen INTEGER NOT NULL,
  PRIMARY KEY (day, account, device)
) WITHOUT ROWID`, `DELETE FROM login_activity WHERE (day, account, device) IN (
  SELECT day, account, device FROM login_activity WHERE day < ? ORDER BY day, account, device LIMIT 250
)`);

// A session refresh for an unchanged browser costs no row writes. Preserve
// login increments even when deferred tasks arrive in a different order.
const saveSql = `INSERT INTO login_activity (day, account, device, logins, registered, device_type, system, browser, seen)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT(day, account, device) DO UPDATE SET
  logins = logins + excluded.logins,
  registered = MAX(registered, excluded.registered),
  device_type = CASE WHEN excluded.seen >= seen THEN excluded.device_type ELSE device_type END,
  system = CASE WHEN excluded.seen >= seen THEN excluded.system ELSE system END,
  browser = CASE WHEN excluded.seen >= seen THEN excluded.browser ELSE browser END,
  seen = MAX(seen, excluded.seen)
WHERE excluded.logins OR excluded.registered OR
  (excluded.seen >= seen AND (device_type, system, browser) <> (excluded.device_type, excluded.system, excluded.browser))`;

export function loginObserver(request: Request, defer: (work: () => Promise<void>) => void): LoginObserver | undefined {
  const id = request.headers.get("x-jlpt-device");
  if (!id || !uuid.test(id) || request.headers.get("sec-fetch-site") === "cross-site") return;
  return (userId, event) => {
    const now = Date.now();
    const account = digest("login-account:" + userId);
    if (event === "visit" && checkApiRateLimit(request, { scope: "login-visit", key: account, limit: 120, windowSeconds: 3600 })) return;
    const device = digest("login-device:" + id.toLowerCase());
    const { deviceType, system, browser } = classifyLoginDevice(
      request.headers.get("user-agent") ?? "", request.headers.get("x-jlpt-touch-mac") === "1",
    );
    defer(async () => {
      try {
        await prepare(now);
        await queryCloudDatabase(saveSql, [
          jstDay(now), account, device, Number(event === "login"), Number(event === "register"), deviceType, system, browser, now,
        ]);
      } catch {
        // Best effort only. A metrics outage must not interrupt a session.
        console.warn("Login statistics could not be recorded.");
      }
    });
  };
}

// Construct both the daily and full-window groups. COUNT(DISTINCT device)
// must span accounts too, since several learners may share a browser.
const reportSql = `WITH activity AS (
  SELECT * FROM login_activity WHERE day BETWEEN ? AND ?
), periods AS (
  SELECT day, account, device, logins, registered FROM activity
  UNION ALL
  SELECT NULL, account, device, logins, registered FROM activity
), accounts AS (
  SELECT day, account, SUM(logins) AS logins, MAX(registered) AS registered, COUNT(DISTINCT device) AS devices
  FROM periods GROUP BY day, account
), devices AS (
  SELECT day, COUNT(DISTINCT device) AS n FROM periods GROUP BY day
), recent AS (
  SELECT device_type, system, browser,
    ROW_NUMBER() OVER (PARTITION BY device ORDER BY seen DESC, account) AS position
  FROM activity
), categories AS (
  SELECT 'deviceTypes' AS kind, device_type AS label FROM recent WHERE position = 1
  UNION ALL SELECT 'systems', system FROM recent WHERE position = 1
  UNION ALL SELECT 'browsers', browser FROM recent WHERE position = 1
)
SELECT 'counts' AS kind, a.day AS label, d.n AS devices, COUNT(*) AS activeUsers,
  SUM(a.logins > 0) AS loginUsers, SUM(a.logins) AS logins, SUM(a.registered) AS registrations,
  SUM(a.devices > 1) AS multiDeviceUsers
FROM accounts a JOIN devices d ON a.day IS d.day GROUP BY a.day, d.n
UNION ALL
SELECT kind, label, COUNT(*), 0, 0, 0, 0, 0 FROM categories GROUP BY kind, label
ORDER BY devices DESC, label`;

type LoginRow = LoginTotals & (
  { kind: "counts"; label: number | null } |
  { kind: "deviceTypes" | "systems" | "browsers"; label: string }
);

export async function loginReport(now: number, days: number): Promise<LoginReport> {
  await prepare(now);
  const last = jstDay(now), first = last - days + 1;
  const empty = { activeUsers: 0, loginUsers: 0, logins: 0, registrations: 0, devices: 0, multiDeviceUsers: 0 };
  const report: LoginReport = {
    totals: empty, deviceTypes: [], systems: [], browsers: [],
    daily: Array.from({ length: days }, (_, i) => ({ day: dateLabel(first + i), ...empty })),
  };
  for (const { kind, label, ...counts } of await queryCloudDatabase<LoginRow>(reportSql, [first, last])) {
    if (kind === "counts") {
      if (label === null) report.totals = counts;
      else Object.assign(report.daily[label - first], counts);
    } else {
      report[kind].push({ label, devices: counts.devices });
    }
  }
  return report;
}
