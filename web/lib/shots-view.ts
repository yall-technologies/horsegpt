// Per-horse view of vaccines, Coggins and deworming from care records. Pure, unit-tested in tests/unit/shots-view.test.mjs.
import { fecPlan, parseEpg, type EggLines, type FecPlan } from "./parasite.ts";
import { VACCINES, cogginsStatus, isWaiting, vaccineStatus, vaccinesIn, type CogginsStatus, type Vaccine, type VaccineStatus } from "./vaccines.ts";

export type ShotRecord = { horseId: string; kind: string; on: string; title: string | null; details: Record<string, unknown> | null; expiresOn?: string | null };
/** What Admin set: the vaccine list, how early each thing shows as due, how long a Coggins lasts, and the egg count lines. */
export type ShotRules = { vaccines: Vaccine[]; vaccineSoonDays: number; cogginsSoonDays: number; cogginsMonths: number; eggs: EggLines };
export type HorseShots = {
  horseId: string; vaccines: VaccineStatus[]; coggins: { testedOn: string; result: string | undefined; status: CogginsStatus } | null;
  fec: { epg: number | null; on: string } | null; lastDewormOn: string | null; plan: FecPlan;
};

/** Which vaccines a record covers: the keys saved with it, else guessed from the product name (a vaccine Admin added is found by its own name). */
export function keysOf(r: ShotRecord, list: Vaccine[] = VACCINES): string[] {
  const k = r.details?.vaccine_keys;
  if (Array.isArray(k)) return k.filter((x): x is string => typeof x === "string");
  const said = `${r.details?.product ?? ""} ${r.title ?? ""}`;
  return [...new Set([...vaccinesIn(said), ...list.filter((v) => said.toLowerCase().includes(v.name.toLowerCase())).map((v) => v.key)])];
}

export function shotsFor(horseId: string, records: ShotRecord[], today: string, o: { ageYears: number | null; shortInterval?: boolean; rules?: ShotRules } = { ageYears: null }): HorseShots {
  const mine = records.filter((r) => r.horseId === horseId).sort((a, b) => b.on.localeCompare(a.on));
  const lastBy = new Map<string, string>();
  for (const r of mine) if (r.kind === "vaccine") for (const k of keysOf(r, o.rules?.vaccines)) if (!lastBy.has(k)) lastBy.set(k, r.on);
  const vaccines = (o.rules?.vaccines ?? VACCINES).map((v) => vaccineStatus(v, lastBy.get(v.key) ?? null, today, !!o.shortInterval, o.rules?.vaccineSoonDays));
  const tests = mine.filter((r) => r.kind === "coggins"), cog = tests.find((r) => !isWaiting(r.details?.result)) ?? tests[0];
  const fecRec = mine.find((r) => r.kind === "fecal_count");
  const epg = fecRec ? (typeof fecRec.details?.epg === "number" ? (fecRec.details.epg as number) : parseEpg(String(fecRec.details?.result ?? ""))) : null;
  const lastDewormOn = mine.find((r) => r.kind === "deworm")?.on ?? null;
  return {
    horseId, vaccines,
    coggins: cog ? { testedOn: cog.on, result: typeof cog.details?.result === "string" ? cog.details.result : undefined, status: cogginsStatus(cog.on, today, o.rules?.cogginsSoonDays, { result: cog.details?.result, months: o.rules?.cogginsMonths, expiresOn: cog.expiresOn }) } : null,
    fec: fecRec ? { epg, on: fecRec.on } : null, lastDewormOn,
    plan: fecPlan({ lastEpg: epg, lastFecOn: fecRec?.on ?? null, lastDewormOn, ageYears: o.ageYears, today, eggs: o.rules?.eggs }),
  };
}
