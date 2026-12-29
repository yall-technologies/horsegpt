"use server";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { inviteLink, isEmail, isInviteCode, isRole } from "@/lib/barn-team";
import { isYmd } from "@/lib/care-dates";
import { addShift, claimChore, clockIn, clockOut, deleteEvent, editChoreOnce, editChoreSeries, sendHandoff, skipChoreOnce } from "@/lib/data/barn-deep";
import { acceptInvite, addChore, completeAssigned, createInvite, removeMember, setAssignees, updateMember } from "@/lib/data/barn-team";
import { readLiveFlag } from "@core/policy/live-flag";

// Barn team, invites and assigned chores. Each returns plain words the screen shows.
export type Result = { ok: boolean; message: string; link?: string; barnId?: string };
const OFFLINE = "No signal, or the server didn't answer. Nothing was saved: try again.";
const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
// The "farrier and hoof care" box: with health off, it lets the person see only hoof care records.
const hoofAreas = (f: FormData): string[] => (f.get("health") !== "on" && f.get("hoof") === "on" ? ["farrier"] : []);
const refresh = () => { revalidatePath("/barn/team"); revalidatePath("/calendar"); revalidatePath("/today"); };
const OFF_NOTE = "Barn is switched off right now. Everything you saved is kept.";
const shut = async (): Promise<Result | null> => (await readLiveFlag("app_barn_manager")) ? null : { ok: false, message: OFF_NOTE };

async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return process.env.NEXT_PUBLIC_SITE_URL ?? `${proto}://${host}`;
}

export async function inviteAction(_: Result | null, f: FormData): Promise<Result> {
  const closed = await shut();
  if (closed) return closed;
  try {
    const barn = str(f, "barn", 40), email = str(f, "email", 200), role = str(f, "role", 20);
    if (!isUuid(barn)) return { ok: false, message: "Pick a barn." };
    if (!isEmail(email)) return { ok: false, message: "Type the email of the person you are inviting." };
    if (!isRole(role)) return { ok: false, message: "Pick a role." };
    const r = await createInvite({ barn, email, role, canSeeHealth: f.get("health") === "on", healthAreas: hoofAreas(f), canEdit: f.get("edit") === "on", canSeeMoney: f.get("money") === "on" });
    if (!r.ok) return { ok: false, message: r.error };
    refresh();
    return { ok: true, message: `Invite made for ${email}. Send them this link. It works once, only for that email, for 7 days.`, link: inviteLink(await origin(), r.code) };
  } catch { return { ok: false, message: OFFLINE }; }
}

export async function acceptAction(_: Result | null, f: FormData): Promise<Result> {
  const closed = await shut();
  if (closed) return closed;
  try {
    const code = str(f, "code", 60);
    if (!isInviteCode(code)) return { ok: false, message: "This invite link isn't right. Ask for a new one." };
    const r = await acceptInvite(code);
    if (!r.ok) return { ok: false, message: r.error };
    revalidatePath("/calendar"); revalidatePath("/today"); // not this page: it keeps showing the "you're in" note
    return { ok: true, message: "You're on the team." };
  } catch { return { ok: false, message: OFFLINE }; }
}

export async function memberAction(_: Result | null, f: FormData): Promise<Result> {
  const closed = await shut();
  if (closed) return closed;
  try {
    const id = str(f, "member", 40);
    if (!isUuid(id)) return { ok: false, message: "That person isn't on this team." };
    if (str(f, "do", 10) === "remove") {
      const r = await removeMember(id);
      if (!r.ok) return { ok: false, message: r.error };
      refresh();
      return { ok: true, message: "Removed from the team." };
    }
    const role = str(f, "role", 20);
    if (!isRole(role)) return { ok: false, message: "Pick a role." };
    const r = await updateMember(id, { role, canSeeHealth: f.get("health") === "on", healthAreas: hoofAreas(f), canEdit: f.get("edit") === "on", canSeeMoney: f.get("money") === "on" });
    if (!r.ok) return { ok: false, message: r.error };
    refresh();
    return { ok: true, message: "Saved changes." };
  } catch { return { ok: false, message: OFFLINE }; }
}

export async function choreAction(_: Result | null, f: FormData): Promise<Result> {
  const closed = await shut();
  if (closed) return closed;
  try {
    const barn = str(f, "barn", 40), title = str(f, "title", 120), date = str(f, "date", 10), time = str(f, "time", 5);
    const checklist = str(f, "checklist", 40);
    if (!isUuid(barn)) return { ok: false, message: "Pick a barn." };
    if (!title) return { ok: false, message: "Say what the chore is, for example \"Evening feed\"." };
    if (!isYmd(date)) return { ok: false, message: "Pick a date." };
    if (time && !/^\d{2}:\d{2}$/.test(time)) return { ok: false, message: "Pick a time, or leave it empty for all day." };
    const assignees = f.getAll("assignee").map(String).filter(isUuid);
    const repeat = str(f, "repeat", 8) === "daily" ? "daily" : str(f, "repeat", 8) === "weekly" ? "weekly" : "none";
    const r = await addChore({ barn, title, date, time: time || null, assignees, notes: str(f, "notes", 2000) || null, checklistId: isUuid(checklist) ? checklist : null, repeat });
    if (!r.ok) return { ok: false, message: r.error };
    refresh();
    return { ok: true, message: `Added "${title}"${assignees.length ? ` and assigned it to ${assignees.length === 1 ? "1 person" : `${assignees.length} people`}` : ""}.` };
  } catch { return { ok: false, message: OFFLINE }; }
}

export async function assignAction(_: Result | null, f: FormData): Promise<Result> {
  const closed = await shut();
  if (closed) return closed;
  try {
    const id = str(f, "event", 40);
    if (!isUuid(id)) return { ok: false, message: "That item isn't on the calendar." };
    const r = await setAssignees(id, f.getAll("assignee").map(String).filter(isUuid));
    if (!r.ok) return { ok: false, message: r.error };
    refresh();
    return { ok: true, message: "Saved who it's for." };
  } catch { return { ok: false, message: OFFLINE }; }
}

export async function doneAction(_: Result | null, f: FormData): Promise<Result> {
  const closed = await shut();
  if (closed) return closed;
  try {
    const id = str(f, "event", 40), at = str(f, "at", 40);
    const action = str(f, "do", 8) === "reopen" ? "reopen" : "done";
    if (!isUuid(id) || Number.isNaN(Date.parse(at))) return { ok: false, message: "That item isn't on the calendar." };
    const r = await completeAssigned(id, at, action);
    if (!r.ok) return { ok: false, message: r.error };
    refresh();
    return { ok: true, message: action === "done" ? "Marked done." : "Put back on your list." };
  } catch { return { ok: false, message: OFFLINE }; }
}

// ---- chores: claim, edit the series or one date; shifts; time clock; hand-off notes
const readSeries = (f: FormData) => {
  const rep = str(f, "repeat", 8);
  return { title: str(f, "title"), time: str(f, "time", 5) || null, notes: str(f, "notes", 2000) || null, assignees: f.getAll("assignee").map(String).filter(isUuid),
    repeat: (rep === "daily" || rep === "weekly" || rep === "keep" ? rep : "none") as "none" | "daily" | "weekly" | "keep", byday: f.getAll("byday").map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6) };
};
export async function claimAction(eventId: string, claim: boolean): Promise<Result> {
  const closed = await shut();
  if (closed) return closed;
  try {
    if (!isUuid(eventId)) return { ok: false, message: "That item isn't on the calendar." };
    const r = await claimChore(eventId, claim);
    if (!r.ok) return { ok: false, message: r.error };
    refresh();
    return { ok: true, message: claim ? "It's yours now." : "Put back for someone else." };
  } catch { return { ok: false, message: OFFLINE }; }
}
/** Change a chore: scope "series" changes every date, "once" changes only the date given. */
export async function choreEditAction(_: Result | null, f: FormData): Promise<Result> {
  const closed = await shut();
  if (closed) return closed;
  try {
    const id = str(f, "event", 40), at = str(f, "at", 40), scope = str(f, "scope", 8), barn = str(f, "barn", 40), date = str(f, "date", 10);
    const v = readSeries(f);
    if (!isUuid(id)) return { ok: false, message: "That chore isn't on the calendar." };
    if (!v.title) return { ok: false, message: "Say what the chore is." };
    if (v.time && !/^\d{2}:\d{2}$/.test(v.time)) return { ok: false, message: "Pick a time, or leave it empty for all day." };
    if (!isYmd(date)) return { ok: false, message: "Pick a date." };
    if (scope === "once") {
      if (!isUuid(barn) || Number.isNaN(Date.parse(at))) return { ok: false, message: "Pick the date you want to change." };
      const r = await editChoreOnce(id, at, v, date, barn);
      if (!r.ok) return { ok: false, message: r.error };
      refresh();
      return { ok: true, message: "Changed for that day only. The rest of the series is the same." };
    }
    const r = await editChoreSeries(id, v, date);
    if (!r.ok) return { ok: false, message: r.error };
    refresh();
    return { ok: true, message: "Changed for the whole series." };
  } catch { return { ok: false, message: OFFLINE }; }
}
export async function skipOnceAction(eventId: string, at: string): Promise<Result> {
  const closed = await shut();
  if (closed) return closed;
  try {
    if (!isUuid(eventId) || Number.isNaN(Date.parse(at))) return { ok: false, message: "That chore isn't on the calendar." };
    const r = await skipChoreOnce(eventId, at);
    if (!r.ok) return { ok: false, message: r.error };
    refresh();
    return { ok: true, message: "Skipped for that day only." };
  } catch { return { ok: false, message: OFFLINE }; }
}
export async function shiftAction(_: Result | null, f: FormData): Promise<Result> {
  const closed = await shut();
  if (closed) return closed;
  try {
    const barn = str(f, "barn", 40), date = str(f, "date", 10), start = str(f, "start", 5), end = str(f, "end", 5);
    if (!isUuid(barn)) return { ok: false, message: "Pick a barn." };
    if (!isYmd(date)) return { ok: false, message: "Pick a date." };
    if (!/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end)) return { ok: false, message: "Pick a start and end time." };
    if (end <= start) return { ok: false, message: "The end time has to be after the start." };
    const assignees = f.getAll("assignee").map(String).filter(isUuid);
    if (!assignees.length) return { ok: false, message: "Pick who works this shift." };
    const r = await addShift({ barn, date, start, end, assignees, title: str(f, "title", 80) || "Shift", repeatWeekly: f.get("weekly") === "on" });
    if (!r.ok) return { ok: false, message: r.error };
    refresh();
    return { ok: true, message: "Shift added." };
  } catch { return { ok: false, message: OFFLINE }; }
}
export async function deleteShiftAction(id: string): Promise<Result> {
  const closed = await shut();
  if (closed) return closed;
  try {
    if (!isUuid(id)) return { ok: false, message: "That shift is gone." };
    const r = await deleteEvent(id);
    if (!r.ok) return { ok: false, message: r.error };
    refresh();
    return { ok: true, message: "Shift removed." };
  } catch { return { ok: false, message: OFFLINE }; }
}
/** `ask` comes back when this barn wants to know where the phone is, or why somebody away is clocking in. */
export async function clockAction(barn: string, dir: "in" | "out", note: string, spot?: { lat: number; lng: number } | null, why?: string): Promise<Result & { ask?: "no_location" | "away"; feet?: number }> {
  const closed = await shut();
  if (closed) return closed;
  try {
    if (!isUuid(barn)) return { ok: false, message: "Pick a barn." };
    if (dir === "in") {
      const r = await clockIn(barn, { note: note.trim().slice(0, 80) || null, lat: spot?.lat, lng: spot?.lng, why: why?.trim() || null });
      if (!r.ok) return { ok: false, message: r.error };
      if (r.ask) return { ok: false, message: "", ask: r.ask, feet: r.feet };
      refresh();
      return { ok: true, message: "You're clocked in." };
    }
    const r = await clockOut(barn);
    if (!r.ok) return { ok: false, message: r.error };
    refresh();
    return { ok: true, message: `You're clocked out. That shift was ${r.id} hours.` };
  } catch { return { ok: false, message: OFFLINE }; }
}
export async function handoffAction(_: Result | null, f: FormData): Promise<Result> {
  const closed = await shut();
  if (closed) return closed;
  try {
    const barn = str(f, "barn", 40), text = str(f, "text", 3900);
    if (!isUuid(barn)) return { ok: false, message: "Pick a barn." };
    if (!text) return { ok: false, message: "Write what the next person needs to know." };
    const r = await sendHandoff(barn, text);
    if (!r.ok) return { ok: false, message: r.error };
    refresh();
    return { ok: true, message: "Hand-off note saved for the next shift." };
  } catch { return { ok: false, message: OFFLINE }; }
}
