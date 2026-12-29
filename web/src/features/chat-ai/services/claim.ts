import "server-only";
import { db } from "@core/data/db";
import { WORKING, type LogRow, type Outcome } from "../domain/agent-engine-shared";
import { getLogRow } from "./get-log-row";

const NOT_TAKEN = "That didn't go through. Nothing was saved. Check your signal and try again.";
const CANCELLED = "This card was cancelled. Nothing was done.";
const CLOSED = "This card is already closed.";
const THREE_DIGITS = { first: 100, count: 900 };

/** The time of this tap, with three more digits so two taps in the same moment can be told apart. */
const tapStamp = () => new Date().toISOString().replace("Z", `${THREE_DIGITS.first + Math.floor(Math.random() * THREE_DIGITS.count)}Z`);

/** Takes a waiting card for one tap, and says why when it can't. Of two taps at the same moment only one gets it, so nothing is saved twice. */
export async function claim(id: string, change: Partial<Pick<LogRow, "status">> = {}): Promise<Outcome | null> {
  const { sb } = await db();
  const decidedAt = tapStamp();
  const { data, error } = await sb.from("agent_actions").update({ decided_at: decidedAt, ...change })
    .eq("id", id).eq("status", "pending").is("decided_at", null).select("id");
  if (data?.length) return null;
  if (error) {
    console.error("[agent] claim:", error.message);
    // The tap may have landed with only its answer lost, so look for this tap's own time on the card.
    const { data: mine } = await sb.from("agent_actions").select("id").eq("id", id).eq("decided_at", decidedAt);
    return mine?.length ? null : { ok: false, message: NOT_TAKEN };
  }
  const now = (await getLogRow(id))?.status;
  return { ok: false, message: now === "cancelled" ? CANCELLED : now === "pending" || !now ? WORKING : CLOSED };
}
