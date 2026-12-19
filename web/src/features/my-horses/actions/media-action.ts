"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import { supabaseService } from "@core/supabase/service";
import { ID_SUFFIX_CHARS, NOTE_TEXT, STORAGE_PATH_TEXT } from "../domain/text-limits";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const MOST_SECONDS = 86400;
export type MediaResult = { error?: string; done?: string };

// Photos and video tab: record an upload the phone just sent, make a photo the cover, or take one down.
export async function mediaAction(input: { tool: "add" | "cover" | "remove"; horse: string; media?: string; kind?: "photo" | "video"; path?: string; seconds?: number | null; caption?: string }): Promise<MediaResult> {
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  if (!UUID.test(input.horse)) return { error: "That horse wasn't found." };
  const sb = await supabaseServer();
  let error: string | null = null;
  if (input.tool === "add") {
    const path = String(input.path ?? "");
    if (!path.startsWith(`${me.userId}/horses/`) || path.length > STORAGE_PATH_TEXT) return { error: "That file didn't upload. Try again." };
    const secs = Number.isInteger(input.seconds) && (input.seconds as number) >= 0 && (input.seconds as number) <= MOST_SECONDS ? input.seconds : null;
    const r = await sb.rpc("horse_media_add", { p_animal: input.horse, p_kind: input.kind === "video" ? "video" : "photo", p_path: path, p_seconds: secs, p_caption: String(input.caption ?? "").slice(0, NOTE_TEXT) || null });
    error = r.error ? (/HG_NOT_EDITOR/.test(r.error.message) ? "Only people who can add records to this horse can add photos." : "That didn't save. Try again.") : null;
  } else if (UUID.test(String(input.media ?? ""))) {
    let cover: string | null = null;
    if (input.tool === "cover") {
      const can = await sb.rpc("can_edit_animal", { p_animal: input.horse });
      if (can.data !== true) return { error: "Only this horse's editors can choose the cover photo." };
      cover = await copyToOwner(input.horse, String(input.media));
    }
    const r = await sb.rpc("horse_media_set", { p_media: input.media, p_do: input.tool, p_cover_path: cover });
    error = r.error ? "Only this horse's editors can do that. Try again if you are one." : null;
  } else return { error: "That didn't save. Try again." };
  if (error) return { error };
  revalidatePath(`/horses/a-${input.horse}`);
  return { done: input.tool };
}

// The cover must sit in the owner's folder; a photo someone else added is copied there first (server only).
async function copyToOwner(horse: string, media: string): Promise<string | null> {
  const svc = supabaseService();
  if (!svc) return null;
  const [{ data: m }, { data: a }] = await Promise.all([svc.from("horse_media").select("path,kind,animal_id").eq("id", media).maybeSingle(), svc.from("animals").select("owner_id").eq("id", horse).maybeSingle()]);
  if (!m || m.kind !== "photo" || m.animal_id !== horse || !a?.owner_id || String(m.path).startsWith(`${a.owner_id}/`)) return null;
  const to = `${a.owner_id}/horses/${horse}-cover-${crypto.randomUUID().slice(0, ID_SUFFIX_CHARS)}.jpg`;
  const { error } = await svc.storage.from("photos").copy(String(m.path), to);
  return error ? null : to;
}
