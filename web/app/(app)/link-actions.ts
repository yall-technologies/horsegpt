"use server";
import { revalidatePath } from "next/cache";
import { linkOptions, saveLinks } from "@/lib/data/links";
import { db } from "@/lib/data/db";
import { parseLinks, SOURCE_KINDS, type LinkRef, type SourceKind } from "@/lib/links";

export async function loadLinkOptionsAction(): Promise<LinkRef[]> {
  try { return await linkOptions(); } catch { return []; }
}

/** Relink one existing record (an upload, a ride, a video...). */
export async function saveLinksAction(source: string, sourceId: string, json: string, path?: string): Promise<{ ok: boolean; message: string }> {
  if (!(SOURCE_KINDS as readonly string[]).includes(source) || !/^[0-9a-f-]{36}$/i.test(sourceId)) return { ok: false, message: "That record isn't there any more." };
  try {
    const refs = parseLinks(json);
    const r = await saveLinks(source as SourceKind, sourceId, refs);
    if (!r.ok) return { ok: false, message: r.error };
    if (source === "upload") {
      // The horse an upload is filed to lives on uploads.animal_id (the upload's files are tied to it). Keep it in step:
      // first horse picked, or none when the member took every horse off.
      const horse = refs.find((x) => x.kind === "horse")?.id ?? null;
      const { sb } = await db();
      await sb.from("uploads").update({ animal_id: horse }).or(`batch_id.eq.${sourceId},id.eq.${sourceId}`);
    }
    if (path) revalidatePath(path);
    return { ok: true, message: "Links saved." };
  } catch { return { ok: false, message: "No signal, or the server didn't answer. Nothing was changed." }; }
}
