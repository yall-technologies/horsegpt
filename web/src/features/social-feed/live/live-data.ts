import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { isMissing, loadRows, type Loaded } from "@core/data/safe";

// SO-24: live streams, podcasts and communities (change file 20261219110900). Row security decides who sees what.
export type Stream = { id: string; owner_id: string; title: string; about: string | null; status: "scheduled" | "live" | "ended"; starts_at: string; playback_url: string | null; replay_url?: string | null };
export type Episode = { id: string; show_title: string; title: string; about: string | null; audio_url: string; published_at: string };
export type Community = { id: string; slug: string; name: string; about: string | null; paid: boolean; members: number; joined: boolean; mine: boolean };
export type Saved = { ok: true; id?: string } | { ok: false; error: string };

const COLS = "id,owner_id,title,about,status,starts_at,playback_url,replay_url";
const WHY: [RegExp, string][] = [
  [/HG_PAID/, "This community is paid. Join it through checkout."],
  [/row-level security/, "Going live is switched off right now, or this isn't yours."],
  [/check/, "Check the address starts with https:// and the title is filled in."],
];
const fail = (e: { message?: string; code?: string }): Saved => ({ ok: false, error: isMissing(e) ? "This isn't switched on yet. Nothing was saved." : WHY.find(([re]) => re.test(e.message ?? ""))?.[1] ?? "That didn't go through. Check your signal and try again." });

export async function streams(status: "live" | "scheduled", limit: number): Promise<Loaded<Stream>> {
  const sb = await supabaseServer();
  const q = sb.from("streams").select(COLS).eq("status", status).order("starts_at", { ascending: status === "scheduled" }).limit(limit);
  return loadRows<Stream>(q);
}
export async function stream(id: string): Promise<Stream | null> {
  const sb = await supabaseServer();
  const r = await loadRows<Stream>(sb.from("streams").select(COLS).eq("id", id).limit(1));
  return r.rows[0] ?? null;
}
export async function episodes(limit: number): Promise<Loaded<Episode>> {
  const sb = await supabaseServer();
  return loadRows<Episode>(sb.from("podcast_episodes").select("id,show_title,title,about,audio_url,published_at").order("published_at", { ascending: false }).limit(limit));
}
export async function communities(limit: number): Promise<Loaded<Community>> {
  const sb = await supabaseServer();
  return loadRows<Community>(sb.rpc("community_list", { p_limit: limit }));
}

export async function saveStream(s: { title: string; about: string | null; playback_url: string | null; starts_at: string; status: "scheduled" | "live" }): Promise<Saved> {
  const sb = await supabaseServer();
  const { data, error } = await sb.from("streams").insert(s).select("id").single();
  return error ? fail(error) : { ok: true, id: (data as { id: string }).id };
}
export async function setStreamStatus(id: string, status: "live" | "ended"): Promise<Saved> {
  const sb = await supabaseServer();
  const { error } = await sb.from("streams").update(status === "ended" ? { status, ended_at: new Date().toISOString() } : { status }).eq("id", id);
  return error ? fail(error) : { ok: true };
}
export async function saveEpisode(e: { show_title: string; title: string; about: string | null; audio_url: string }): Promise<Saved> {
  const sb = await supabaseServer();
  const { error } = await sb.from("podcast_episodes").insert(e);
  return error ? fail(error) : { ok: true };
}
export async function saveCommunity(c: { slug: string; name: string; about: string | null; price_ref: string | null }): Promise<Saved> {
  const sb = await supabaseServer();
  const { error } = await sb.from("communities").insert(c);
  return error ? fail(error) : { ok: true };
}
export async function joinCommunity(id: string, join: boolean): Promise<Saved> {
  const sb = await supabaseServer();
  const { error } = join ? await sb.rpc("community_join", { p_community: id }) : await sb.from("community_members").delete().eq("community_id", id).neq("role", "owner");
  return error ? fail(error) : { ok: true };
}
