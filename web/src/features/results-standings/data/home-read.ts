import "server-only";
import { getMe, supabaseServer } from "@core/supabase/server";
import type { TimelineLine } from "../domain/timeline";

// W50 reads for Results home: the member's runs and the placings of what they follow (timeline), the Live now row
// and their pins. Row security decides what each read returns; numbers come from Admin settings via the caller.
export type LiveEvent = { event_id: string; event_name: string; city: string | null; starts_on: string | null; slug: string | null;
  lines: number; unofficial: number; last_posted: string; watchers: number };
export type Pin = { target_kind: string; target_ref: string; target_label: string; pin_order: number };
export type Followed = { target_kind: string; target_ref: string; target_label: string; pin_order: number | null };

type Run = { id: string; horse_name: string | null; rider_name: string | null; event_name: string | null; class_name: string | null;
  run_on: string; place: number | null; time_text: string | null; money_cents: number; discipline: string | null;
  division: string | null; source: string; verification: string; matched_result_id: string | null };
type Placing = { id: string; place: number | null; time_text: string | null; money_cents: number; horse_name: string | null;
  rider_name: string | null; animal_id: string | null; rider_profile_id: string | null; division: string | null; status: string;
  as_of: string; events: { name: string | null; starts_on: string | null } | null;
  classes: { name: string | null; discipline: string | null } | null; data_sources: { name: string | null } | null };

const RUN = "id,horse_name,rider_name,event_name,class_name,run_on,place,time_text,money_cents,discipline,division,source,verification,matched_result_id";
const PLACING = "id,place,time_text,money_cents,horse_name,rider_name,animal_id,rider_profile_id,division,status,as_of,events(name,starts_on),classes(name,discipline),data_sources(name)";
const UUID = /^[0-9a-f-]{36}$/i;

const fromRun = (r: Run): TimelineLine => ({
  key: r.matched_result_id ?? `run:${r.id}`, at: r.run_on, why: "mine", whyLabel: null, horse: r.horse_name, rider: r.rider_name,
  event: r.event_name, className: r.class_name, place: r.place, timeText: r.time_text, moneyCents: r.money_cents,
  discipline: r.discipline, level: r.division, association: r.source, status: r.verification,
});
const fromPlacing = (label: (p: Placing) => string | null) => (p: Placing): TimelineLine => ({
  key: p.id, at: p.events?.starts_on ?? p.as_of, why: "following", whyLabel: label(p), horse: p.horse_name, rider: p.rider_name,
  event: p.events?.name ?? null, className: p.classes?.name ?? null, place: p.place, timeText: p.time_text, moneyCents: p.money_cents,
  discipline: p.classes?.discipline ?? null, level: p.division, association: p.data_sources?.name ?? null, status: p.status,
});

export async function myFollowed(): Promise<Followed[]> {
  const sb = await supabaseServer(), uid = (await getMe())?.userId;
  if (!uid) return [];
  const { data } = await sb.from("result_follows").select("target_kind,target_ref,target_label,pin_order").eq("member_id", uid)
    .order("pin_order", { ascending: true, nullsFirst: false }).order("created_at", { ascending: false });
  return (data ?? []) as Followed[];
}

export const pinsOf = (f: Followed[]): Pin[] => f.filter((x): x is Pin => x.pin_order != null);

// The member's own runs plus placings of followed horses and riders (by linked id, else by the name followed).
export async function timelineSources(limit: number, followed: Followed[]): Promise<{ ok: boolean; lists: TimelineLine[][] }> {
  const sb = await supabaseServer(), uid = (await getMe())?.userId;
  if (!uid) return { ok: true, lists: [] };
  const of = (kind: string) => followed.filter((f) => f.target_kind === kind);
  const ids = (kind: string) => of(kind).map((f) => f.target_ref).filter((r) => UUID.test(r));
  const names = (kind: string) => of(kind).filter((f) => !UUID.test(f.target_ref)).map((f) => f.target_label);
  const labelFor = (p: Placing) =>
    of("horse").find((f) => f.target_ref === p.animal_id || f.target_label.toLowerCase() === (p.horse_name ?? "").toLowerCase())?.target_label
    ?? of("rider").find((f) => f.target_ref === p.rider_profile_id || f.target_label.toLowerCase() === (p.rider_name ?? "").toLowerCase())?.target_label ?? null;
  const placings = (col: string, vals: string[]) => vals.length
    ? sb.from("results").select(PLACING).in(col, vals).order("updated_at", { ascending: false }).limit(limit)
    : Promise.resolve({ data: [], error: null });
  const [runs, ...follow] = await Promise.all([
    sb.from("app_runs").select(RUN).eq("owner_id", uid).order("run_on", { ascending: false }).limit(limit),
    placings("animal_id", ids("horse")), placings("horse_name", names("horse")),
    placings("rider_profile_id", ids("rider")), placings("rider_name", names("rider")),
  ]);
  const ok = !runs.error && follow.every((q) => !q.error);
  return {
    ok,
    lists: [((runs.data ?? []) as Run[]).map(fromRun), ...follow.map((q) => ((q.data ?? []) as unknown as Placing[]).map(fromPlacing(labelFor)))],
  };
}

export async function liveNow(limit: number): Promise<{ ok: boolean; rows: LiveEvent[] }> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("results_live_now" as never, { p_limit: limit } as never);
  return { ok: !error, rows: ((data ?? []) as LiveEvent[]).map((r) => ({ ...r, lines: Number(r.lines), unofficial: Number(r.unofficial), watchers: Number(r.watchers) })) };
}
