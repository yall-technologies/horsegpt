"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { isUuid } from "../domain/social-core";
import { SLUG_TAIL } from "../config/caps";
import { joinCommunity, saveCommunity, saveEpisode, saveStream, setStreamStatus } from "./live-data";

export type LiveState = { error?: string; done?: boolean };
const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const opt = (f: FormData, k: string) => text(f, k) || null;

// Go live now, or schedule a stream. The watch address comes from whatever streaming service the host uses.
export async function goLiveAction(_: LiveState, form: FormData): Promise<LiveState> {
  if (!(await getMe())) return { error: "Sign in again." };
  const now = form.get("when") !== "later";
  const at = now ? new Date() : new Date(text(form, "starts_at"));
  if (Number.isNaN(at.getTime())) return { error: "Pick when it starts." };
  const r = await saveStream({ title: text(form, "title"), about: opt(form, "about"), playback_url: opt(form, "playback_url"), starts_at: at.toISOString(), status: now ? "live" : "scheduled" });
  if (!r.ok) return { error: r.error };
  revalidatePath("/live");
  redirect(`/live/${r.id}`);
}

export async function streamStatusAction(form: FormData) {
  const id = String(form.get("id") ?? "");
  const status = form.get("status") === "ended" ? "ended" : "live";
  if (isUuid(id)) await setStreamStatus(id, status);
  revalidatePath("/live", "layout");
}

export async function addEpisodeAction(_: LiveState, form: FormData): Promise<LiveState> {
  if (!(await getMe())) return { error: "Sign in again." };
  const r = await saveEpisode({ show_title: text(form, "show_title"), title: text(form, "title"), about: opt(form, "about"), audio_url: text(form, "audio_url") });
  if (!r.ok) return { error: r.error };
  revalidatePath("/live");
  return { done: true };
}

export async function newCommunityAction(_: LiveState, form: FormData): Promise<LiveState> {
  if (!(await getMe())) return { error: "Sign in again." };
  const name = text(form, "name");
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") + "-" + crypto.randomUUID().slice(0, SLUG_TAIL);
  const r = await saveCommunity({ slug, name, about: opt(form, "about"), price_ref: opt(form, "price_ref") });
  if (!r.ok) return { error: r.error };
  revalidatePath("/live");
  return { done: true };
}

export async function joinCommunityAction(_: LiveState, form: FormData): Promise<LiveState> {
  if (!(await getMe())) return { error: "Sign in again." };
  const id = String(form.get("id") ?? "");
  if (!isUuid(id)) return { error: "Reload the page and try again." };
  const r = await joinCommunity(id, form.get("join") === "1");
  if (!r.ok) return { error: r.error };
  revalidatePath("/live");
  return { done: true };
}
