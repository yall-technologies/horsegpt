import "server-only";
import type { HorseAlert } from "../domain/alert";
import { editable } from "./editable";

/** Posts a missing or stolen alert for a member who may edit the horse. */
export async function openAlert(animal: string, v: HorseAlert): Promise<{ ok: true } | { ok: false; message: string }> {
  const sb = await editable(animal);
  if (!sb) return { ok: false, message: "Only owners and people with Can edit can post this." };
  const { error } = await sb.rpc("horse_alert_post", { p_animal: animal, p_kind: v.kind, p_seen_on: v.seen_on, p_place: v.place, p_details: v.details });
  if (!error) return { ok: true };
  return { ok: false, message: error.message.includes("HG_OFF") ? "Missing horse alerts are switched off right now." : "It didn't post. Check your signal and try again." };
}
