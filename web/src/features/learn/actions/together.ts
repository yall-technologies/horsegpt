"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import { isUuid, parseVideoUrl } from "@/lib/learn-core";
import { send, type Sent } from "../data/call";
import { problemText } from "../domain/problems";
import { dayOf, field, idOf, idsOf, orNull, ticked, whole, type Told } from "../domain/form";

const RELOAD: Told = { error: "Reload the page and try again." };
function told(r: Sent<unknown>, ok: string, go?: string): Told {
  if (!r.ok) return { error: r.error };
  revalidatePath("/learn", "layout");
  return { ok, go };
}

/** Follow or stop following a teacher: teacher_id, on. New courses from people you follow show up in your notices. */
export async function followTeacher(_: Told, f: FormData): Promise<Told> {
  const id = idOf(f, "teacher_id");
  const on = ticked(f, "on");
  const me = await getMe();
  if (!id || !me) return RELOAD;
  const sb = await supabaseServer();
  const { error } = on
    ? await sb.from("follows").upsert({ follower: me.userId, target_kind: "member", target_id: id }, { onConflict: "follower,target_kind,target_id", ignoreDuplicates: true })
    : await sb.from("follows").delete().eq("follower", me.userId).eq("target_kind", "member").eq("target_id", id);
  return error ? { error: problemText(error.message) } : told({ ok: true, data: null }, on ? "Following. You'll get a notice in the app when a new course goes up." : "You stopped following.");
}

/** Saves a live lesson: id to change one; course_id, title, about, starts_at (full ISO time from the browser), minutes, join_url, seats, replay_url. */
export async function saveLive(_: Told, f: FormData): Promise<Told> {
  const starts = new Date(field(f, "starts_at"));
  const url = field(f, "replay_url");
  const replay = url ? parseVideoUrl(url) : null;
  if (Number.isNaN(starts.getTime())) return { error: "Pick the day and time." };
  if (!field(f, "title")) return { error: "Give the live lesson a name." };
  if (!/^https:\/\//.test(field(f, "join_url"))) return { error: "Paste the meeting link people will join with. It starts with https://" };
  if (url && !replay) return { error: "The recording has to be a YouTube or Vimeo link." };
  const r = await send<string>("learn_live_save", {
    p_id: idOf(f, "id"), p_course: idOf(f, "course_id"), p_title: field(f, "title"), p_about: field(f, "about"), p_starts: starts.toISOString(), p_minutes: whole(f, "minutes"),
    p_url: field(f, "join_url"), p_seats: whole(f, "seats"), p_replay_provider: replay?.provider ?? null, p_replay_key: replay?.key ?? null,
  });
  return told(r, "Live lesson saved.", r.ok ? `/learn/live/${r.data}` : undefined);
}
export async function cancelLive(_: Told, f: FormData): Promise<Told> {
  const id = idOf(f, "id");
  return id ? told(await send("learn_live_cancel", { p_id: id }), "Called off. Everyone with a seat gets a notice in the app.") : RELOAD;
}
/** id, and on: 1 to save a seat, 0 to give it back. */
export async function seatLive(_: Told, f: FormData): Promise<Told> {
  const id = idOf(f, "id");
  const on = ticked(f, "on");
  return id ? told(await send("learn_live_seat", { p_id: id, p_on: on }), on ? "Your seat is saved. The join link is on this page." : "Seat given back.") : RELOAD;
}

/** barn_id, course_id, users (many), due_on, note. */
export async function assignCourse(_: Told, f: FormData): Promise<Told> {
  const barn = idOf(f, "barn_id");
  const course = idOf(f, "course_id");
  const users = idsOf(f, "users");
  if (!barn || !course) return { error: "Pick a team and a course." };
  if (!users.length) return { error: "Pick at least one person." };
  const r = await send<number>("learn_assign", { p_barn: barn, p_course: course, p_users: users, p_due: dayOf(f, "due_on"), p_note: orNull(field(f, "note")) });
  return told(r, users.length === 1 ? "Assigned. They get a notice in the app." : `Assigned to ${users.length} people. They get a notice in the app.`);
}
export async function removeAssignment(_: Told, f: FormData): Promise<Told> {
  const id = idOf(f, "id");
  return id ? told(await send("learn_assignment_remove", { p_id: id }), "Taken off.") : RELOAD;
}

/** Saves a path: id to change one; title, about, shared, courses (many ids, in order). */
export async function savePath(_: Told, f: FormData): Promise<Told> {
  if (!field(f, "title")) return { error: "Give the path a name." };
  const r = await send<string>("learn_path_save", { p_id: idOf(f, "id"), p_title: field(f, "title"), p_about: field(f, "about"), p_shared: ticked(f, "shared"), p_courses: idsOf(f, "courses") });
  return told(r, "Path saved.", r.ok ? `/learn/paths/${r.data}` : undefined);
}
export async function removePath(_: Told, f: FormData): Promise<Told> {
  const id = idOf(f, "id");
  return id ? told(await send("learn_path_remove", { p_id: id }), "Path deleted.", "/learn/paths") : RELOAD;
}

/** Reports something in Learn: kind, id, reason, note. */
export async function reportLearn(_: Told, f: FormData): Promise<Told> {
  const id = field(f, "id");
  if (!isUuid(id)) return RELOAD;
  if (!field(f, "reason")) return { error: "Pick what's wrong." };
  return told(await send("learn_report", { p_kind: field(f, "kind"), p_id: id, p_reason: field(f, "reason"), p_note: field(f, "note") }), "Thank you. A person will look at it.");
}
/** For an editor: id, and hide: 1 takes it down, 0 leaves it up. */
export async function closeReport(_: Told, f: FormData): Promise<Told> {
  const id = idOf(f, "id");
  const hide = ticked(f, "hide");
  return id ? told(await send("learn_report_close", { p_id: id, p_hide: hide, p_reason: orNull(field(f, "why")) }), hide ? "Taken down." : "Left up.") : RELOAD;
}
