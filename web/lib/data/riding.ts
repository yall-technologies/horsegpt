import "server-only";
import { cache } from "react";
import { cleanElements, type ArenaEl, type Layout, type LengthUnit } from "@/lib/arena";
import type { GoalCounts, GoalLog, GoalPeriod } from "@/lib/goals";
import { asUnits, US_UNITS, type Units } from "@/lib/units";
import type { Limits } from "@/lib/workload";
import { db, savedError, type Saved } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";

// Riding tools (group d): settings (units, barn location), goals and logs, arena layouts, lesson-horse limits and uses.
// Tables (horsegpt schema, migration 20261216300000_horsegpt_riding_tools.sql):
//   member_settings: user_id, weight_unit, height_unit, distance_unit, temp_unit, barn_label, barn_lat, barn_lon
//   goals: id, user_id, title, counts, target, period, source, animal_id, starts_on, ends_on, archived_at, created_at
//   goal_logs: id, goal_id, user_id, on_date, amount, note, created_at
//   arena_layouts: id, user_id, name, kind, unit, width, length, stride, elements jsonb, created_at, updated_at
//   horse_limits: animal_id, user_id, max_rides_day, max_minutes_day, max_rides_week, max_minutes_week, note
//   horse_uses: id, animal_id, user_id, used_on, kind, minutes, rider, note, created_at
// Also reads training_logs (another thread's table) for goals that count rides, when it exists.
// Reads return { rows, state }: "missing" when the table isn't there yet (screens say "not switched on yet").

const SIGN_IN = { ok: false as const, error: "Sign in again to save." };
const isUuid = (s: string | null | undefined) => !!s && /^[0-9a-f-]{36}$/i.test(s);

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------
export type BarnPlace = { label: string; lat: number; lon: number };
export type Settings = { units: Units; barn: BarnPlace | null; state: Loaded<unknown>["state"] };
type SettingsRow = { weight_unit: string; height_unit: string; distance_unit: string; temp_unit: string; barn_label: string | null; barn_lat: number | string | null; barn_lon: number | string | null };

export const getSettings = cache(async (): Promise<Settings> => {
  const { sb, userId } = await db();
  if (!userId) return { units: US_UNITS, barn: null, state: "ok" };
  const r = await loadRows<SettingsRow>(sb.from("member_settings")
    .select("weight_unit,height_unit,distance_unit,temp_unit,barn_label,barn_lat,barn_lon").eq("user_id", userId).limit(1));
  const row = r.rows[0];
  if (!row) return { units: US_UNITS, barn: null, state: r.state };
  const units = asUnits({ weight: row.weight_unit, height: row.height_unit, distance: row.distance_unit, temp: row.temp_unit });
  const barn = row.barn_lat != null && row.barn_lon != null
    ? { label: row.barn_label ?? "My barn", lat: Number(row.barn_lat), lon: Number(row.barn_lon) } : null;
  return { units, barn, state: r.state };
});

/** The member's units (US units until they pick others or when settings can't load). */
export const getUnits = cache(async (): Promise<Units> => (await getSettings()).units);

async function upsertSettings(patch: Record<string, unknown>, where: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.from("member_settings").upsert({ user_id: userId, ...patch }, { onConflict: "user_id" });
  if (error) return savedError(error, where);
  return { ok: true, id: userId };
}
export const saveUnits = (u: Units) =>
  upsertSettings({ weight_unit: u.weight, height_unit: u.height, distance_unit: u.distance, temp_unit: u.temp }, "saveUnits");
export const saveBarnPlace = (p: BarnPlace | null) =>
  upsertSettings(p ? { barn_label: p.label.slice(0, 120), barn_lat: Math.round(p.lat * 1e5) / 1e5, barn_lon: Math.round(p.lon * 1e5) / 1e5 }
    : { barn_label: null, barn_lat: null, barn_lon: null }, "saveBarnPlace");

// ---------------------------------------------------------------------------
// Goals
// ---------------------------------------------------------------------------
export type Goal = {
  id: string; title: string; counts: GoalCounts; target: number; period: GoalPeriod; source: "manual" | "rides";
  animalId: string | null; startsOn: string; endsOn: string | null; createdAt: string;
  doneAt: string | null; ownerApp: string;
};
export type GoalLogRow = { id: string; goalId: string; on: string; amount: number; note: string | null; auto?: boolean };
type GoalRow = { id: string; title: string; counts: GoalCounts; target: number; period: GoalPeriod; source: "manual" | "rides"; animal_id: string | null; starts_on: string; ends_on: string | null; created_at: string; done_at: string | null; owner_app: string };

/** Open goals; with includeDone, the ones marked done too. */
export async function listGoals({ includeDone = false } = {}): Promise<{ goals: Goal[]; logs: Map<string, GoalLogRow[]>; state: Loaded<unknown>["state"] }> {
  const { sb, userId } = await db();
  const logs = new Map<string, GoalLogRow[]>();
  if (!userId) return { goals: [], logs, state: "ok" };
  const all = sb.from("goals").select("id,title,counts,target,period,source,animal_id,starts_on,ends_on,created_at,done_at,owner_app")
    .eq("user_id", userId).is("archived_at", null);
  const g = await loadRows<GoalRow>((includeDone ? all : all.is("done_at", null)).order("created_at").limit(100));
  const goals: Goal[] = g.rows.map((r) => ({
    id: r.id, title: r.title, counts: r.counts, target: r.target, period: r.period, source: r.source, animalId: r.animal_id,
    startsOn: r.starts_on, endsOn: r.ends_on, createdAt: r.created_at, doneAt: r.done_at, ownerApp: r.owner_app,
  }));
  if (!goals.length) return { goals, logs, state: g.state };
  const l = await loadRows<{ id: string; goal_id: string; on_date: string; amount: number; note: string | null }>(
    sb.from("goal_logs").select("id,goal_id,on_date,amount,note").in("goal_id", goals.map((x) => x.id)).order("on_date", { ascending: false }).limit(5000));
  for (const r of l.rows) {
    const list = logs.get(r.goal_id) ?? [];
    list.push({ id: r.id, goalId: r.goal_id, on: r.on_date, amount: r.amount, note: r.note });
    logs.set(r.goal_id, list);
  }
  // Goals that count rides: every ride and lesson from the lesson-horse log and the training log.
  const auto = goals.filter((x) => x.source === "rides");
  if (auto.length) {
    const from = auto.map((x) => x.startsOn).sort()[0];
    const [uses, training] = await Promise.all([
      loadRows<{ id: string; animal_id: string; used_on: string }>(sb.from("horse_uses").select("id,animal_id,used_on").eq("user_id", userId).gte("used_on", from).limit(5000)),
      loadRows<{ id: string; animal_id: string | null; on_date: string; kind: string }>(sb.from("training_logs").select("id,animal_id,on_date,kind").eq("rider_id", userId).gte("on_date", from).limit(5000)),
    ]);
    const rides = [
      ...uses.rows.map((u) => ({ id: u.id, animal: u.animal_id, on: u.used_on })),
      ...training.rows.filter((t) => t.kind !== "rest").map((t) => ({ id: t.id, animal: t.animal_id, on: t.on_date })),
    ];
    for (const goal of auto) {
      const list = logs.get(goal.id) ?? [];
      for (const r of rides) if (!goal.animalId || r.animal === goal.animalId) list.push({ id: `auto-${r.id}`, goalId: goal.id, on: r.on, amount: 1, note: null, auto: true });
      list.sort((a, b) => b.on.localeCompare(a.on));
      logs.set(goal.id, list);
    }
  }
  return { goals, logs, state: g.state === "ok" ? l.state : g.state };
}

export const logsFor = (logs: Map<string, GoalLogRow[]>, id: string): GoalLog[] => (logs.get(id) ?? []).map((l) => ({ on: l.on, amount: l.amount }));

export type GoalInput = { title: string; counts: GoalCounts; target: number; period: GoalPeriod; source: "manual" | "rides"; animalId: string | null; startsOn: string; endsOn: string | null };
const goalCols = (g: GoalInput) => ({
  title: g.title, counts: g.counts, target: g.target, period: g.period, source: g.source,
  animal_id: isUuid(g.animalId) ? g.animalId : null, starts_on: g.startsOn, ends_on: g.endsOn,
});

export async function addGoal(g: GoalInput): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.from("goals").insert({ user_id: userId, ...goalCols(g) }).select("id").single();
  if (error || !data) return savedError(error, "addGoal");
  return { ok: true, id: (data as { id: string }).id };
}
export async function updateGoal(id: string, g: GoalInput): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.from("goals").update(goalCols(g)).eq("id", id).eq("user_id", userId);
  if (error) return savedError(error, "updateGoal");
  return { ok: true, id };
}
export async function deleteGoal(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.from("goals").delete().eq("id", id).eq("user_id", userId);
  if (error) return savedError(error, "deleteGoal");
  return { ok: true, id };
}
export async function addGoalLog(goalId: string, on: string, amount: number, note: string | null): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.from("goal_logs").insert({ goal_id: goalId, user_id: userId, on_date: on, amount, note }).select("id").single();
  if (error || !data) return savedError(error, "addGoalLog");
  return { ok: true, id: (data as { id: string }).id };
}
export async function deleteGoalLog(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.from("goal_logs").delete().eq("id", id).eq("user_id", userId);
  if (error) return savedError(error, "deleteGoalLog");
  return { ok: true, id };
}

// ---------------------------------------------------------------------------
// Arena layouts
// ---------------------------------------------------------------------------
export type SavedLayout = Layout & { id: string; updatedAt: string };
type LayoutRow = { id: string; name: string; kind: Layout["kind"]; unit: LengthUnit; width: number | string; length: number | string; stride: number | string; elements: unknown; updated_at: string };
const toLayout = (r: LayoutRow): SavedLayout => {
  const width = Number(r.width), length = Number(r.length);
  return { id: r.id, name: r.name, kind: r.kind, unit: r.unit, width, length, stride: Number(r.stride), elements: cleanElements(r.elements, { width, length }), updatedAt: r.updated_at };
};

export async function listLayouts(): Promise<Loaded<SavedLayout>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const r = await loadRows<LayoutRow>(sb.from("arena_layouts").select("id,name,kind,unit,width,length,stride,elements,updated_at")
    .eq("user_id", userId).order("updated_at", { ascending: false }).limit(200));
  return { rows: r.rows.map(toLayout), state: r.state };
}
export async function getLayout(id: string): Promise<{ layout: SavedLayout | null; state: Loaded<unknown>["state"] }> {
  if (!isUuid(id)) return { layout: null, state: "ok" };
  const { sb, userId } = await db();
  if (!userId) return { layout: null, state: "ok" };
  const r = await loadRows<LayoutRow>(sb.from("arena_layouts").select("id,name,kind,unit,width,length,stride,elements,updated_at").eq("id", id).eq("user_id", userId).limit(1));
  return { layout: r.rows[0] ? toLayout(r.rows[0]) : null, state: r.state };
}
const layoutCols = (l: Layout) => ({
  name: l.name.trim().slice(0, 80) || "Untitled arena", kind: l.kind, unit: l.unit, width: l.width, length: l.length, stride: l.stride,
  elements: cleanElements(l.elements, l).map((e: ArenaEl) => ({ id: e.id, type: e.type, x: e.x, y: e.y, rot: e.rot, ...(e.label ? { label: e.label } : {}) })),
});
export async function addLayout(l: Layout): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.from("arena_layouts").insert({ user_id: userId, ...layoutCols(l) }).select("id").single();
  if (error || !data) return savedError(error, "addLayout");
  return { ok: true, id: (data as { id: string }).id };
}
export async function updateLayout(id: string, l: Layout): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.from("arena_layouts").update(layoutCols(l)).eq("id", id).eq("user_id", userId).select("id");
  if (error) return savedError(error, "updateLayout");
  if (!data?.length) return { ok: false, error: "That layout is gone. It may have been deleted on another device." };
  return { ok: true, id };
}
export async function renameLayout(id: string, name: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.from("arena_layouts").update({ name: name.trim().slice(0, 80) }).eq("id", id).eq("user_id", userId);
  if (error) return savedError(error, "renameLayout");
  return { ok: true, id };
}
export async function deleteLayout(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.from("arena_layouts").delete().eq("id", id).eq("user_id", userId);
  if (error) return savedError(error, "deleteLayout");
  return { ok: true, id };
}

// ---------------------------------------------------------------------------
// Lesson horses
// ---------------------------------------------------------------------------
export type LessonHorse = { animalId: string; limits: Limits; note: string | null };
export type HorseUse = { id: string; animalId: string; on: string; kind: string; minutes: number | null; rider: string | null; note: string | null; createdAt: string };
type LimitRow = { animal_id: string; max_rides_day: number | null; max_minutes_day: number | null; max_rides_week: number | null; max_minutes_week: number | null; note: string | null };
type UseRow = { id: string; animal_id: string; used_on: string; kind: string; minutes: number | null; rider: string | null; note: string | null; created_at: string };

export async function listLessonHorses(): Promise<Loaded<LessonHorse>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const r = await loadRows<LimitRow>(sb.from("horse_limits").select("animal_id,max_rides_day,max_minutes_day,max_rides_week,max_minutes_week,note").eq("user_id", userId).limit(500));
  return {
    rows: r.rows.map((x) => ({ animalId: x.animal_id, note: x.note, limits: { ridesDay: x.max_rides_day, minutesDay: x.max_minutes_day, ridesWeek: x.max_rides_week, minutesWeek: x.max_minutes_week } })),
    state: r.state,
  };
}
export async function listUses(from: string): Promise<Loaded<HorseUse>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const r = await loadRows<UseRow>(sb.from("horse_uses").select("id,animal_id,used_on,kind,minutes,rider,note,created_at")
    .eq("user_id", userId).gte("used_on", from).order("used_on", { ascending: false }).order("created_at", { ascending: false }).limit(5000));
  return { rows: r.rows.map((u) => ({ id: u.id, animalId: u.animal_id, on: u.used_on, kind: u.kind, minutes: u.minutes, rider: u.rider, note: u.note, createdAt: u.created_at })), state: r.state };
}
export async function setLimits(animalId: string, l: Limits, note: string | null): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.from("horse_limits").upsert({
    animal_id: animalId, user_id: userId, max_rides_day: l.ridesDay, max_minutes_day: l.minutesDay, max_rides_week: l.ridesWeek, max_minutes_week: l.minutesWeek, note,
  }, { onConflict: "animal_id" });
  if (error) return savedError(error, "setLimits");
  return { ok: true, id: animalId };
}
export async function removeLimits(animalId: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.from("horse_limits").delete().eq("animal_id", animalId).eq("user_id", userId);
  if (error) return savedError(error, "removeLimits");
  return { ok: true, id: animalId };
}
export async function addUse(u: { animalId: string; on: string; kind: string; minutes: number | null; rider: string | null; note: string | null }): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.from("horse_uses").insert({
    animal_id: u.animalId, user_id: userId, used_on: u.on, kind: u.kind, minutes: u.minutes, rider: u.rider, note: u.note,
  }).select("id").single();
  if (error || !data) return savedError(error, "addUse");
  return { ok: true, id: (data as { id: string }).id };
}
export async function deleteUse(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.from("horse_uses").delete().eq("id", id).eq("user_id", userId);
  if (error) return savedError(error, "deleteUse");
  return { ok: true, id };
}

// ---------------------------------------------------------------------------
// Public programs (migration 20261217304200): share a goal, browse others', copy one to my own goals.
// ---------------------------------------------------------------------------
export type PublicGoal = { id: string; title: string; counts: GoalCounts; target: number; period: GoalPeriod; source: "manual" | "rides"; about: string | null;
  author_name: string | null; copies: number; mine: boolean; i_copied: boolean };
export type GoalExtras = { isPublic: boolean; about: string | null; copiedFrom: string | null };

export async function listPublicGoals(q: string): Promise<Loaded<PublicGoal>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  return loadRows<PublicGoal>(sb.rpc("public_goal_list", { p_q: q || null }));
}
// Which of my goals are public, and which were copied from someone. Quietly empty until the migration is applied.
export async function myGoalExtras(): Promise<Record<string, GoalExtras>> {
  const { sb, userId } = await db();
  if (!userId) return {};
  const r = await loadRows<{ id: string; is_public: boolean; about: string | null; copied_from_name: string | null }>(
    sb.from("goals").select("id,is_public,about,copied_from_name").eq("user_id", userId).is("archived_at", null).limit(100));
  const out: Record<string, GoalExtras> = {};
  for (const g of r.rows) out[g.id] = { isPublic: g.is_public, about: g.about, copiedFrom: g.copied_from_name };
  return out;
}
export async function setGoalPublic(id: string, isPublic: boolean, about: string | null): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.rpc("goal_set_public", { p_goal: id, p_public: isPublic, p_about: about });
  if (error) return savedError(error, "setGoalPublic");
  return { ok: true, id };
}
export async function copyPublicGoal(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.rpc("goal_copy", { p_goal: id });
  if (error || !data) return savedError(error, "copyPublicGoal");
  return { ok: true, id: data as string };
}
