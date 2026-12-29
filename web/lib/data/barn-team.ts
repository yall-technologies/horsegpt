import "server-only";
import { addDays, todayIn, zonedToUtc } from "@/lib/care-dates";
import { PAIR_CHAT_TEXT } from "@/lib/groups-core";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import { isMissing, loadRows, type Loaded } from "@core/data/safe";
import { calendarRangeCached, daysOf } from "./calendar";

// Barn team, assigned chores, reminders and calendar links. Backend: 20261216130000_horsegpt_barn_care.sql.
//   my_barns(), barn_team(p_barn), care_invite_create / care_invite_peek / care_invite_accept,
//   barn_member_update, barn_member_remove  (team)
//   calendar_events.assignees (uuid[]) + calendar_range (assignees column) + calendar_complete (an assignee may close it)
//   checklists (barn_id, name, items): no assignee column, so "assign a checklist" makes a barn calendar item
//     (kind chore, source_table checklists, source_id the checklist) with the assignees.
//   my_reminders(), reminder_dismiss(); calendar_feed_create / calendar_feed_revoke, table calendar_feeds.

export type MyBarn = {
  barn_id: string; name: string; slug: string | null; my_role: string; acts_for_owner: boolean;
  can_see_health: boolean; can_see_money: boolean; can_edit: boolean;
};
export type TeamMember = {
  member_id: string | null; user_id: string; display_name: string; role: string; can_see_health: boolean; can_see_money: boolean;
  can_edit: boolean; all_horses: boolean; horse_ids: string[]; acts_for_owner: boolean; accepted_at: string | null; health_areas?: string[] | null;
};
export type Reminder = { id: string; kind: string; title: string; event_id: string | null; occurs_at: string | null; due_at: string; status: string };
export type Feed = { id: string; label: string | null; barn_id: string | null; created_at: string; last_used_at: string | null };
export type Checklist = { id: string; name: string; time_of_day: string | null; items: { key: string; label: string }[] };
export type Assigned = {
  eventId: string; occursAt: string; originalAt: string; title: string; kind: string; status: string; allDay: boolean; day: string;
  animalName: string | null; assignees: string[]; barnId: string | null; notes: string | null; repeat: string;
};

export type Done = { ok: true; data?: unknown } | { ok: false; error: string };

/** Plain words for a database refusal (the functions raise "HG_CODE: words"). */
export function friendly(message: string | undefined, fallback = "That didn't save. Check your signal and try again."): string {
  if (/HG_DM_NOT_ALLOWED: youth_rule/.test(message ?? "")) return PAIR_CHAT_TEXT;
  const m = /HG_[A-Z_]+: (.+)$/.exec(message ?? "");
  if (m) return (m[1] ?? "");
  if (/Sign in first/.test(message ?? "")) return "Sign in again to do that.";
  return fallback;
}

export async function me() { return (await db()).userId; }

export async function myBarns(): Promise<Loaded<MyBarn>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  return loadRows<MyBarn>(sb.rpc("my_barns"));
}

export async function barnTeam(barn: string): Promise<Loaded<TeamMember>> {
  const { sb } = await db();
  return loadRows<TeamMember>(sb.rpc("barn_team", { p_barn: barn }));
}

export async function createInvite(i: { barn: string; email: string; role: string; canSeeHealth: boolean; healthAreas?: string[]; canEdit: boolean; canSeeMoney: boolean }): Promise<{ ok: true; code: string; expires: string } | { ok: false; error: string }> {
  const { sb } = await db();
  const { data, error } = await sb.rpc("care_invite_create", {
    p_email: i.email, p_role: i.role, p_barn: i.barn, p_can_see_health: i.canSeeHealth, p_can_see_money: i.canSeeMoney, p_can_edit: i.canEdit,
    p_health_areas: i.healthAreas ?? [],
  });
  const row = (Array.isArray(data) ? data[0] : data) as { code?: string; expires_at?: string } | null;
  if (error || !row?.code) return { ok: false, error: isMissing(error) ? "Team invites aren't switched on yet." : friendly(error?.message) };
  return { ok: true, code: row.code, expires: row.expires_at ?? "" };
}

export type InvitePeek = { target: string; target_name: string | null; role: string | null; inviter_name: string | null; status: string;
  can_see_health?: boolean | null; can_see_money?: boolean | null; can_edit?: boolean | null; health_areas?: string[] | null };

// ---- one-horse share links (owner only) ------------------------------------------
export type HorseShare = { kind: "share" | "link"; id: string; display_name: string; role: string; can_see_health: boolean; can_see_money: boolean;
  can_edit: boolean; health_areas: string[] | null; for_email: boolean; created_at: string; expires_at: string | null; code: string | null };
export async function horseShares(animalId: string): Promise<Loaded<HorseShare>> {
  const { sb } = await db();
  return loadRows<HorseShare>(sb.rpc("horse_share_list", { p_animal: animalId }));
}
export async function createHorseShare(i: { animalId: string; role: string; email: string | null; canSeeHealth: boolean; healthAreas: string[]; canEdit: boolean }): Promise<{ ok: true; code: string; expires: string } | { ok: false; error: string }> {
  const { sb } = await db();
  const { data, error } = await sb.rpc("care_invite_create", {
    p_email: i.email, p_role: i.role, p_animal: i.animalId, p_can_see_health: i.canSeeHealth, p_can_see_money: false, p_can_edit: i.canEdit,
    p_health_areas: i.healthAreas, p_label: `${(i.role[0] ?? "").toUpperCase()}${i.role.slice(1)} link`,
  });
  const row = (Array.isArray(data) ? data[0] : data) as { code?: string; expires_at?: string } | null;
  if (error || !row?.code) return { ok: false, error: isMissing(error) ? "Sharing isn't switched on yet." : friendly(error?.message) };
  return { ok: true, code: row.code, expires: row.expires_at ?? "" };
}
export async function removeHorseShare(animalId: string, kind: "share" | "link", id: string): Promise<Done> {
  const { sb } = await db();
  const { error } = await sb.rpc("horse_share_remove", { p_animal: animalId, p_kind: kind, p_id: id });
  return error ? { ok: false, error: friendly(error.message) } : { ok: true };
}
export async function peekInvite(code: string): Promise<{ state: "ok" | "missing" | "error"; peek: InvitePeek | null }> {
  const { sb } = await db();
  const r = await loadRows<InvitePeek>(sb.rpc("care_invite_peek", { p_code: code }));
  return { state: r.state, peek: r.rows[0] ?? null };
}

export async function acceptInvite(code: string): Promise<Done> {
  const { sb } = await db();
  const { error } = await sb.rpc("care_invite_accept", { p_code: code });
  return error ? { ok: false, error: friendly(error.message) } : { ok: true };
}

export async function updateMember(id: string, p: { role?: string; canSeeHealth?: boolean; healthAreas?: string[]; canEdit?: boolean; canSeeMoney?: boolean }): Promise<Done> {
  const { sb } = await db();
  const { error } = await sb.rpc("barn_member_update", {
    p_member: id, p_role: p.role ?? null, p_can_see_health: p.canSeeHealth ?? null, p_can_see_money: p.canSeeMoney ?? null, p_can_edit: p.canEdit ?? null,
    p_health_areas: p.healthAreas ?? null,
  });
  return error ? { ok: false, error: friendly(error.message) } : { ok: true };
}

export async function removeMember(id: string): Promise<Done> {
  const { sb } = await db();
  const { error } = await sb.rpc("barn_member_remove", { p_member: id });
  return error ? { ok: false, error: friendly(error.message) } : { ok: true };
}

// ---- chores and assignment -------------------------------------------------

export async function listChecklists(barn: string): Promise<Loaded<Checklist>> {
  const { sb } = await db();
  return loadRows<Checklist>(sb.from("checklists").select("id,name,time_of_day,items").eq("barn_id", barn).eq("active", true).order("name"));
}

/** A barn chore on the shared calendar, with the people it is assigned to. */
export async function addChore(i: { barn: string; title: string; date: string; time: string | null; assignees: string[]; notes?: string | null; checklistId?: string | null; repeat?: "none" | "daily" | "weekly" }): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const tz = await getTz();
  const { data, error } = await sb.from("calendar_events").insert({
    barn_id: i.barn, animal_id: null, area_code: "barn", kind: "chore", title: i.title.slice(0, 200), notes: i.notes ?? null,
    starts_at: zonedToUtc(i.date, i.time, tz), all_day: !i.time, tz, assignees: i.assignees.slice(0, 20), visibility: "shared",
    repeat_freq: i.repeat ?? "none", repeat_interval: 1,
    source_table: i.checklistId ? "checklists" : null, source_id: i.checklistId ?? null,
  }).select("id").single();
  if (error || !data) return { ok: false, error: isMissing(error) ? "Chores aren't switched on yet." : friendly(error?.message, "That didn't save. You may need edit access at this barn.") };
  return { ok: true, id: (data as { id: string }).id };
}

/** Change who an existing chore is assigned to. */
export async function setAssignees(eventId: string, assignees: string[]): Promise<Done> {
  const { sb } = await db();
  const { data, error } = await sb.from("calendar_events").update({ assignees: assignees.slice(0, 20) }).eq("id", eventId).select("id");
  if (error) return { ok: false, error: friendly(error.message) };
  if (!data || data.length === 0) return { ok: false, error: "You can't change who this is assigned to." };
  return { ok: true };
}

type RangeRow = {
  event_id: string; occurs_at: string; original_at: string; title: string; kind: string; animal_name: string | null;
  barn_id: string | null; status: string; all_day: boolean; assignees: string[] | null; notes: string | null; repeat_freq?: string;
};
const toAssigned = (r: RangeRow & { day: string }): Assigned => ({
  eventId: r.event_id, occursAt: r.occurs_at, originalAt: r.original_at, title: r.title, kind: r.kind, status: r.status, allDay: r.all_day, day: r.day,
  animalName: r.animal_name, assignees: r.assignees ?? [], barnId: r.barn_id, notes: r.notes, repeat: r.repeat_freq ?? "none",
});

/** Calendar items in a window, with who they are assigned to. onlyMine = assigned to the signed-in member. */
export async function assignedItems(opts: { onlyMine: boolean; barn?: string | null; days?: number; includeUnassigned?: boolean }): Promise<Loaded<Assigned>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const tz = await getTz();
  const today = todayIn(tz);
  const from = `${addDays(today, -14)}T00:00:00Z`;
  const to = `${addDays(today, opts.days ?? 60)}T00:00:00Z`;
  const r = await loadRows<RangeRow>(calendarRangeCached({ p_from: from, p_to: to, p_barn: opts.barn ?? null, p_animals: null, p_areas: null }));
  const kept = r.rows.filter((x) => (opts.onlyMine ? (x.assignees ?? []).includes(userId) : (x.assignees ?? []).length > 0 || (opts.includeUnassigned && x.kind === "chore")));
  const rows = (await daysOf(kept, tz)).map(toAssigned);
  rows.sort((a, b) => a.occursAt.localeCompare(b.occursAt));
  return { rows, state: r.state };
}

export async function completeAssigned(eventId: string, occursAt: string, action: "done" | "reopen"): Promise<Done> {
  const { sb } = await db();
  const { error } = await sb.rpc("calendar_complete", { p_event: eventId, p_occurs_at: occursAt, p_action: action });
  return error ? { ok: false, error: friendly(error.message) } : { ok: true };
}

// ---- reminders -------------------------------------------------------------

export async function myReminders(): Promise<Loaded<Reminder>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  return loadRows<Reminder>(sb.rpc("my_reminders", { p_limit: 100 }));
}

export async function dismissReminder(id: string): Promise<Done> {
  const { sb } = await db();
  const { error } = await sb.rpc("reminder_dismiss", { p_id: id });
  return error ? { ok: false, error: friendly(error.message) } : { ok: true };
}

/** My upcoming dates that have a reminder set: so the page can say what is on. */
export async function myReminderRules(): Promise<Loaded<{ id: string; event_id: string; minutes_before: number; channel: string }>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  return loadRows(sb.from("event_reminders").select("id,event_id,minutes_before,channel").eq("user_id", userId));
}

// ---- calendar links --------------------------------------------------------

export async function listFeeds(): Promise<Loaded<Feed>> {
  const { sb } = await db();
  return loadRows<Feed>(sb.from("calendar_feeds").select("id,label,barn_id,created_at,last_used_at").is("revoked_at", null).order("created_at", { ascending: false }));
}

export async function createFeed(label: string | null, barn: string | null): Promise<{ ok: true; token: string } | { ok: false; error: string }> {
  const { sb } = await db();
  const { data, error } = await sb.rpc("calendar_feed_create", { p_label: label, p_barn: barn });
  if (error || typeof data !== "string") return { ok: false, error: isMissing(error) ? "Calendar links aren't switched on yet." : friendly(error?.message) };
  return { ok: true, token: data };
}

export async function revokeFeed(id: string): Promise<Done> {
  const { sb } = await db();
  const { error } = await sb.rpc("calendar_feed_revoke", { p_id: id });
  return error ? { ok: false, error: friendly(error.message) } : { ok: true };
}
