import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import type { Done } from "../feed/social-data";

// Corral W41 (S25, change file 20261219112500): co-hosts, reminders, Q and A, moderators, clips, audio rooms,
// watch together. Row security decides who sees and changes what.
export type Cohost = { member: string; role: "cohost" | "guest"; status: "invited" | "accepted" | "declined" };
export type Question = { id: string; asker: string; body: string; answered_at: string | null; pinned_at: string | null; hidden_at: string | null; created_at: string };
export type Clip = { id: string; title: string; start_s: number; end_s: number };
export type Room = { id: string; host: string; title: string; about: string | null; status: string; starts_at: string };
export type RoomPerson = { member: string; role: "host" | "speaker" | "listener"; hand_up: boolean };
export type Party = { id: string; host: string; title: string; stream_id: string | null; video_id: string | null; starts_at: string; ended_at: string | null };
export type PartyComment = { id: string; author: string; body: string; created_at: string };
export type Slot = { id: string; title: string; starts_at: string; reminders: number; reminded: boolean };
type Sb = Awaited<ReturnType<typeof supabaseServer>>;
type Err = { message?: string } | null;

const SAY: [RegExp, string][] = [
  [/HG_MIN_FOLLOWERS/, "You need a few more followers to go live."],
  [/HG_NOT_YOURS/, "Only a host can do that."],
  [/HG_OFF/, "That's switched off right now."],
  [/duplicate key/, "That's already done."],
  [/row-level security/, "You can't do that here."],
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
const rows = async <T,>(q: (sb: Sb) => PromiseLike<{ data: unknown; error: Err }>): Promise<Loaded<T>> => loadRows<T>(q(await supabaseServer()) as never);

export const cohosts = (s: string) => rows<Cohost>((sb) => sb.from("live_cohosts").select("member,role,status").eq("stream_id", s));
export const moderators = (s: string) => rows<{ member: string }>((sb) => sb.from("live_moderators").select("member").eq("stream_id", s));
export const questions = (s: string) => rows<Question>((sb) => sb.from("live_questions").select("id,asker,body,answered_at,pinned_at,hidden_at,created_at").eq("stream_id", s).order("pinned_at", { ascending: false, nullsFirst: false }).order("created_at"));
export const clips = (s: string) => rows<Clip>((sb) => sb.from("live_clips").select("id,title,start_s,end_s").eq("stream_id", s).order("start_s"));
export const schedule = (limit: number) => rows<Slot>((sb) => sb.from("live_schedule").select("id,title,starts_at,reminders,reminded").gte("starts_at", new Date().toISOString()).order("starts_at").limit(limit));
export const slot = (s: string) => rows<Slot>((sb) => sb.from("live_schedule").select("id,title,starts_at,reminders,reminded").eq("id", s));
export const canHost = async (s: string) => (await (await supabaseServer()).rpc("stream_can_host", { p_stream: s })).data === true;
export const canModerate = async (s: string) => (await (await supabaseServer()).rpc("live_can_moderate", { p_stream: s })).data === true;
export const rooms = (limit: number) => rows<Room>((sb) => sb.from("audio_rooms").select("id,host,title,about,status,starts_at").neq("status", "ended").order("starts_at", { ascending: false }).limit(limit));
export const room = (id: string) => rows<Room>((sb) => sb.from("audio_rooms").select("id,host,title,about,status,starts_at").eq("id", id));
export const roomPeople = (id: string) => rows<RoomPerson>((sb) => sb.from("audio_room_people").select("member,role,hand_up").eq("room_id", id).order("joined_at"));
export const parties = (limit: number) => rows<Party>((sb) => sb.from("watch_parties").select("id,host,title,stream_id,video_id,starts_at,ended_at").is("ended_at", null).order("starts_at", { ascending: false }).limit(limit));
export const party = (id: string) => rows<Party>((sb) => sb.from("watch_parties").select("id,host,title,stream_id,video_id,starts_at,ended_at").eq("id", id));
export const partyComments = (id: string, limit: number) => rows<PartyComment>((sb) => sb.from("watch_party_comments").select("id,author,body,created_at").eq("party_id", id).order("created_at").limit(limit));

export const invite = (s: string, member: string, role: "cohost" | "guest") => run((sb) => sb.from("live_cohosts").insert({ stream_id: s, member, role }));
export const answerInvite = (s: string, me: string, yes: boolean) => run((sb) => sb.from("live_cohosts").update({ status: yes ? "accepted" : "declined" }).eq("stream_id", s).eq("member", me));
export const addModerator = (s: string, member: string) => run((sb) => sb.from("live_moderators").insert({ stream_id: s, member }));
export const remind = (s: string, on: boolean, me: string) => run((sb) => (on ? sb.from("live_reminders").insert({ stream_id: s }) : sb.from("live_reminders").delete().eq("stream_id", s).eq("member", me)));
export const ask = (s: string, body: string) => run((sb) => sb.from("live_questions").insert({ stream_id: s, body }));
export const markQuestion = (id: string, col: "answered_at" | "pinned_at" | "hidden_at", on: boolean) => run((sb) => sb.from("live_questions").update({ [col]: on ? new Date().toISOString() : null }).eq("id", id));
export const addClip = (s: string, title: string, start_s: number, end_s: number) => run((sb) => sb.from("live_clips").insert({ stream_id: s, title, start_s, end_s }));
export const setReplay = (s: string, replay_url: string | null) => run((sb) => sb.from("streams").update({ replay_url }).eq("id", s));
export const openRoom = (title: string, about: string | null) => run((sb) => sb.from("audio_rooms").insert({ title, about }).select("id").single());
export const joinRoom = (id: string) => run((sb) => sb.from("audio_room_people").insert({ room_id: id }));
export const leaveRoom = (id: string, me: string) => run((sb) => sb.from("audio_room_people").delete().eq("room_id", id).eq("member", me));
export const setHand = (id: string, me: string, up: boolean) => run((sb) => sb.from("audio_room_people").update({ hand_up: up }).eq("room_id", id).eq("member", me));
export const setRole = (id: string, member: string, role: "speaker" | "listener") => run((sb) => sb.from("audio_room_people").update({ role, hand_up: false }).eq("room_id", id).eq("member", member));
export const endRoom = (id: string) => run((sb) => sb.from("audio_rooms").update({ status: "ended", ended_at: new Date().toISOString() }).eq("id", id));
export const startParty = (title: string, stream_id: string | null, video_id: string | null) => run((sb) => sb.from("watch_parties").insert({ title, stream_id, video_id }).select("id").single());
export const sayInParty = (id: string, body: string) => run((sb) => sb.from("watch_party_comments").insert({ party_id: id, body }));
