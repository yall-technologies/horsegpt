import "server-only";
import { addDays, todayIn, ymdIn, zonedToUtc } from "@/lib/care-dates";
import { wasOf, type ItemHistory } from "@/lib/feed-deep";
import type { FeedItem, FeedPlan } from "@/lib/barn-shared";
import { type RoundItem, type RoundList, type RoundTick, problemTitle, plainNote } from "@/lib/rounds";
import { type FlagRecord, type Rect, type PlaceGeo, type Group, type Stay, withRestTarget } from "@/lib/barn-map";
import { type Entry, type Shift, handoffBody, isHandoff, handoffText } from "@/lib/barn-hours";
import { getTz } from "@core/config/tz";
import { addCareRecord, listCareRecords, listHorses, type Horse } from "./care";
import { db, savedError, type Saved } from "@core/data/db";
import { barnTeam, friendly, myBarns } from "./barn-team";
import { loadRows, type Loaded } from "@core/data/safe";
import { calendarRangeCached } from "./calendar";

// Deeper barn tools: feed history, gradual switches, per-horse rounds, barn map, turnout flags, shifts, time clock, hand-offs.
// Only existing tables and functions (20261216130000_horsegpt_barn_care.sql). Extra fields live in existing jsonb columns:
//   feed_items.nutrients {replaces, was:{...}, gradual:{step,of,pct}}  checklists.items [{key,label,perHorse,due}]
//   checklist_ticks item_key "<item>_h<horse code>" for one horse's tick  care_records (barn, turnout_note) details.flags
//   calendar_events kind 'shift' (staff area) for shifts, kind 'problem' for a round problem  barn_messages "Hand-off: ..."
const SIGN_IN = { ok: false as const, error: "Sign in again to save." };
const num = (v: unknown) => (v == null || v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : null);
const isUuid = (s: string | null | undefined) => !!s && /^[0-9a-f-]{36}$/i.test(s);
async function write(call: PromiseLike<{ data?: unknown; error: { code?: string; message?: string } | null }>, where: string): Promise<Saved> {
  const { userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await call;
  if (error) return savedError(error, where);
  const row = Array.isArray(data) ? data[0] : data;
  return { ok: true, id: String((row as { id?: string } | null)?.id ?? "") };
}

/** Names of the people on a barn (empty if the member may not see the team list). */
export async function nameMap(barn: string | null): Promise<Map<string, string>> {
  const m = new Map<string, string>();
  if (!barn) return m;
  const t = await barnTeam(barn);
  for (const r of t.rows) m.set(r.user_id, r.display_name);
  return m;
}
export async function myBarnId(): Promise<string | null> {
  const b = await myBarns();
  return b.rows[0]?.barn_id ?? null;
}

// ---------------------------------------------------------------- feed
type ItemRow = { id: string; plan_id: string; kind: string; product: string; amount: number | null; unit: string | null; soaked: boolean; starts_on: string | null; stops_on: string | null; nutrients: Record<string, unknown> | null; created_by: string | null; created_at: string };
export async function feedHistory(): Promise<Loaded<ItemHistory>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const tz = await getTz();
  const r = await loadRows<ItemRow>(sb.from("feed_items").select("id,plan_id,kind,product,amount,unit,soaked,starts_on,stops_on,nutrients,created_by,created_at").order("created_at", { ascending: false }).limit(3000));
  return {
    state: r.state,
    rows: r.rows.map((x) => {
      const n = x.nutrients ?? {};
      const was = n.was as { product?: string; amount?: unknown; unit?: string | null; soaked?: boolean } | undefined;
      const g = n.gradual as { step?: number; of?: number; pct?: number } | undefined;
      return {
        id: x.id, planId: x.plan_id, kind: x.kind, product: x.product, amount: num(x.amount), unit: x.unit, soaked: x.soaked, startsOn: x.starts_on, stopsOn: x.stops_on,
        createdOn: ymdIn(x.created_at, tz), createdBy: x.created_by, replaces: typeof n.replaces === "string" ? n.replaces : null,
        was: was?.product ? { product: was.product, amount: num(was.amount), unit: was.unit ?? null, soaked: !!was.soaked } : null,
        gradual: g?.step && g?.of ? { step: g.step, of: g.of, pct: g.pct ?? 0 } : null,
      };
    }),
  };
}
export type FeedTickInfo = { planId: string; doneBy: string | null; doneAt: string | null };
export async function feedTicksOn(date: string): Promise<FeedTickInfo[]> {
  const { sb, userId } = await db();
  if (!userId) return [];
  const r = await loadRows<{ plan_id: string; done_by: string | null; done_at: string | null }>(sb.from("feed_ticks").select("plan_id,done_by,done_at").eq("on_date", date).limit(2000));
  return r.rows.map((t) => ({ planId: t.plan_id, doneBy: t.done_by, doneAt: t.done_at }));
}

/** Change one feed item: the old one stops yesterday, a new one starts today and remembers what it replaced (so the board can say what changed and who did it). */
export async function changeFeedItem(id: string, v: { product: string; amount: number | null; unit: string | null; soaked: boolean; kind: string }): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const tz = await getTz();
  const today = todayIn(tz);
  const got = await sb.from("feed_items").select("id,plan_id,kind,product,amount,unit,soaked,starts_on,created_at").eq("id", id).limit(1);
  const old = (got.data?.[0] ?? null) as { id: string; plan_id: string; kind: string; product: string; amount: number | null; unit: string | null; soaked: boolean; starts_on: string | null; created_at: string } | null;
  if (got.error || !old) return { ok: false, error: "That feed item isn't there any more. Reload the page." };
  const nutrients = { replaces: old.id, was: wasOf({ product: old.product, amount: num(old.amount), unit: old.unit, soaked: old.soaked }) };
  const ins = await write(sb.from("feed_items").insert({ plan_id: old.plan_id, kind: v.kind, product: v.product, amount: v.amount, unit: v.unit, soaked: v.soaked, starts_on: today, nutrients }).select("id").single(), "changeFeedItem");
  if (!ins.ok) return ins;
  return (await stopItem(old, today, true)) ?? ins;
}
async function stopItem(old: { id: string; starts_on: string | null; created_at: string }, today: string, keepRow: boolean): Promise<Saved | null> {
  const { sb } = await db();
  const yesterday = addDays(today, -1);
  // An item that started today has no earlier day to keep: take it off completely.
  const createdToday = ymdIn(old.created_at, await getTz()) === today && (!old.starts_on || old.starts_on >= today);
  if ((old.starts_on && old.starts_on > yesterday) || createdToday) { const d = await sb.from("feed_items").delete().eq("id", old.id); return d.error ? savedError(d.error, "stopItem delete") : keepRow ? null : { ok: true, id: old.id }; }
  const u = await sb.from("feed_items").update({ stops_on: yesterday }).eq("id", old.id);
  return u.error ? savedError(u.error, "stopItem") : keepRow ? null : { ok: true, id: old.id };
}
/** Take a feed item off from today on. It stays in the history for 3 days as "stopped". */
export async function stopFeedItem(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const today = todayIn(await getTz());
  const got = await sb.from("feed_items").select("id,starts_on,created_at").eq("id", id).limit(1);
  const old = got.data?.[0] as { id: string; starts_on: string | null; created_at: string } | undefined;
  if (got.error || !old) return { ok: false, error: "That feed item isn't there any more. Reload the page." };
  return (await stopItem(old, today, false)) ?? { ok: true, id };
}

/** Today's feed plans: only the items that count today (not stopped, not starting later), and how many dated steps are still to come. */
export async function feedPlansToday(today: string): Promise<Loaded<FeedPlan & { upcoming: number }>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const p = await loadRows<{ id: string; animal_id: string; feeding_time: string; notes: string | null }>(sb.from("feed_plans").select("id,animal_id,feeding_time,notes").limit(1000));
  if (p.state !== "ok" || !p.rows.length) return { rows: [], state: p.state };
  const i = await loadRows<ItemRow & { notes: string | null }>(sb.from("feed_items").select("id,plan_id,kind,product,amount,unit,soaked,starts_on,stops_on,notes,created_at").in("plan_id", p.rows.map((x) => x.id)).order("created_at").limit(5000));
  const live = (x: ItemRow) => (!x.starts_on || x.starts_on <= today) && (!x.stops_on || x.stops_on >= today);
  return { state: i.state === "error" ? "error" : "ok", rows: p.rows.map((x) => ({
    id: x.id, animalId: x.animal_id, time: x.feeding_time, notes: x.notes,
    items: i.rows.filter((it) => it.plan_id === x.id && live(it)).map((it): FeedItem => ({ id: it.id, planId: it.plan_id, kind: it.kind, product: it.product, amount: num(it.amount), unit: it.unit, soaked: it.soaked, notes: it.notes })),
    upcoming: i.rows.filter((it) => it.plan_id === x.id && it.starts_on && it.starts_on > today).length })) };
}

type GradualInput = { animalId: string; oldProduct: string; to: { kind: string; product: string; amount: number; unit: string | null }; days: number; start: string };
/** Write a gradual switch as dated feed items on every feeding that has the old feed. */
export async function applyGradual(i: GradualInput, plan: (from: { kind: string; product: string; amount: number; unit: string | null; soaked: boolean }) => { rows: { role: string; kind: string; product: string; amount: number; unit: string | null; soaked: boolean; startsOn: string; stopsOn: string | null; step: number; pct: number }[]; steps: number; oldStopsOn: string }): Promise<Saved<number>> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const plans = await sb.from("feed_plans").select("id").eq("animal_id", i.animalId);
  if (plans.error) return savedError(plans.error, "gradual plans");
  const ids = ((plans.data ?? []) as { id: string }[]).map((p) => p.id);
  if (!ids.length) return { ok: false, error: "This horse has no feed plan yet." };
  const its = await sb.from("feed_items").select("id,plan_id,kind,product,amount,unit,soaked,starts_on,stops_on").in("plan_id", ids);
  if (its.error) return savedError(its.error, "gradual items");
  const olds = ((its.data ?? []) as { id: string; plan_id: string; kind: string; product: string; amount: number | null; unit: string | null; soaked: boolean; starts_on: string | null; stops_on: string | null }[])
    .filter((x) => x.product.toLowerCase() === i.oldProduct.toLowerCase() && (!x.stops_on || x.stops_on >= i.start));
  if (!olds.length) return { ok: false, error: `${i.oldProduct} isn't on this horse's plan.` };
  let made = 0;
  for (const o of olds) {
    const p = plan({ kind: o.kind, product: o.product, amount: num(o.amount) ?? 0, unit: o.unit, soaked: o.soaked });
    const rows = p.rows.map((r) => ({
      plan_id: o.plan_id, kind: r.kind, product: r.product, amount: r.amount, unit: r.unit, soaked: r.soaked, starts_on: r.startsOn, stops_on: r.stopsOn,
      nutrients: { gradual: { step: r.step, of: p.steps, pct: r.pct }, ...(r.role === "new" ? { replaces: o.id } : {}) },
      notes: `Switching from ${o.product} to ${i.to.product}`.slice(0, 500),
    }));
    if (rows.length) { const ins = await sb.from("feed_items").insert(rows).select("id"); if (ins.error) return savedError(ins.error, "gradual insert"); made += rows.length; }
    if (o.starts_on && o.starts_on > p.oldStopsOn) { const d = await sb.from("feed_items").delete().eq("id", o.id); if (d.error) return savedError(d.error, "gradual delete"); }
    else { const u = await sb.from("feed_items").update({ stops_on: p.oldStopsOn }).eq("id", o.id); if (u.error) return savedError(u.error, "gradual stop"); }
  }
  return { ok: true, id: made };
}

// ---------------------------------------------------------------- rounds
type ListRow = { id: string; name: string; time_of_day: string | null; days: number[] | null; items: RoundItem[] | null; active: boolean; barn_id: string | null };
export async function roundLists(): Promise<Loaded<RoundList>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const r = await loadRows<ListRow>(sb.from("checklists").select("id,name,time_of_day,days,items,active,barn_id").order("created_at").limit(100));
  return { state: r.state, rows: r.rows.map((x) => ({ id: x.id, name: x.name, timeOfDay: x.time_of_day, days: x.days ?? [0, 1, 2, 3, 4, 5, 6], items: Array.isArray(x.items) ? x.items : [], active: x.active, barnId: x.barn_id })) };
}
export async function roundTicks(from: string, to: string): Promise<Loaded<RoundTick>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const r = await loadRows<{ checklist_id: string; item_key: string; on_date: string; note: string | null; something_different: boolean; done_by: string | null; done_at: string | null }>(
    sb.from("checklist_ticks").select("checklist_id,item_key,on_date,note,something_different,done_by,done_at").gte("on_date", from).lte("on_date", to).order("done_at", { ascending: false }).limit(8000));
  return { state: r.state, rows: r.rows.map((t) => ({ checklistId: t.checklist_id, itemKey: t.item_key, onDate: t.on_date, note: t.note, different: t.something_different, doneBy: t.done_by, doneAt: t.done_at })) };
}
export async function saveRound(id: string | null, v: { name: string; timeOfDay: string | null; days: number[]; items: RoundItem[] }): Promise<Saved> {
  const { sb } = await db();
  const row = { name: v.name, time_of_day: v.timeOfDay, days: v.days, items: v.items };
  if (id) return write(sb.from("checklists").update({ ...row, updated_at: new Date().toISOString() }).eq("id", id).select("id"), "saveRound");
  const barn = await myBarnId();
  return write(sb.from("checklists").insert({ ...row, barn_id: barn }).select("id").single(), "saveRound");
}
/** Tick (or untick) one horse on a per-horse item. The tick is saved under the item's key plus a short horse code. */
export async function tickHorse(checklist: string, key: string, on: boolean, date: string, p: { problem: boolean; note: string | null }): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  if (!on) {
    const d = await sb.from("checklist_ticks").delete().eq("checklist_id", checklist).eq("item_key", key).eq("on_date", date);
    return d.error ? savedError(d.error, "untickHorse") : { ok: true, id: key };
  }
  const ins = await sb.from("checklist_ticks").insert({ checklist_id: checklist, item_key: key, on_date: date, note: p.note, something_different: p.problem });
  if (ins.error && ins.error.code !== "23505") return savedError(ins.error, "tickHorse");
  return { ok: true, id: key };
}
/** Something wrong with a horse: a note on its record, a message to its owner, and an item on the owner's list in the app. */
export async function reportProblem(o: { animalId: string; round: string; item: string; note: string; photo: boolean; barnId: string | null; date: string }): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const title = problemTitle(o.round, o.item);
  const body = `${plainNote(o.note) || "Something looked wrong."}${o.photo ? " (A photo was taken: look in the horse's photos.)" : ""}`;
  const rec = await addCareRecord({ animalId: o.animalId, area: "barn", kind: "daily_care_note", title, date: o.date, details: { findings: body } });
  const owner = await sb.from("animals").select("owner_id,name,barn_name").eq("id", o.animalId).limit(1);
  const a = owner.data?.[0] as { owner_id?: string; name?: string; barn_name?: string | null } | undefined;
  const horse = a?.barn_name || a?.name || "A horse";
  let told = false;
  if (a?.owner_id && a.owner_id !== userId) {
    told = true;
    const tz = await getTz();
    if (o.barnId) await sb.rpc("barn_message_send", { p_barn: o.barnId, p_body: `${horse}: ${title}. ${body}`.slice(0, 4000), p_to: a.owner_id, p_animal: o.animalId });
    await sb.from("calendar_events").insert({ barn_id: o.barnId, animal_id: o.animalId, area_code: "barn", kind: "problem", title: `${horse}: ${title}`.slice(0, 200), notes: body.slice(0, 2000), starts_at: zonedToUtc(o.date, new Date().toLocaleTimeString("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit" }), tz), all_day: false, tz, assignees: [a.owner_id], visibility: "shared" });
  }
  return rec.ok ? { ok: true, id: told ? "told" : "noted" } : rec;
}

// ---------------------------------------------------------------- places and turnout
export async function placesGeo(barn: string): Promise<Loaded<PlaceGeo>> {
  const { sb } = await db();
  const r = await loadRows<{ id: string; name: string; kind: string; capacity: number | null; notes: string | null; map_x: number | null; map_y: number | null; map_w: number | null; map_h: number | null }>(
    sb.from("barn_places").select("id,name,kind,capacity,notes,map_x,map_y,map_w,map_h").eq("barn_id", barn).order("name").limit(500));
  return { state: r.state, rows: r.rows.map((p) => ({ id: p.id, name: p.name, kind: p.kind, capacity: p.capacity, notes: p.notes,
    rect: p.map_x != null && p.map_y != null && p.map_w != null && p.map_h != null ? { x: Number(p.map_x), y: Number(p.map_y), w: Number(p.map_w), h: Number(p.map_h) } : null })) };
}
export async function savePlaceRect(id: string, r: Rect): Promise<Saved> {
  const { sb } = await db();
  return write(sb.from("barn_places").update({ map_x: r.x, map_y: r.y, map_w: r.w, map_h: r.h }).eq("id", id).select("id"), "savePlaceRect");
}
export async function savePlaceFull(barn: string, id: string | null, v: { name: string; kind: string; capacity: number | null; notes: string | null; restDays: number | null }): Promise<Saved> {
  const { sb } = await db();
  const notes = v.kind === "pasture" || v.kind === "paddock" ? withRestTarget(v.notes, v.restDays) : v.notes;
  return id ? write(sb.from("barn_places").update({ name: v.name, kind: v.kind, capacity: v.capacity, notes }).eq("id", id).select("id"), "savePlaceFull")
    : write(sb.from("barn_places").insert({ barn_id: barn, name: v.name, kind: v.kind, capacity: v.capacity, notes }).select("id").single(), "savePlaceFull");
}
export async function turnoutFlags(): Promise<FlagRecord[]> {
  const r = await listCareRecords({ areas: ["barn"], kinds: ["turnout_note"], limit: 500 });
  return r.rows.map((x) => ({ animalId: x.animalId, date: x.date, createdAt: x.createdAt, flags: Array.isArray((x.details as { flags?: unknown }).flags) ? ((x.details as { flags: unknown[] }).flags.map(String)) : [] }));
}
export async function saveHorseFlags(animalId: string, flags: string[], date: string): Promise<Saved> {
  return addCareRecord({ animalId, area: "barn", kind: "turnout_note", title: flags.length ? "Turnout notes" : "Turnout notes cleared", date, details: { flags } as never });
}

// ---------------------------------------------------------------- team: shifts, clock, hand-offs
type Occ = { event_id: string; occurs_at: string; ends_at: string | null; title: string; kind: string; assignees: string[] | null; status: string };
export async function listShifts(barn: string, weekStart: string): Promise<Loaded<Shift>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const tz = await getTz();
  const r = await loadRows<Occ>(calendarRangeCached({ p_from: `${addDays(weekStart, -1)}T00:00:00Z`, p_to: `${addDays(weekStart, 8)}T00:00:00Z`, p_barn: barn, p_animals: null, p_areas: ["staff"] }));
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const hm = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit" });
  return { state: r.state, rows: r.rows.filter((x) => x.kind === "shift" && x.status !== "cancelled" && days.includes(ymdIn(x.occurs_at, tz)))
    .map((x) => ({ eventId: x.event_id, userIds: x.assignees ?? [], date: ymdIn(x.occurs_at, tz), start: hm(x.occurs_at), end: x.ends_at ? hm(x.ends_at) : null, title: x.title })).sort((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`)) };
}
export async function addShift(i: { barn: string; date: string; start: string; end: string; assignees: string[]; title: string; repeatWeekly: boolean }): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const tz = await getTz();
  const { data, error } = await sb.from("calendar_events").insert({
    barn_id: i.barn, animal_id: null, area_code: "staff", kind: "shift", title: i.title.slice(0, 200) || "Shift", starts_at: zonedToUtc(i.date, i.start, tz), ends_at: zonedToUtc(i.date, i.end, tz),
    all_day: false, tz, assignees: i.assignees.slice(0, 20), visibility: "shared", repeat_freq: i.repeatWeekly ? "weekly" : "none", repeat_interval: 1,
  }).select("id").single();
  if (error || !data) return { ok: false, error: friendly(error?.message, "That didn't save. You may need edit access at this barn.") };
  return { ok: true, id: (data as { id: string }).id };
}
export async function deleteEvent(id: string): Promise<Saved> {
  const { sb } = await db();
  return write(sb.from("calendar_events").delete().eq("id", id).select("id"), "deleteEvent");
}
export async function clockOpen(barn: string): Promise<{ since: string } | null> {
  const { sb, userId } = await db();
  if (!userId) return null;
  const r = await loadRows<{ clock_in: string }>(sb.from("time_entries").select("clock_in").eq("barn_id", barn).eq("user_id", userId).is("clock_out", null).limit(1));
  return r.rows[0] ? { since: r.rows[0].clock_in } : null;
}
export async function clockIn(barn: string, note: string | null): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.rpc("clock_in", { p_barn: barn, p_note: note });
  return error ? { ok: false, error: friendly(error.message) } : { ok: true, id: barn };
}
export async function clockOut(barn: string): Promise<Saved<number>> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.rpc("clock_out", { p_barn: barn });
  return error ? { ok: false, error: friendly(error.message) } : { ok: true, id: Number(data ?? 0) };
}
export async function timeEntries(barn: string, from: string, to: string): Promise<Loaded<Entry>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const r = await loadRows<{ user_id: string; clock_in: string; clock_out: string | null }>(
    sb.from("time_entries").select("user_id,clock_in,clock_out").eq("barn_id", barn).gte("clock_in", `${addDays(from, -1)}T00:00:00Z`).lte("clock_in", `${addDays(to, 1)}T23:59:59Z`).order("clock_in").limit(5000));
  return { state: r.state, rows: r.rows.map((e) => ({ userId: e.user_id, clockIn: e.clock_in, clockOut: e.clock_out })) };
}
export type Handoff = { id: string; by: string; at: string; text: string };
export async function listHandoffs(barn: string): Promise<Handoff[]> {
  const { sb, userId } = await db();
  if (!userId) return [];
  const r = await loadRows<{ id: string; sender_id: string; body: string; created_at: string; to_user_id: string | null }>(
    sb.from("barn_messages").select("id,sender_id,body,created_at,to_user_id").eq("barn_id", barn).is("to_user_id", null).like("body", "Hand-off:%").order("created_at", { ascending: false }).limit(20));
  return r.rows.filter((m) => isHandoff(m.body)).map((m) => ({ id: m.id, by: m.sender_id, at: m.created_at, text: handoffText(m.body) }));
}
export async function sendHandoff(barn: string, text: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.rpc("barn_message_send", { p_barn: barn, p_body: handoffBody(text), p_to: null, p_animal: null });
  return error ? { ok: false, error: friendly(error.message) } : { ok: true, id: barn };
}

// ---------------------------------------------------------------- chores: claim, series, one date
export async function claimChore(eventId: string, claim: boolean): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const got = await sb.from("calendar_events").select("assignees").eq("id", eventId).limit(1);
  const cur = ((got.data?.[0] as { assignees?: string[] } | undefined)?.assignees ?? []) as string[];
  const next = claim ? [...new Set([...cur, userId])] : cur.filter((x) => x !== userId);
  const u = await sb.from("calendar_events").update({ assignees: next.slice(0, 20) }).eq("id", eventId).select("id");
  if (u.error) return { ok: false, error: friendly(u.error.message) };
  if (!u.data?.length) return { ok: false, error: "You can't take this one. Ask a manager to assign it to you." };
  return { ok: true, id: eventId };
}
export type SeriesEdit = { title: string; time: string | null; notes: string | null; assignees: string[]; repeat: "none" | "daily" | "weekly"; byday: number[] };
export async function editChoreSeries(eventId: string, v: SeriesEdit, firstDate: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const tz = await getTz();
  const patch: Record<string, unknown> = { title: v.title.slice(0, 200), notes: v.notes, assignees: v.assignees.slice(0, 20), repeat_freq: v.repeat, repeat_byday: v.repeat === "weekly" && v.byday.length ? v.byday : null, all_day: !v.time };
  if (v.time) patch.starts_at = zonedToUtc(firstDate, v.time, tz);
  return write(sb.from("calendar_events").update(patch).eq("id", eventId).select("id"), "editChoreSeries");
}
/** Change one date only: that date is skipped and a one-time chore with the new details is added. */
export async function editChoreOnce(eventId: string, at: string, v: SeriesEdit, date: string, barn: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const tz = await getTz();
  const ins = await sb.from("calendar_events").insert({ barn_id: barn, animal_id: null, area_code: "barn", kind: "chore", title: v.title.slice(0, 200), notes: v.notes, starts_at: zonedToUtc(date, v.time, tz), all_day: !v.time, tz, assignees: v.assignees.slice(0, 20), visibility: "shared", repeat_freq: "none", repeat_interval: 1 }).select("id").single();
  if (ins.error) return { ok: false, error: friendly(ins.error.message, "That didn't save. You may need edit access at this barn.") };
  const sk = await sb.rpc("calendar_complete", { p_event: eventId, p_occurs_at: at, p_action: "skip", p_note: "Changed for this day only" });
  return sk.error ? { ok: false, error: friendly(sk.error.message) } : { ok: true, id: String((ins.data as { id: string }).id) };
}
export async function skipChoreOnce(eventId: string, at: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const r = await sb.rpc("calendar_complete", { p_event: eventId, p_occurs_at: at, p_action: "skip" });
  return r.error ? { ok: false, error: friendly(r.error.message) } : { ok: true, id: eventId };
}
export type ChoreSeries = { eventId: string; title: string; repeat: string; byday: number[]; interval: number; assignees: string[]; startsAt: string; notes: string | null };
export async function choreSeries(barn: string): Promise<ChoreSeries[]> {
  const { sb, userId } = await db();
  if (!userId) return [];
  const r = await loadRows<{ id: string; title: string; repeat_freq: string; repeat_byday: number[] | null; repeat_interval: number; assignees: string[] | null; starts_at: string; notes: string | null }>(
    sb.from("calendar_events").select("id,title,repeat_freq,repeat_byday,repeat_interval,assignees,starts_at,notes").eq("barn_id", barn).eq("kind", "chore").neq("repeat_freq", "none").neq("status", "cancelled").limit(200));
  return r.rows.map((x) => ({ eventId: x.id, title: x.title, repeat: x.repeat_freq, byday: x.repeat_byday ?? [], interval: x.repeat_interval, assignees: x.assignees ?? [], startsAt: x.starts_at, notes: x.notes }));
}

export type { Horse, Group, Stay };
export { listHorses, isUuid };

// ---------------------------------------------------------------- feed board facts used by the board, the TV and the print pages
import { feedChanges, feedLate } from "@/lib/feed-deep";
import { me as whoAmI } from "./barn-team";
export type FeedInfo = { fedBy: Record<string, string>; late: string[]; changes: Record<string, { text: string; tone: string }[]>; nowHm: string; names: Map<string, string> };
export async function feedInfo(today: string, board: { planId: string; time: string; ticked: boolean }[]): Promise<FeedInfo> {
  const tz = await getTz();
  const [hist, ticks, meId, barn] = await Promise.all([feedHistory(), feedTicksOn(today), whoAmI(), myBarnId()]);
  const names = await nameMap(barn);
  const who = (id: string | null) => (!id ? null : id === meId ? "you" : names.get(id) ?? "a team member");
  const hmOf = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" });
  const nowHm = new Date().toLocaleTimeString("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit" });
  const fedBy: Record<string, string> = {};
  for (const t of ticks) fedBy[t.planId] = `${who(t.doneBy) ?? "someone"}${t.doneAt ? `, ${hmOf(t.doneAt)}` : ""}`;
  const changes: FeedInfo["changes"] = {};
  for (const c of feedChanges(hist.rows, today)) (changes[c.planId] ??= []).push({ tone: c.tone, text: `${c.text}${c.by && c.tone === "new" ? ` (${c.by === meId ? "you" : who(c.by)})` : ""}` });
  const late = board.filter((b) => feedLate(b.time, b.ticked, nowHm)).map((b) => b.planId);
  return { fedBy, late, changes, nowHm, names };
}

// ---------------------------------------------------------------- rounds overview (hub, Today card, checklists page)
import { listProgress, missedRounds, runsOn, weeklyCompletion, type Missed } from "@/lib/rounds";
import type { Progress } from "@/lib/barn-shared";
export type RoundOverview = {
  state: "ok" | "missing" | "error"; lists: RoundList[]; ticks: RoundTick[]; horseIds: string[];
  today: Progress[]; missed: Missed[]; weekly: ReturnType<typeof weeklyCompletion>; nowHm: string; barnId: string | null;
};
export async function roundOverview(today: string): Promise<RoundOverview> {
  const tz = await getTz();
  const [lists, ticks, horses] = await Promise.all([roundLists(), roundTicks(addDays(today, -14), today), listHorses()]);
  const horseIds = horses.rows.map((h) => h.id);
  const nowHm = new Date().toLocaleTimeString("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit" });
  const todays = lists.rows.filter((l) => runsOn(l, today)).map((l) => { const p = listProgress(l, ticks.rows, today, horseIds); return { id: l.id, name: l.name, timeOfDay: l.timeOfDay, done: p.done, total: p.total, different: p.different }; });
  return { state: lists.state === "ok" && ticks.state === "error" ? "error" : lists.state, lists: lists.rows, ticks: ticks.rows, horseIds, today: todays,
    missed: missedRounds(lists.rows, ticks.rows, today, nowHm, horseIds), weekly: weeklyCompletion(lists.rows, ticks.rows, today, horseIds), nowHm, barnId: lists.rows.find((l) => l.barnId)?.barnId ?? null };
}
