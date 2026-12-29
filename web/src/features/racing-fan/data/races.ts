import "server-only";
import { cache } from "react";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";
import { FIELD_READ, RACES_READ } from "../config/limits";
import { byProgram, type Race, type Runner } from "../domain/race";

const RACE_COLS = "id,track,race_date,race_no,distance,surface,race_type,status,created_by,discipline,starts_at,tz,source,event_id,class_id,go_round,stream_url,replay_url,results_by";
const RUNNER_COLS = "id,card_id,program_no,horse_name,jockey,trainer,morning_line,scratched,finish_pos";
export type PickRow = {
  id: string; user_id: string; who: string | null; is_me: boolean; win_entry: string | null; place_entry: string | null; show_entry: string | null;
  exacta_first: string | null; exacta_second: string | null; note: string | null; updated_at: string;
};
export type FormLine = { entry_id: string; event_name: string; event_date: string | null; class_name: string | null; place: number | null; time_text: string | null; money_cents: number | null };
export type Share = { entry_id: string | null; picks: number | null; total: number };

const isId = (id: string) => /^[0-9a-f-]{36}$/i.test(id);

/** Races between two days: today and ahead soonest first, then the days gone by newest first. Each half has its own limit, so a full calendar never pushes out the nearest races. */
export async function listRaces(q: { from: string; to?: string; today: string; track?: string }): Promise<Loaded<Race>> {
  const { sb } = await db();
  const half = async (ahead: boolean): Promise<Loaded<Race>> => {
    if (ahead ? q.to && q.to < q.today : q.from >= q.today) return { rows: [], state: "ok" };
    let s = sb.from("race_cards").select(RACE_COLS).gte("race_date", ahead && q.from < q.today ? q.today : q.from);
    if (!ahead) s = s.lt("race_date", q.today);
    if (q.to) s = s.lte("race_date", q.to);
    if (q.track) s = s.ilike("track", q.track.replace(/[\\%_]/g, "\\$&"));
    return loadRows<Race>(s.order("race_date", { ascending: ahead }).order("starts_at", { ascending: ahead, nullsFirst: false }).order("track").order("race_no").order("id").limit(RACES_READ));
  };
  const [ahead, past] = await Promise.all([half(true), half(false)]);
  const bad = [ahead, past].find((r) => r.state !== "ok");
  return bad ? { rows: [], state: bad.state } : { rows: [...ahead.rows, ...past.rows], state: "ok" };
}
export async function racesByIds(ids: string[]): Promise<Loaded<Race>> {
  const { sb } = await db();
  return ids.length ? loadRows<Race>(sb.from("race_cards").select(RACE_COLS).in("id", [...new Set(ids)].slice(0, RACES_READ))) : { rows: [], state: "ok" };
}
export const oneRace = cache(async (id: string): Promise<{ state: Loaded<Race>["state"] | "none"; race: Race | null }> => {
  if (!isId(id)) return { state: "none", race: null };
  const { sb } = await db();
  const r = await loadRows<Race>(sb.from("race_cards").select(RACE_COLS).eq("id", id).limit(1));
  return { state: r.state === "ok" && !r.rows[0] ? "none" : r.state, race: r.rows[0] ?? null };
});
export async function runnersOf(cardId: string): Promise<Loaded<Runner>> {
  const { sb } = await db();
  const r = await loadRows<Runner>(sb.from("race_entries").select(RUNNER_COLS).eq("card_id", cardId).limit(FIELD_READ));
  return { ...r, rows: [...r.rows].sort(byProgram) };
}
/** Everybody's picks I may see: my own always, others once the race closes. */
export const picksOf = async (cardId: string) => loadRows<PickRow>((await db()).sb.rpc("race_card_picks", { p_card: cardId }));
export const formOf = async (cardId: string) => loadRows<FormLine>((await db()).sb.rpc("race_entry_form", { p_card: cardId }));
export const sharesOf = async (cardId: string) => loadRows<Share>((await db()).sb.rpc("race_pick_shares", { p_card: cardId }));
/** Is my pick here my best of the day? Null when that can't be read. */
export async function myBest(cardId: string): Promise<boolean | null> {
  const { sb, userId } = await db();
  const r = await loadRows<{ best: boolean }>(sb.from("race_picks").select("best").eq("card_id", cardId).eq("user_id", userId ?? "").limit(1));
  return r.state === "ok" ? r.rows[0]?.best ?? false : null;
}
/** Which of these races I already picked in. */
export async function pickedIn(ids: string[]): Promise<Set<string>> {
  const { sb, userId } = await db();
  if (!userId || !ids.length) return new Set();
  const parts = Array.from({ length: Math.ceil(ids.length / RACES_READ) }, (_, i) => ids.slice(i * RACES_READ, (i + 1) * RACES_READ));
  const got = await Promise.all(parts.map((part) => loadRows<{ card_id: string }>(sb.from("race_picks").select("card_id").eq("user_id", userId).in("card_id", part))));
  return new Set(got.flatMap((r) => r.rows.map((x) => x.card_id)));
}
export type Confirms = { agree: number; disagree: number; needed: number; mine: boolean | null };
export async function confirmsOf(cardId: string): Promise<Confirms | null> {
  return (await loadRows<Confirms>((await db()).sb.rpc("race_confirm_counts", { p_card: cardId }))).rows[0] ?? null;
}
/** Live video the show itself posted for this class or the whole show. */
export type ShowStream = { id: string; title: string; url: string; kind: string; is_live: boolean };
export async function showStreams(r: Race): Promise<ShowStream[]> {
  if (!r.event_id) return [];
  const { sb } = await db();
  return (await loadRows<ShowStream>(sb.from("event_streams").select("id,title,url,kind,is_live,class_id").eq("event_id", r.event_id).or(`class_id.is.null,class_id.eq.${r.class_id}`))).rows;
}
export type Followed = { card_id: string; entry_id: string; horse_name: string; rider_name: string | null; followed: string };
export const followedAhead = async (from: string) => loadRows<Followed>((await db()).sb.rpc("race_followed", { p_from: from }));
