"use server";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { send } from "@core/desk/call";
import { isId } from "@core/desk/form";
import { TRY_AGAIN } from "@core/desk/words";
import { answerOf, heldFor } from "../data/answer";
import type { Answer, StopItem } from "../domain/visit-item";

const STATUSES = new Set<string>(["planned", "started", "done", "skipped", "gone"]);

export async function markStop(item: StopItem, member: string): Promise<Answer> {
  const held = await heldFor(member);
  if (held) return held;
  if (!isId(item.stop) || !STATUSES.has(item.status)) return { state: "refused", message: "Reload the page and try again." };
  if (item.status === "gone") {
    const { sb } = await db(), there = await loadRows(sb.from("pro_stops").select("id").eq("id", item.stop));
    if (there.state !== "ok") return { state: "later", message: TRY_AGAIN };
    // Taken off already, by an earlier send whose answer never reached the phone.
    if (there.rows.length === 0) return answerOf({ ok: true }, "Taken off.");
  }
  const at = Number.isNaN(Date.parse(item.at)) ? new Date().toISOString() : item.at;
  return answerOf(await send("pro_stop_mark", { p_stop: item.stop, p_status: item.status, p_at: at }), "Saved.");
}
