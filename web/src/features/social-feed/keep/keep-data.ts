import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import type { Done } from "../feed/social-data";
import { DAY_MS, ISO_DAY } from "../config/caps";

// Corral W43 (S27, change file 20261219112700): memories, context notes, saves and collections, activity and time,
// breaks, quiet hours, bells and AI labels.
export type Memory = { id: string; body: string; created_at: string; years_ago: number };
export type Note = { post_id: string; note_id: string; body: string; source_url: string | null };
export type OpenNote = { id: string; body: string; source_url: string | null; mine: boolean; my_rating: boolean | null };
export type KeepBits = { saved: boolean; ai_label: string | null; notes: Note[] };
export type Collection = { id: string; owner: string; name: string };
export type Activity = { kind: "post" | "reaction" | "comment"; ref_id: string; post_id: string; at: string };
export type Breaks = { break_after_minutes: number | null; daily_minutes: number | null };
export type Quiet = { starts: string; ends: string; time_zone: string };
type Sb = Awaited<ReturnType<typeof supabaseServer>>;
type Err = { message?: string } | null;

const SAY: [RegExp, string][] = [
  [/HG_OWN_POST/, "You can't add a note to your own post."], [/HG_OWN_NOTE/, "You can't rate your own note."],
  [/HG_NOT_PUBLIC/, "Notes go on public posts only."], [/HG_OFF/, "That's switched off right now."],
  [/duplicate key/, "That's already done."], [/row-level security/, "You can't do that here."],
];
const say = (e: Err) => SAY.find(([re]) => re.test(e?.message ?? ""))?.[1] ?? "That didn't save. Try again.";
async function run(fn: (sb: Sb) => PromiseLike<{ error: Err; data?: unknown }>): Promise<Done<string | null>> {
  try {
    const { error, data } = await fn(await supabaseServer());
    return error ? { ok: false, error: say(error) } : { ok: true, data: (data as { id?: string } | null)?.id ?? null };
  } catch {
    return { ok: false, error: "That didn't save. Try again." };
  }
}
const rows = async <T,>(q: (sb: Sb) => PromiseLike<unknown>): Promise<Loaded<T>> => loadRows<T>(q(await supabaseServer()) as never);

export async function keepBits(ids: string[]): Promise<Map<string, KeepBits>> {
  const out = new Map<string, KeepBits>();
  if (!ids.length) return out;
  const [saved, labels, notes] = await Promise.all([
    rows<{ post_id: string }>((sb) => sb.from("saves").select("post_id").in("post_id", ids)),
    rows<{ post_id: string; label: string }>((sb) => sb.from("ai_labels").select("post_id,label").in("post_id", ids)),
    rows<Note>((sb) => sb.rpc("post_context_notes", { p_posts: ids })),
  ]);
  const s = new Set(saved.rows.map((r) => r.post_id));
  for (const id of ids) out.set(id, { saved: s.has(id), ai_label: labels.rows.find((l) => l.post_id === id)?.label ?? null, notes: notes.rows.filter((n) => n.post_id === id) });
  return out;
}
export async function openNotes(post: string, me: string): Promise<OpenNote[]> {
  const [n, r] = await Promise.all([
    rows<{ id: string; author: string; body: string; source_url: string | null }>((sb) => sb.from("context_notes").select("id,author,body,source_url").eq("post_id", post).is("removed_at", null)),
    rows<{ note_id: string; helpful: boolean }>((sb) => sb.from("note_ratings").select("note_id,helpful").eq("rater", me)),
  ]);
  return n.rows.map((x) => ({ id: x.id, body: x.body, source_url: x.source_url, mine: x.author === me, my_rating: r.rows.find((y) => y.note_id === x.id)?.helpful ?? null }));
}
export const memories = () => rows<Memory>((sb) => sb.from("memories").select("id,body,created_at,years_ago").order("created_at", { ascending: false }));
export const anniversaries = () => rows<{ friend: string; years: number }>((sb) => sb.rpc("my_friend_anniversaries"));
export const mySaves = (limit: number) => rows<{ post_id: string; saved_at: string }>((sb) => sb.from("saves").select("post_id,saved_at").order("saved_at", { ascending: false }).limit(limit));
export const myCollections = () => rows<Collection>((sb) => sb.from("collections").select("id,owner,name").order("created_at"));
export const collectionPosts = (id: string, limit: number) => rows<{ post_id: string }>((sb) => sb.from("collection_items").select("post_id").eq("collection_id", id).order("added_at", { ascending: false }).limit(limit));
export const activity = (limit: number) => rows<Activity>((sb) => sb.from("activity_log").select("kind,ref_id,post_id,at").order("at", { ascending: false }).limit(limit));
export const minutesByDay = (days: number) => rows<{ day: string; minutes: number }>((sb) => sb.from("activity_time").select("day,minutes").gte("day", new Date(Date.now() - (days - 1) * DAY_MS).toISOString().slice(0, ISO_DAY)).order("day"));
export const breaks = async (): Promise<Breaks> => (await rows<Breaks>((sb) => sb.from("break_prefs").select("break_after_minutes,daily_minutes"))).rows[0] ?? { break_after_minutes: null, daily_minutes: null };
export const quiet = async (): Promise<Quiet | null> => (await rows<Quiet>((sb) => sb.from("quiet_hours").select("starts,ends,time_zone"))).rows[0] ?? null;
export const belled = async (target: string) => (await rows<{ target: string }>((sb) => sb.from("notify_bells").select("target").eq("target", target))).rows.length > 0;
export async function tick(): Promise<number | null> {
  const { data, error } = await (await supabaseServer()).rpc("activity_tick");
  return error ? null : Number(data);
}

export const addNote = (post: string, body: string, source_url: string | null) => run((sb) => sb.from("context_notes").insert({ post_id: post, body, source_url }));
export const rateNote = (note: string, helpful: boolean) => run((sb) => sb.from("note_ratings").upsert({ note_id: note, helpful }, { onConflict: "note_id,rater" }));
export const removeNote = (note: string, me: string) => run((sb) => sb.from("context_notes").update({ removed_at: new Date().toISOString(), removed_by: me }).eq("id", note));
export const save = (post: string, on: boolean, me: string) => run((sb) => (on ? sb.from("saves").insert({ post_id: post }) : sb.from("saves").delete().eq("post_id", post).eq("member", me)));
export const newCollection = (name: string) => run((sb) => sb.from("collections").insert({ name }).select("id").single());
export const addToCollection = (c: string, post: string) => run((sb) => sb.from("collection_items").insert({ collection_id: c, post_id: post }));
export const shareCollection = (c: string, member: string) => run((sb) => sb.from("collection_members").insert({ collection_id: c, member }));
export const setBreaks = (b: Breaks, me: string) => run((sb) => sb.from("break_prefs").upsert({ member: me, break_after_minutes: b.break_after_minutes, daily_minutes: b.daily_minutes, updated_at: new Date().toISOString() }, { onConflict: "member" }));
export const setQuiet = (q: Quiet | null, me: string) => run((sb) => (q ? sb.from("quiet_hours").upsert({ member: me, starts: q.starts, ends: q.ends, time_zone: q.time_zone, updated_at: new Date().toISOString() }, { onConflict: "member" }) : sb.from("quiet_hours").delete().eq("member", me)));
export const setBell = (target: string, on: boolean) => run((sb) => (on ? sb.from("notify_bells").insert({ target }) : sb.from("notify_bells").delete().eq("target", target)));
export const setAiLabel = (post: string, on: boolean) => run((sb) => (on ? sb.from("ai_labels").upsert({ post_id: post, label: "made_with_ai" }, { onConflict: "post_id" }) : sb.from("ai_labels").delete().eq("post_id", post)));
