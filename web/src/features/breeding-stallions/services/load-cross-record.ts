import "server-only";
import { countedProgeny } from "@/lib/data/progeny";
import { getPedigree, searchHorses } from "@/lib/registry";
import { normName } from "@/lib/breeding/inbreeding";
import { appSettings } from "@/lib/breeding/settings";
import { crossRecord, damsToCheck, mergeFoals, type CrossRecord } from "../domain/cross-record";

/** The results source names a foal's dam, not her sire, so each dam is looked up (two lookups each). This many at most. */
const DAMS_CHECKED = 20;
/** The results lookup returns no more rows than this. */
const PROGENY_ROWS = 300;
/** Used only until Admin has a value. */
const LEAST_FOALS = 3;

export type CrossRecordLoaded =
  | { state: "error"; why: string }
  | { state: "no-sire" }
  | { state: "ok"; record: CrossRecord; checked: number; identified: number; damsTotal: number; foalsTotal: number; capped: boolean };

async function sireOfDam(dam: string): Promise<string | null> {
  const want = normName(dam);
  const hits = (await searchHorses(dam)).filter((h) => normName(h.name) === want);
  // Two horses with one name can't be told apart here, so neither is guessed.
  const [only, second] = hits;
  if (!only || second) return null;
  const sire = (await getPedigree(only.horse_id)).find((x) => x.path === "S")?.ancestor_name;
  return sire ? normName(sire) : null;
}

export async function loadCrossRecord(stallion: string, mareSire: string | null): Promise<CrossRecordLoaded> {
  if (!mareSire || !normName(mareSire)) return { state: "no-sire" };
  const [progeny, settings] = await Promise.all([countedProgeny(stallion), appSettings()]);
  if (!progeny.ok) return { state: "error", why: progeny.error };
  const foals = mergeFoals(progeny.data);
  const { check, total } = damsToCheck(foals, DAMS_CHECKED);
  const found = await Promise.allSettled(check.map(sireOfDam));
  if (check.length && found.every((x) => x.status === "rejected")) return { state: "error", why: "Horse records didn't answer. Try again in a minute." };
  const damSires = new Map<string, string>();
  found.forEach((x, i) => { const dam = check[i]; if (dam && x.status === "fulfilled" && x.value) damSires.set(normName(dam), x.value); });
  return {
    state: "ok", record: crossRecord(foals, damSires, mareSire, settings.number("nick_least_foals", LEAST_FOALS)), checked: check.length, identified: damSires.size,
    damsTotal: total, foalsTotal: foals.length, capped: progeny.data.length >= PROGENY_ROWS,
  };
}
