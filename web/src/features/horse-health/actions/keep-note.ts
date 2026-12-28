"use server";
import { getTz } from "@core/config/tz";
import { send } from "../data/call";
import { showAgain } from "../services/show-again";
import type { ActionResult } from "../domain/result";

/** Puts a note that came back through a link on the horse, as a vet visit. */
export async function keepNoteAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  const kept = await send<string>("health_share_note_keep", { p_note: String(f.get("id") ?? ""), p_tz: await getTz() });
  if (!kept.ok) return { ok: false, message: kept.error };
  await showAgain(String(f.get("horse") ?? ""));
  return { ok: true, message: "It's on the horse's record as a vet visit." };
}
