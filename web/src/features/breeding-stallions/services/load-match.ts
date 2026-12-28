import "server-only";
import { loadRows, type Loaded } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import { registryPedigree } from "@/lib/data/breeding";
import { countedProgeny } from "@/lib/data/progeny";
import { analyseCross, type PedigreeEntry } from "@/lib/breeding/inbreeding";
import { appSettings } from "@/lib/breeding/settings";
import { findStallions, type FoundStallion } from "@/lib/data/stallion-finder";
import { groupOf, mergeFoals } from "../domain/cross-record";
import { scoreMatch, type MatchFacts, type PedigreeKnown, type Score } from "../domain/match-score";

/** Used only until Admin has a value. */
const SHOWN = 12;
const COI_LIMIT = 6;
/** The most the stallion search hands back. */
const SEARCHED = 500;

export type MatchMare = { id: string; name: string; registry_ref: string | null };
export type MatchFilters = { maxFeeCents: number | null; method: string | null; state: string | null };
export type Match = { stallion: FoundStallion; score: Score };
export type Matches = { state: Loaded<unknown>["state"]; rows: Match[]; fit: number; shown: number; coiLimit: number; herProgramsFailed: boolean };

type Ped = { rows: PedigreeEntry[]; known: PedigreeKnown };

async function pedigree(registryRef: string | null, sire: string | null, dam: string | null): Promise<Ped> {
  if (registryRef && /^[\w-]{1,40}$/.test(registryRef) && registryRef !== "sample") {
    const p = await registryPedigree(registryRef);
    if (p.rows.length) return { rows: p.rows.map((x) => ({ path: x.path, name: x.ancestor_name })), known: "registry" };
  }
  const named = [{ path: "S", name: sire }, { path: "D", name: dam }].filter((x) => x.name?.trim());
  return { rows: named, known: named.length ? "names" : "none" };
}

async function herRecord(mareId: string) {
  const sb = await supabaseServer();
  type Parents = { sire: string | null; dam: string | null };
  type Enrolled = { program_name: string | null; programs: { name: string } | { name: string }[] | null };
  const [parents, enrolled] = await Promise.all([
    loadRows<Parents>(sb.from("animals").select("sire,dam").eq("id", mareId).limit(1)),
    loadRows<Enrolled>(sb.from("program_enrollments").select("program_name,programs(name)").eq("animal_id", mareId).limit(100)),
  ]);
  const programs = enrolled.rows.flatMap((e) => (Array.isArray(e.programs) ? e.programs[0]?.name : e.programs?.name) ?? e.program_name ?? []);
  return { sire: parents.rows[0]?.sire ?? null, dam: parents.rows[0]?.dam ?? null, programs, failed: enrolled.state === "error" };
}

async function record(name: string): Promise<MatchFacts["progeny"]> {
  const r = await countedProgeny(name).catch(() => null);
  if (!r?.ok) return null;
  const g = groupOf(mergeFoals(r.data));
  return { ran: g.foals, earners: g.earners, earned: g.earned };
}

/** Member stallions open to book, scored for this mare. Pedigrees and results load only for the ones shown. */
export async function loadMatches(mare: MatchMare, f: MatchFilters): Promise<Matches> {
  const [found, her, settings] = await Promise.all([
    findStallions({ open: true, method: f.method ?? undefined, state: f.state ?? undefined, maxFeeCents: f.maxFeeCents, limit: SEARCHED }),
    herRecord(mare.id),
    appSettings(),
  ]);
  const shown = settings.number("breeding_match_shown", SHOWN);
  const coiLimit = settings.number("breeding_match_coi", COI_LIMIT);
  const cheap = (s: FoundStallion): MatchFacts => ({
    coi: null, hisPedigree: "none", herPedigree: "none", coiLimitPct: coiLimit, herPrograms: her.programs, hisPrograms: s.incentives ?? [],
    feeCents: s.fee_cents == null ? null : Number(s.fee_cents), maxFeeCents: f.maxFeeCents, methodWanted: f.method, methods: s.methods,
    stateWanted: f.state, state: s.state, liveFoal: s.live_foal, progeny: null,
  });
  const first = found.rows.filter((s) => s.animal_id !== mare.id)
    .map((stallion) => ({ stallion, points: scoreMatch(cheap(stallion)).points }))
    .sort((a, b) => b.points - a.points || a.stallion.name.localeCompare(b.stallion.name));
  const hers = first.length ? await pedigree(mare.registry_ref, her.sire, her.dam) : { rows: [], known: "none" as const };
  const rows = await Promise.all(first.slice(0, shown).map(async ({ stallion }): Promise<Match> => {
    const [his, progeny] = await Promise.all([pedigree(stallion.registry_ref, stallion.sire, stallion.dam), record(stallion.name)]);
    const coi = his.rows.length || hers.rows.length ? analyseCross(stallion.name, his.rows, mare.name, hers.rows).coi : null;
    return { stallion, score: scoreMatch({ ...cheap(stallion), coi, hisPedigree: his.known, herPedigree: hers.known, progeny }) };
  }));
  rows.sort((a, b) => b.score.points - a.score.points || a.stallion.name.localeCompare(b.stallion.name));
  return { state: found.state, rows, fit: first.length, shown, coiLimit, herProgramsFailed: her.failed };
}
