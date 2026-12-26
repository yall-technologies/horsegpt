import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { registryRows, type RegistryLoaded } from "@/lib/registry-read";
import { searchSires } from "@/lib/data/community";
import { photoLinks } from "@/lib/data/horse-photos";
import { findStallions, type FoundStallion } from "@features/breeding-stallions/server";
import { isFiltered, membersOnly, type DirectoryQuery } from "@features/breeding-stallions";
import {
  FOAL_NOMINATION, asVerdict, mergeStallions, nameKey, nextDeadline, programSlug, sortFees, todayIso,
  type Deadline, type EligibilityRow, type StallionCard,
} from "@/lib/incentives";
import { loadRows, type Loaded } from "@core/data/safe";

// Stallion directory and incentive programs. Contract: Wave 4 contract Doc https://docs.google.com/document/d/1W9c1COi9jnZBxIAjaYGAV7Vc1Z_AXrfth4AJ_u8CFtA.
//   Registry (yalls-backend, via registryRows): horsegpt_stallions, horsegpt_stallion_programs, horsegpt_stallion_in_foal,
//     horsegpt_incentive_programs, horsegpt_incentive_fees, horsegpt_incentive_eligibility, horsegpt_sale_price_stats.
//   HorseGPT APP (schema horsegpt): rpc stallion_finder (members' stallions standing at stud), table
//     program_enrollments (the member's own nomination records, RLS: editors of the horse), table animals (my horses).
// Every read returns a state: "missing" = not switched on yet (empty state), "error" = failed (error state).

export type State = "ok" | "missing" | "error";

export type MemberStallion = FoundStallion;
export type RegistryStallion = { stallion: string; programs: string[] | null; years: string | null; latest_year: number | null; program_count: number | null; discipline: string | null; total_count: number | null };
export type StallionProgram = { program: string; year: string; status: string | null; discipline: string | null; source_url: string | null };
export type InFoal = { mare: string; sale_name: string | null; sale_date: string | null; hip: string | null; last_service_date: string | null; source_url: string | null };
export type PriceStat = { year: number; sold: number | null; rno: number | null; median_price: number | null; avg_price: number | null; top_price: number | null; currency: string | null };
export type IncentiveProgram = { program_slug: string; program: string; discipline: string | null; stallion_count: number | null; foal_count: number | null; payout_total: number | null; first_year: string | null; last_year: string | null; website: string | null };
export type IncentiveFee = { year: string | null; item: string | null; amount: string | null; due_date: string | null; detail: string | null; source_url: string | null };
export type Card = StallionCard<MemberStallion, RegistryStallion>;

const cap = (s: string | null | undefined, n: number) => String(s ?? "").replace(/[%_]/g, " ").trim().slice(0, n);
const num = (v: unknown) => (v == null || v === "" ? null : Number(v));
const worst = (...s: State[]): State => (s.includes("error") ? "error" : s.every((x) => x === "missing") ? "missing" : "ok");

// The most the lookup gives, so every "of the day" pick is in the rows.
const MEMBER_LIMIT = 500;

async function memberStallions(f: Parameters<typeof findStallions>[0]): Promise<Loaded<MemberStallion>> {
  try {
    const r = await findStallions({ ...f, limit: MEMBER_LIMIT });
    return { ...r, rows: r.rows.map((m) => ({ ...m, fee_cents: num(m.fee_cents), fee_year: num(m.fee_year), foal_year: num(m.foal_year), places_left: num(m.places_left) })) };
  } catch {
    return { rows: [], state: "error" };
  }
}

export const PAGE_SIZE = 24;

/**
 * The directory: members' stallions standing at stud (first page only, they can be booked) merged on upper(name)
 * with every stallion enrolled in an incentive program (paged). Some filters only member stallions can answer,
 * so with one set, only members show. With a program or year set, members show when the registry agrees, or
 * when he lists the program himself and has that season's fee.
 */
export async function stallionDirectory(f: DirectoryQuery): Promise<{ cards: Card[]; picks: Card[]; photos: Map<string, string>; total: number; pages: number; state: State; memberState: State; registryState: State; problem?: string }> {
  const q = cap(f.q, 80);
  const memberOnly = membersOnly(f);
  const [mem, reg] = await Promise.all([
    f.page === 1 || memberOnly
      ? memberStallions({ q, method: f.method, state: f.state, breed: f.breed, maxFeeCents: f.maxFeeCents, year: f.year, open: f.open, sort: f.sort })
      : Promise.resolve<Loaded<MemberStallion>>({ rows: [], state: "ok" }),
    memberOnly ? Promise.resolve<RegistryLoaded<RegistryStallion>>({ rows: [], state: "ok" })
      : registryRows<RegistryStallion>("horsegpt_stallions", { p_q: q || null, p_program: f.program || null, p_year: f.year, p_limit: PAGE_SIZE, p_offset: (f.page - 1) * PAGE_SIZE }),
  ]);
  let members = mem.rows;
  if (f.program || f.year) {
    const inReg = new Set(reg.rows.map((r) => nameKey(r.stallion)));
    const lists = (m: MemberStallion) => !f.program || (m.incentives ?? []).some((p) => p.toLowerCase() === f.program.toLowerCase() || programSlug(p) === f.program);
    members = members.filter((m) => inReg.has(nameKey(m.name)) || (lists(m) && (!f.year || m.fee_year === f.year)));
  }
  // On page 2+, member cards are not repeated; registry rows that match a member still show (they merge on page 1 only).
  const merged = mergeStallions(members, reg.rows);
  // The merge keeps one card a name; a second member stallion with the same name gets his own.
  const shown = new Set(merged.map((c) => c.member?.animal_id));
  const extra = members.filter((m) => !shown.has(m.animal_id)).map((m) => ({ ...mergeStallions([m], [])[0]!, key: m.animal_id }));
  const cards = [...merged, ...extra];
  const picks = f.page === 1 && !isFiltered(f) ? mem.rows.filter((m) => m.day_pick).flatMap((m) => cards.find((c) => c.member?.animal_id === m.animal_id) ?? []) : [];
  const regTotal = Number(reg.rows[0]?.total_count ?? reg.rows.length);
  const total = memberOnly ? cards.length : regTotal + members.filter((m) => !reg.rows.some((r) => nameKey(r.stallion) === nameKey(m.name))).length;
  return {
    cards, picks, photos: await photoLinks(cards.map((c) => c.member?.photo)), total, pages: memberOnly ? 1 : Math.max(1, Math.ceil(regTotal / PAGE_SIZE)),
    state: memberOnly ? (mem.state === "ok" ? "ok" : mem.state) : worst(mem.state, reg.state),
    memberState: mem.state, registryState: reg.state, problem: reg.problem,
  };
}

export type StallionPage = {
  name: string; member: MemberStallion | null; members: MemberStallion[]; memberState: State;
  programs: StallionProgram[]; programsState: State; inFoal: InFoal[]; inFoalState: State; stats: PriceStat[]; statsState: State;
  sireKey: string | null;
};

export async function getStallion(raw: string): Promise<StallionPage> {
  const name = nameKey(raw).slice(0, 120);
  const [mem, progs, foal, stats, sires] = await Promise.all([
    memberStallions({ q: name }),
    registryRows<StallionProgram>("horsegpt_stallion_programs", { p_stallion: name }),
    registryRows<InFoal>("horsegpt_stallion_in_foal", { p_stallion: name }),
    registryRows<PriceStat>("horsegpt_sale_price_stats", { p_sire: name }),
    searchSires(name).catch(() => ({ rows: [], state: "error" as const })),
  ]);
  const members = mem.rows.filter((m) => nameKey(m.name) === name);
  return {
    name, member: members[0] ?? null, members, memberState: mem.state,
    programs: progs.rows.map((p) => ({ ...p, year: String(p.year ?? "") })), programsState: progs.state,
    inFoal: foal.rows, inFoalState: foal.state,
    stats: stats.rows.map((s) => ({ ...s, year: Number(s.year), sold: num(s.sold), rno: num(s.rno), median_price: num(s.median_price), avg_price: num(s.avg_price), top_price: num(s.top_price) })),
    statsState: stats.state,
    sireKey: sires.rows.find((s) => nameKey(s.sire_name) === name)?.sire_key ?? null,
  };
}

// ---------- Incentive programs ----------

const fixProgram = (p: IncentiveProgram): IncentiveProgram => ({
  ...p, program_slug: p.program_slug || programSlug(p.program), stallion_count: num(p.stallion_count), foal_count: num(p.foal_count), payout_total: num(p.payout_total),
});

export async function listPrograms(): Promise<{ rows: IncentiveProgram[]; state: State; problem?: string }> {
  const r = await registryRows<IncentiveProgram>("horsegpt_incentive_programs", {});
  return { rows: r.rows.filter((p) => p.program).map(fixProgram), state: r.state, problem: r.problem };
}

export async function getProgram(slug: string): Promise<{
  program: IncentiveProgram | null; state: State; fees: Deadline<IncentiveFee>[]; feesState: State; stallions: RegistryStallion[]; stallionsState: State; stallionYear: number | null;
}> {
  const all = await listPrograms();
  const key = slug.toLowerCase().slice(0, 120);
  const program = all.rows.find((p) => p.program_slug === key || p.program.toLowerCase() === key || programSlug(p.program) === key) ?? null;
  if (!program) return { program: null, state: all.state, fees: [], feesState: all.state, stallions: [], stallionsState: all.state, stallionYear: null };
  const year = Number(String(program.last_year ?? "").slice(0, 4)) || null;
  const [fees, stallions] = await Promise.all([
    registryRows<IncentiveFee>("horsegpt_incentive_fees", { p_program: program.program }),
    registryRows<RegistryStallion>("horsegpt_stallions", { p_q: null, p_program: program.program, p_year: year, p_limit: 50, p_offset: 0 }),
  ]);
  return { program, state: "ok", fees: sortFees(fees.rows, todayIso()), feesState: fees.state, stallions: stallions.rows, stallionsState: stallions.state, stallionYear: year };
}

// ---------- Eligibility and nominations ----------

export type CheckHorse = { id: string; name: string; sire: string | null; foal_year: number | null };

/** My horses, for the "pick one of my horses" list. */
export async function myHorsesForCheck(): Promise<{ rows: CheckHorse[]; state: State; signedIn: boolean }> {
  const sb = await supabaseServer();
  const { data: u } = await sb.auth.getUser().catch(() => ({ data: { user: null } }));
  if (!u.user) return { rows: [], state: "ok", signedIn: false };
  const r = await loadRows<CheckHorse>(sb.from("animals").select("id,name,sire,foal_year").eq("owner_id", u.user.id).order("name").limit(200));
  return { rows: r.rows.map((h) => ({ id: h.id, name: h.name, sire: h.sire ?? null, foal_year: num(h.foal_year) })), state: r.state, signedIn: true };
}

export type CheckResult = { row: EligibilityRow; next: Deadline<IncentiveFee> | null; slug: string | null };

export async function checkEligibility(horse: string, sire: string, foalYear: number | null): Promise<{ rows: CheckResult[]; state: State; problem?: string }> {
  const r = await registryRows<EligibilityRow>("horsegpt_incentive_eligibility", { p_horse: cap(horse, 120) || null, p_sire: cap(sire, 120) || null, p_foal_year: foalYear });
  if (r.state !== "ok") return { rows: [], state: r.state, problem: r.problem };
  const progs = await listPrograms();
  const today = todayIso();
  // For "sire enrolled, foal not nominated": the next foal nomination deadline and fee for that program.
  const rows = await Promise.all(r.rows.map(async (row): Promise<CheckResult> => {
    const fixed: EligibilityRow = { ...row, verdict: asVerdict(row.verdict), sire_years: Array.isArray(row.sire_years) ? row.sire_years.map(String) : [], payouts_count: num(row.payouts_count), payouts_total: num(row.payouts_total) };
    const slug = progs.rows.find((p) => p.program.toLowerCase() === row.program.toLowerCase())?.program_slug ?? null;
    let next: Deadline<IncentiveFee> | null = null;
    if (fixed.verdict === "sire_enrolled") {
      const fees = await registryRows<IncentiveFee>("horsegpt_incentive_fees", { p_program: row.program });
      next = nextDeadline(fees.rows, today, FOAL_NOMINATION);
    }
    return { row: fixed, next, slug };
  }));
  const order = { eligible: 0, sire_enrolled: 1, not_enrolled: 2 } as const;
  rows.sort((a, b) => order[asVerdict(a.row.verdict)] - order[asVerdict(b.row.verdict)] || a.row.program.localeCompare(b.row.program));
  return { rows, state: "ok" };
}

export type Nomination = { id: string; animal_id: string; program_name: string | null; year: number | null; paid_status: string; created_at: string };

export async function myNominations(animalId: string): Promise<Loaded<Nomination>> {
  if (!/^[0-9a-f-]{36}$/i.test(animalId)) return { rows: [], state: "ok" };
  const sb = await supabaseServer();
  return loadRows<Nomination>(sb.from("program_enrollments").select("id,animal_id,program_name,year,paid_status,created_at").eq("animal_id", animalId).order("created_at", { ascending: false }).limit(100));
}
