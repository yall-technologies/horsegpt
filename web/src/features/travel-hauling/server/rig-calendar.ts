import "server-only";
import { zonedToUtc } from "@/lib/care-dates";
import { save } from "../data/call";

// Upkeep that's due again goes on the calendar, tied to the upkeep line so deleting the line takes it off.
const TITLE_MAX = 200;
const SOURCE = "rig_checks";

export const addRigDue = (due: { rigId: string; checkId: string; title: string; dueOn: string; tz: string }) =>
  save("addRigDue", (sb, me) => sb.from("calendar_events").insert({
    created_by: me, area_code: "travel", kind: "reminder", title: due.title.slice(0, TITLE_MAX), starts_at: zonedToUtc(due.dueOn, null, due.tz),
    all_day: true, tz: due.tz, equipment_id: due.rigId, source_table: SOURCE, source_id: due.checkId,
  }).select("id"));

/** A line with no date never had an event, so finding nothing to cancel is fine. */
export const cancelRigDue = (checkId: string) =>
  save("cancelRigDue", async (sb) => {
    const { error } = await sb.from("calendar_events").update({ status: "cancelled" }).eq("source_table", SOURCE).eq("source_id", checkId).eq("status", "open");
    return { error };
  });
