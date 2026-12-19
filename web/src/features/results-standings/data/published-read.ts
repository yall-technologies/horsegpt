import "server-only";
import { rpc, RegistryUnavailable } from "@/lib/registry";
import type { Src, Kind, Loaded, FindHit, ResultLine, EventHit, EventHead, Placing, Board, Standing, WpraSeason, PrcaSeason, PrcaSum, Discipline, Program, ProgramItem, Sale, Progeny, Payout, EventExtra } from "../domain/published-types";
import { FIELD, LIST } from "../config/limits";
import { oneLinePerRun } from "../domain/one-line-per-run";
import { readBucket } from "../domain/telemetry";
import { track } from "./telemetry";

// Published results from every source we hold (barrel, PRCA, roping, reining, cow horse, cutting, racing, English
// sport...), read through key-gated lookups in the results database (web/supabase/registry/20261216_horsegpt_results_read.sql).
// Every call returns { ok, data } or { ok: false, error } so screens can show a clear error state.

const num = (v: unknown) => (v == null || v === "" ? null : Number(v));

async function call<T>(fn: string, args: Record<string, string | number | null>, fix?: (r: T) => T): Promise<Loaded<T[]>> {
  const start = performance.now();
  try {
    const rows = await rpc<T[]>(fn, args);
    const ms = performance.now() - start;
    track("registry_read_ms", readBucket(ms), ms);
    return { ok: true, data: fix ? rows.map(fix) : rows };
  } catch (e) {
    const offline = e instanceof RegistryUnavailable && /not connected/.test(e.message);
    if (!offline) track("registry_errors", fn.replace(/^horsegpt_/, "").slice(0, FIELD.board));
    return { ok: false, offline, error: offline ? "Results aren't connected yet." : "Results didn't answer. Try again in a minute." };
  }
}

const fixMoney = <T extends { money?: number | null; results?: number | null }>(r: T): T => ({ ...r, money: num(r.money), results: num(r.results) } as T);
const fixLine = (r: ResultLine): ResultLine => ({ ...r, money: num(r.money), time_sec: num(r.time_sec), score: num(r.score) });
const fixPlacing = (r: Placing): Placing => ({ ...r, money: num(r.money), time_sec: num(r.time_sec), score: num(r.score) });


export const findResults = (q: string) => call<FindHit>("horsegpt_results_find", { p_q: q.slice(0, FIELD.query) }, fixMoney);
export const resultsFor = async (kind: Kind, src: Src, ref: string, limit = 300): Promise<Loaded<ResultLine[]>> => {
  const r = await call<ResultLine>("horsegpt_results_for", { p_kind: kind, p_src: src, p_ref: ref.slice(0, FIELD.name), p_limit: limit }, fixLine);
  return r.ok ? { ok: true, data: oneLinePerRun(r.data) } : r;
};
export const findEvents = (o: { q?: string; discipline?: string | null; year?: number | null; state?: string | null; limit?: number }) =>
  call<EventHit>("horsegpt_events_find", {
    p_q: (o.q ?? "").slice(0, FIELD.query), p_discipline: o.discipline || null, p_year: o.year ?? null, p_state: o.state || null, p_limit: o.limit ?? LIST.foundEvents,
  }, fixMoney);
export const getEvent = async (src: Src, ref: string): Promise<Loaded<EventHead | null>> => {
  const r = await call<EventHead>("horsegpt_event_get", { p_src: src, p_ref: ref.slice(0, FIELD.name) }, fixMoney);
  return r.ok ? { ok: true, data: r.data[0] ?? null } : r;
};
// Extra event details from every source we hold (registry 20261216m_event_details.sql). Null when the lookup isn't there yet.
export const eventExtra = async (src: Src, ref: string): Promise<EventExtra | null> => {
  if (src !== "barrel") return null;
  try {
    return (await rpc<EventExtra | null>("horsegpt_event_extra", { p_src: src, p_ref: ref.slice(0, FIELD.name) })) ?? null;
  } catch {
    return null;
  }
};
export const eventPlacings = (src: Src, ref: string) => call<Placing>("horsegpt_event_results", { p_src: src, p_ref: ref.slice(0, FIELD.name) }, fixPlacing);
export const standingsBoards = () => call<Board>("horsegpt_standings_boards", {}, (b) => ({ ...b, rows: Number(b.rows) }));
export const standings = (board: string, season: number) =>
  call<Standing>("horsegpt_standings", { p_board: board.slice(0, FIELD.board), p_season: season }, fixMoney);
// WPRA world-standings money by season for one barrel rider (official figure where WPRA publishes it).
export const wpraRiderSeasons = (ref: string) =>
  call<WpraSeason>("horsegpt_wpra_rider_seasons", { p_ref: ref.slice(0, FIELD.name) },
    (r) => ({ ...r, season: Number(r.season), money: num(r.money), our_sum: num(r.our_sum), rank: num(r.rank), results: num(r.results) }));
// PRCA: official world-standings total beside the sum of the rodeo results we hold (registry 20261216x).
export const prcaRiderSeasons = (ref: string) =>
  call<PrcaSeason>("horsegpt_prca_rider_seasons", { p_ref: ref.slice(0, FIELD.name) },
    (r) => ({ ...r, season: Number(r.season), official: num(r.official), rank: num(r.rank), our_sum: num(r.our_sum), inferred: num(r.inferred), rodeos: num(r.rodeos) }));
export const prcaBoardSums = (board: string, season: number) =>
  call<PrcaSum>("horsegpt_prca_board_sums", { p_board: board.slice(0, FIELD.board), p_season: season },
    (r) => ({ ...r, our_sum: Number(r.our_sum), inferred: Number(r.inferred), rodeos: Number(r.rodeos), official: Number(r.official) }));
export const disciplines = () =>
  call<Discipline>("horsegpt_disciplines", {}, (d) => ({ ...d, results: Number(d.results), events: Number(d.events) }));
export const findPrograms = (q: string) =>
  call<Program>("horsegpt_programs_find", { p_q: q.slice(0, FIELD.query) }, (p) => ({ ...p, fee_items: Number(p.fee_items), events: Number(p.events), payouts: Number(p.payouts) }));
export const programItems = (slug: string) => call<ProgramItem>("horsegpt_program_items", { p_slug: slug.slice(0, FIELD.name) });
export const findSales = (q: string) => call<Sale>("horsegpt_sales_find", { p_q: q.slice(0, FIELD.query) });
export const sireProgeny = (sire: string) =>
  call<Progeny>("horsegpt_sire_progeny", { p_sire: sire.slice(0, FIELD.name) }, (p) => ({ ...p, results: Number(p.results), money: num(p.money) }));
export const incentivePayouts = (horse: string, sire?: string) =>
  call<Payout>("horsegpt_incentive_payouts", { p_horse: horse.slice(0, FIELD.name), p_sire: sire ? sire.slice(0, FIELD.name) : null });


export type { Src, Kind, Loaded, FindHit, ResultLine, EventHit, EventHead, Placing, Board, Standing, WpraSeason, PrcaSeason, PrcaSum, Discipline, Program, ProgramItem, Sale, Progeny, Payout, EventExtra } from "../domain/published-types";
export { isSrc, isKind, prcaGapLabel, PRCA_EVENT, boardLabel, placeLabel } from "../domain/labels";
