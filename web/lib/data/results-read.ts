import "server-only";
import { rpc, RegistryUnavailable } from "@/lib/registry";
import { readCounted } from "@/lib/read-all";
import { sourceWords } from "@/lib/source-words";

// Published results from every source we hold (barrel, PRCA, roping, reining, cow horse, cutting, racing, English
// sport...), read through key-gated lookups in the results database (web/supabase/registry/20261216_horsegpt_results_read.sql).
// Every call returns { ok, data } or { ok: false, error } so screens can show a clear error state.

export type Src = "equine" | "barrel" | "prca";
export type Kind = "horse" | "rider";
export type Loaded<T> = { ok: true; data: T } | { ok: false; error: string; offline: boolean };

export type FindHit = { kind: Kind; src: Src; ref: string; name: string; detail: string | null; results: number | null; money: number | null };
export type ResultLine = {
  event_date: string | null; event_name: string | null; event_src: Src | null; event_ref: string | null; city: string | null; state: string | null;
  class_name: string | null; discipline: string | null; go_round: string | null; place: string | null; time_sec: number | null; score: number | null;
  money: number | null; horse: string | null; horse_ref: string | null; rider: string | null; rider_ref: string | null; sire: string | null;
  source_label: string | null; source_url: string | null;
};
export type EventHit = {
  src: Src; ref: string; name: string; start_date: string | null; end_date: string | null; city: string | null; state: string | null;
  discipline: string | null; results: number | null; money: number | null; source_url: string | null;
};
export type EventHead = EventHit & { venue: string | null };
export type Placing = {
  class_name: string | null; go_round: string | null; place: string | null; place_n: number | null; horse: string | null; horse_ref: string | null;
  rider: string | null; rider_ref: string | null; time_sec: number | null; score: number | null; money: number | null; source_url: string | null;
  division: string | null; total: number;
};
export type Board = { board: string; seasons: number[]; rows: number };
export type Standing = { rank: number; kind: Kind; src: Src; ref: string | null; name: string; detail: string | null; money: number | null; results: number | null };
export type WpraSeason = { season: number; money: number | null; official: boolean; our_sum: number | null; rank: number | null; results: number | null };
export type PrcaSeason = { season: number; event_code: string; official: number | null; rank: number | null; our_sum: number | null; inferred: number | null; rodeos: number | null };
export type PrcaSum = { ref: string; our_sum: number; inferred: number; rodeos: number; official: number };
export type Discipline = { id: string; name: string; family: string; results: number; events: number; first_year: number | null; last_year: number | null };
export type Program = { slug: string; name: string; years: string[] | null; fee_items: number; events: number; payouts: number };
export type ProgramItem = { kind: "fee" | "event"; year: string | null; label: string | null; amount: string | null; due: string | null; detail: string | null; source_url: string | null };
export type Sale = {
  horse: string | null; sire: string | null; dam: string | null; sex: string | null; price: string | null; currency: string | null; status: string | null;
  sale_name: string | null; sale_date: string | null; hip: string | null; consignor: string | null; buyer: string | null; source_label: string; source_url: string | null;
};
export type Progeny = { horse: string; src: Src; ref: string; discipline: string | null; dam: string | null; results: number; money: number | null; best_place: number | null; last_date: string | null };
export type Payout = {
  program: string | null; year: string | null; event: string | null; class_name: string | null; place: string | null; horse: string | null; rider: string | null;
  sire: string | null; dam: string | null; owner: string | null; time_or_score: string | null; payout: string | null; source_url: string | null;
};

const num = (v: unknown) => (v == null || v === "" ? null : Number(v));

export async function call<T>(fn: string, args: Record<string, string | number | null>, fix?: (r: T) => T): Promise<Loaded<T[]>> {
  try {
    const rows = await rpc<T[]>(fn, args);
    return { ok: true, data: fix ? rows.map(fix) : rows };
  } catch (e) {
    const offline = e instanceof RegistryUnavailable && /not connected/.test(e.message);
    return { ok: false, offline, error: offline ? "Results aren't connected yet." : "Results didn't answer. Try again in a minute." };
  }
}

export const fixMoney = <T extends { money?: number | null; results?: number | null }>(r: T): T => ({ ...r, money: num(r.money), results: num(r.results) } as T);
const fixLine = (r: ResultLine): ResultLine => ({ ...r, money: num(r.money), time_sec: num(r.time_sec), score: num(r.score), source_label: sourceWords(r.source_label) });
const fixPlacing = (r: Placing): Placing => ({ ...r, total: Number(r.total), money: num(r.money), time_sec: num(r.time_sec), score: num(r.score) });

export const isSrc = (s: string | undefined): s is Src => s === "equine" || s === "barrel" || s === "prca";
export const isKind = (s: string | undefined): s is Kind => s === "horse" || s === "rider";

export const findResults = (q: string) => call<FindHit>("horsegpt_results_find", { p_q: q.slice(0, 80) }, fixMoney);
export const resultsFor = (kind: Kind, src: Src, ref: string, limit = 300, offset = 0) =>
  call<ResultLine>("horsegpt_results_for", { p_kind: kind, p_src: src, p_ref: ref.slice(0, 120), p_limit: limit, ...(offset > 0 ? { p_offset: offset } : {}) }, fixLine);
export const findEvents = (o: { q?: string; discipline?: string | null; year?: number | null; state?: string | null; limit?: number }) =>
  call<EventHit>("horsegpt_events_find", {
    p_q: (o.q ?? "").slice(0, 80), p_discipline: o.discipline || null, p_year: o.year ?? null, p_state: o.state || null, p_limit: o.limit ?? 40,
  }, fixMoney);
export const getEvent = async (src: Src, ref: string): Promise<Loaded<EventHead | null>> => {
  const r = await call<EventHead>("horsegpt_event_get", { p_src: src, p_ref: ref.slice(0, 120) }, fixMoney);
  return r.ok ? { ok: true, data: r.data[0] ?? null } : r;
};
export type EventExtra = {
  platform: string | null;
  details: {
    name: string | null; venue: string | null; venue_address: string | null; arena: string | null; producer: string | null; association: string | null;
    start_date: string | null; end_date: string | null; city: string | null; state: string | null; total_entries: string | null; added_money: string | null;
    entry_fee: string | null; total_paid_out: string | null; num_classes: string | null; source_url: string | null;
  } | null;
  horses: { horse_key: string; reg_no: string | null; sire: string | null; dam: string | null; dam_sire: string | null; owner: string | null; breeder: string | null }[];
  riders: { rider_key: string; hometown: string | null; member_no: string | null }[];
  points?: { rider_key: string; time_sec: number | null; points: number | string }[];
};
// Extra event details from every source we hold (registry 20261216m_event_details.sql). Null when the lookup isn't there yet.
export const eventExtra = async (src: Src, ref: string): Promise<EventExtra | null> => {
  if (src !== "barrel") return null;
  try {
    return (await rpc<EventExtra | null>("horsegpt_event_extra", { p_src: src, p_ref: ref.slice(0, 120) })) ?? null;
  } catch {
    return null;
  }
};
const RUNS_AT_ONCE = 500;
/** Every run of one event, however big the show is (yalls-backend 20261224_records_11_event_runs.sql). */
export const eventPlacings = (src: Src, ref: string) => readCounted((limit, offset) =>
  call<Placing>("horsegpt_event_runs", { p_src: src, p_ref: ref.slice(0, 120), p_limit: limit, p_offset: offset }, fixPlacing), RUNS_AT_ONCE);
export const standingsBoards = () => call<Board>("horsegpt_standings_boards", {}, (b) => ({ ...b, rows: Number(b.rows) }));
export const standings = (board: string, season: number) =>
  call<Standing>("horsegpt_standings", { p_board: board.slice(0, 60), p_season: season }, fixMoney);
// WPRA world-standings money by season for one barrel rider (official figure where WPRA publishes it).
export const wpraRiderSeasons = (ref: string) =>
  call<WpraSeason>("horsegpt_wpra_rider_seasons", { p_ref: ref.slice(0, 120) },
    (r) => ({ ...r, season: Number(r.season), money: num(r.money), our_sum: num(r.our_sum), rank: num(r.rank), results: num(r.results) }));
// PRCA: official world-standings total beside the sum of the rodeo results we hold (registry 20261216x).
export const prcaRiderSeasons = (ref: string) =>
  call<PrcaSeason>("horsegpt_prca_rider_seasons", { p_ref: ref.slice(0, 120) },
    (r) => ({ ...r, season: Number(r.season), official: num(r.official), rank: num(r.rank), our_sum: num(r.our_sum), inferred: num(r.inferred), rodeos: num(r.rodeos) }));
export const prcaBoardSums = (board: string, season: number) =>
  call<PrcaSum>("horsegpt_prca_board_sums", { p_board: board.slice(0, 60), p_season: season },
    (r) => ({ ...r, our_sum: Number(r.our_sum), inferred: Number(r.inferred), rodeos: Number(r.rodeos), official: Number(r.official) }));
// Plain words for the gap between PRCA's official total and the rodeo results we hold.
export function prcaGapLabel(official: number, ours: number, usd: (n: number) => string): string {
  const d = Math.round((official - ours) * 100) / 100;
  if (d === 0) return "Matches the official total to the penny";
  return d > 0 ? `${usd(d)} less than official` : `${usd(-d)} more than official`;
}
export const disciplines = () =>
  call<Discipline>("horsegpt_disciplines", {}, (d) => ({ ...d, results: Number(d.results), events: Number(d.events) }));
export const findPrograms = (q: string) =>
  call<Program>("horsegpt_programs_find", { p_q: q.slice(0, 80) }, (p) => ({ ...p, fee_items: Number(p.fee_items), events: Number(p.events), payouts: Number(p.payouts) }));
export const programItems = (slug: string) => call<ProgramItem>("horsegpt_program_items", { p_slug: slug.slice(0, 120) });
export const findSales = (q: string) => call<Sale>("horsegpt_sales_find", { p_q: q.slice(0, 80) });
export const sireProgeny = (sire: string) =>
  call<Progeny>("horsegpt_sire_progeny", { p_sire: sire.slice(0, 120) }, (p) => ({ ...p, results: Number(p.results), money: num(p.money) }));
export const incentivePayouts = (horse: string, sire?: string) =>
  call<Payout>("horsegpt_incentive_payouts", { p_horse: horse.slice(0, 120), p_sire: sire ? sire.slice(0, 120) : null });

// Human labels for standings boards (prca_gb = PRCA barrel racing world standings, eq_reining = reining money by year...).
export const PRCA_EVENT: Record<string, string> = {
  aa: "All-around", bb: "Bareback riding", br: "Bull riding", gb: "Barrel racing", lb: "Breakaway roping", sb: "Saddle bronc riding",
  sr: "Steer roping", sw: "Steer wrestling", td: "Tie-down roping", tr: "Team roping",
};
export function boardLabel(board: string, names: Record<string, string> = {}): { title: string; group: string; note: string } {
  if (board.startsWith("prca_")) {
    const ev = PRCA_EVENT[board.slice(5)] ?? board.slice(5).toUpperCase();
    return { title: `PRCA ${ev}`, group: "Rodeo", note: "PRCA world standings as published (the official totals), money won in the season. Under each name we show the PRCA rodeo results we hold for that season and how far they are from the official total. PRCA counts some money its public results don't show, so the two can differ." };
  }
  if (board === "wpra_barrels") return { title: "WPRA barrel racing", group: "Rodeo", note: "WPRA world standings: money won at WPRA rodeos in the season (Oct 1 to Sep 30, NFR counts to the season it ends). Where WPRA publishes its standings we show its figure." };
  if (board === "barrel_horses") return { title: "Barrel horses", group: "Barrel racing", note: "Money won per horse in the season (Oct 1 to Sep 30, NFR counts to the season it ends) across every barrel source we hold. A run listed by two sources counts once." };
  if (board.startsWith("eq_")) {
    const id = board.slice(3);
    const name = names[id] ?? id.replace(/_/g, " ").replace(/^./, (m) => m.toUpperCase());
    return { title: name, group: "By discipline", note: `Money won per horse in ${name.toLowerCase()} in the year, from published results.` };
  }
  return { title: board, group: "Other", note: "" };
}

export function placeLabel(place: string | null): string {
  if (!place) return "Ran";
  const n = Number(place);
  if (!Number.isInteger(n) || n <= 0) return place;
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th";
  return `${n}${s}`;
}

/** "Go-round 2" for a numbered round; a named one (Average, Finals) by its name. */
export const roundLabel = (round: string | null) => (round && /^\d+$/.test(round) ? `Go-round ${round}` : round);
