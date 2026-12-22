import { createHash } from "node:crypto";
import { queryCloudDatabase } from "./cloud-backup.server";

export const dayMs = 86400000;
export const jstDay = (ms: number) => Math.floor((ms + 9 * 3600000) / dayMs);
export const dateLabel = (day: number) => new Date(day * dayMs).toISOString().slice(0, 10);
export const digest = (text: string) => createHash("sha256").update(text).digest("base64url").slice(0, 22);
export const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

// Each table initializes independently. Sweep a bounded number of expired
// rows at a time using the day prefix of its primary key.
export function prepareAnalyticsTable(createSql: string, expireSql: string) {
  let setup: Promise<unknown> | undefined;
  let nextSweep = 0;
  return async (now: number) => {
    setup ??= queryCloudDatabase(createSql).catch(error => { setup = undefined; throw error; });
    await setup;
    if (now >= nextSweep) {
      nextSweep = now + 15 * 60000;
      await queryCloudDatabase(expireSql, [jstDay(now) - 29]);
    }
  };
}
