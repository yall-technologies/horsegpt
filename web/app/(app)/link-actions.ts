"use server";
import { revalidatePath } from "next/cache";
import { linkOptions, saveLinks } from "@/lib/data/links";
import { parseLinks, SOURCE_KINDS, type LinkRef, type SourceKind } from "@/lib/links";

export async function loadLinkOptionsAction(): Promise<LinkRef[]> {
  try { return await linkOptions(); } catch { return []; }
}

/** Relink one existing record (an upload, a ride, a video...). */
export async function saveLinksAction(source: string, sourceId: string, json: string, path?: string): Promise<{ ok: boolean; message: string }> {
  if (!(SOURCE_KINDS as readonly string[]).includes(source) || !/^[0-9a-f-]{36}$/i.test(sourceId)) return { ok: false, message: "That record isn't there any more." };
  try {
    const r = await saveLinks(source as SourceKind, sourceId, parseLinks(json));
    if (!r.ok) return { ok: false, message: r.error };
    if (path) revalidatePath(path);
    return { ok: true, message: "Links saved." };
  } catch { return { ok: false, message: "No signal, or the server didn't answer. Nothing was changed." }; }
}
