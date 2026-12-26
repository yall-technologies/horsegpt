import "server-only";
import { db, loaded } from "@core/data/db";
import { liveText } from "@core/policy/live";
import { listFromSetting } from "../domain/day-filter";

/** Why each scratched entry is out, and the reasons the office can tap. */
export async function dayEntryExtras(eventId: string): Promise<{ scratchedWhy: Record<string, string>; reasons: string[] }> {
  const { sb } = await db();
  const [{ data, error }, reasons] = await Promise.all([
    sb.from("entries").select("id,scratch_reason").eq("event_id", eventId).not("scratch_reason", "is", null),
    liveText("producer_scratch_reasons").catch(() => ""), // typing a reason still works
  ]);
  const rows = loaded((data ?? []) as { id: string; scratch_reason: string }[], error, "dayEntryExtras").rows;
  return { scratchedWhy: Object.fromEntries(rows.map((r) => [r.id, r.scratch_reason])), reasons: listFromSetting(reasons) };
}
