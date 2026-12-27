"use server";
import { runSave } from "@features/money/server";
import { id as idIn, words, type FormResult } from "@core/forms/read";
import { BOXES } from "../config/cover-limits";
import { picksIn } from "../domain/packet";

/** Puts the ticked records in a claim packet, copied as they read today. */
export async function packetSaveAction(f: FormData): Promise<FormResult> {
  const id = idIn(f, "id");
  if (!id) return { ok: false, message: "That claim is gone. Reload the page." };
  const items = picksIn(f.getAll("pick").map(String));
  return runSave("packet save", async (sb) => {
    const { error } = await sb.rpc("cover_packet_set", { p_claim: id, p_items: items, p_note: words(f, "note", BOXES.packetNote) });
    return { error, message: "Saved. Read it over before you send it." };
  });
}
