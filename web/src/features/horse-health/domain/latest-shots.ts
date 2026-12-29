import { isWaiting } from "../../../../lib/vaccines.ts";

type Shot = { kind: string; title: string; details: { product?: string; result?: unknown } };

/** The latest of each shot and test. Give the records newest first. A Coggins still at the lab gets its own line, so the last answer always shows too. Pure, unit-tested in tests/unit/latest-shots.test.mjs. */
export function latestShots<R extends Shot>(records: R[]): R[] {
  const latest = new Map<string, R>();
  for (const r of records) {
    const waiting = r.kind === "coggins" && isWaiting(r.details.result);
    if (waiting && latest.has("coggins:")) continue;
    const key = waiting ? "coggins:waiting" : `${r.kind}:${r.kind === "vaccine" ? (r.details.product ?? r.title).toLowerCase() : ""}`;
    if (!latest.has(key)) latest.set(key, r);
  }
  return [...latest.values()];
}
