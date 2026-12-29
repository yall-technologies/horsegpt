// Per-horse view of vaccines, Coggins and deworming from care records. Pure, unit-tested in tests/unit/shots-view.test.mjs.
import { fecPlan, parseEpg, type FecPlan } from "./parasite.ts";
import { VACCINES, cogginsStatus, vaccineStatus, vaccinesIn, type CogginsStatus, type VaccineStatus } from "./vaccines.ts";

export type ShotRecord = { horseId: string; kind: string; on: string; title: string | null; details: Record<string, unknown> | null };
export type HorseShots = {
  horseId: string; vaccines: VaccineStatus[]; coggins: { testedOn: string; status: CogginsStatus; result: unknown } | null;
  fec: { epg: number | null; on: string } | null; lastDewormOn: string | null; plan: FecPlan;
};

/** Which vaccines a record covers: the keys saved with it, else guessed from the product name. */
export function keysOf(r: ShotRecord): string[] {
  const k = r.details?.vaccine_keys;
  if (Array.isArray(k)) return k.filter((x): x is string => typeof x === "string");
  return vaccinesIn(`${r.details?.product ?? ""} ${r.title ?? ""}`);
}

export function shotsFor(horseId: string, records: ShotRecord[], today: string, o: { ageYears: number | null; shortInterval?: boolean } = { ageYears: null }): HorseShots {
  const mine = records.filter((r) => r.horseId === horseId).sort((a, b) => b.on.localeCompare(a.on));
  const lastBy = new Map<string, string>();
  for (const r of mine) if (r.kind === "vaccine") for (const k of keysOf(r)) if (!lastBy.has(k)) lastBy.set(k, r.on);
  const vaccines = VACCINES.map((v) => vaccineStatus(v, lastBy.get(v.key) ?? null, today, !!o.shortInterval));
  const cog = mine.find((r) => r.kind === "coggins");
  const fecRec = mine.find((r) => r.kind === "fecal_count");
  const epg = fecRec ? (typeof fecRec.details?.epg === "number" ? (fecRec.details.epg as number) : parseEpg(String(fecRec.details?.result ?? ""))) : null;
  const lastDewormOn = mine.find((r) => r.kind === "deworm")?.on ?? null;
  return {
    horseId, vaccines,
    coggins: cog ? { testedOn: cog.on, status: cogginsStatus(cog.on, today), result: cog.details?.result } : null,
    fec: fecRec ? { epg, on: fecRec.on } : null, lastDewormOn,
    plan: fecPlan({ lastEpg: epg, lastFecOn: fecRec?.on ?? null, lastDewormOn, ageYears: o.ageYears, today }),
  };
}
