import "server-only";
import { z } from "zod";
import { db } from "@core/data/db";
import { getCalendarItem } from "@/lib/data/calendar";
import { str, opt, isErr, deleteRow, itemFor } from "./kit";
import { define, type Done } from "./types";

const BARE_10 = 10;
const BARE_120 = 120;
export const markItemDoneAction = define({
  key: "mark_item_done", label: "Mark a calendar item done", area: "calendar", risk: "auto", reach: "private",
  describe: "Mark an open item on the member's calendar done (its next open date, or the date they name). For care items this also writes it on the horse's record and books the next one, like the Done button.",
  input: z.object({ item: str(200), horse: opt(BARE_120), date: opt(BARE_10).describe("The item's date if they said") }),
  preview: async (a) => `Mark "${a.item}" done`,
  run: async (a, ctx) => {
    const hit = await itemFor(a.item, a.horse, a.date, ctx);
    if (isErr(hit)) return { ok: false, error: hit.error };
    const item = await getCalendarItem(hit.id);
    if (!item) return { ok: false, error: "That item is already done." };
    const { sb } = await db();
    const { data, error } = await sb.rpc("calendar_complete", { p_event: item.id, p_occurs_at: item.occursAt, p_action: "done" });
    if (error?.message.includes("HG_PHOTO")) return { ok: false, error: "That chore needs a photo when it's done. Mark it done in Barn, under Team and chores, and add the photo there." };
    if (error) return { ok: false, error: "That didn't save. Try again, or tap Done on the calendar." };
    const out = (data ?? {}) as { record_id?: string | null; next_event_id?: string | null };
    return { ok: true, summary: `Marked "${item.title}" (${hit.on}) done${out.record_id ? " and logged it on the record" : ""}`,
      result: { event: item.id, occurs_at: item.occursAt, record_id: out.record_id ?? null, next_event_id: out.next_event_id ?? null }, link: "/calendar" };
  },
  undo: async (r) => {
    const { sb } = await db();
    const { error } = await sb.rpc("calendar_complete", { p_event: r.event, p_occurs_at: r.occurs_at, p_action: "reopen" });
    if (error) return { ok: false, error: "Undo didn't go through. Reopen it on the calendar." };
    if (typeof r.record_id === "string") await deleteRow("care_records", r.record_id);
    if (typeof r.next_event_id === "string") await deleteRow("calendar_events", r.next_event_id);
    return { ok: true };
  },
});
