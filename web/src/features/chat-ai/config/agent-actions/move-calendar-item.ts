import "server-only";
import { z } from "zod";
import { db } from "@core/data/db";
import { getCalendarItem, moveCalendarItem } from "@/lib/data/calendar";
import { dayOf } from "../../domain/agent-policy";
import { str, opt, isErr, itemFor } from "./kit";
import { define } from "./types";

const BARE_10 = 10;
const BARE_120 = 120;
export const moveCalendarItemAction = define({
  key: "move_calendar_item", label: "Move a calendar item", area: "calendar", risk: "auto", reach: "private",
  describe: "Move one open item on the member's calendar (its next open date, or the date they name) to another day. Keeps the time.",
  input: z.object({ item: str(200).describe("What it is called, e.g. farrier, vet visit"), horse: opt(BARE_120), from_date: opt(BARE_10), to_date: str(BARE_10).describe("YYYY-MM-DD, today or tomorrow") }),
  preview: async (a) => `Move "${a.item}" to ${a.to_date}`,
  run: async (a, ctx) => {
    const to = dayOf(a.to_date, ctx.today);
    if (!to) return { ok: false, error: "Say the new date like 2026-12-20." };
    const hit = await itemFor(a.item, a.horse, a.from_date, ctx);
    if (isErr(hit)) return { ok: false, error: hit.error };
    const item = await getCalendarItem(hit.id);
    if (!item) return { ok: false, error: "That item has no open date left." };
    const r = await moveCalendarItem(item, to, ctx.tz);
    if (!r.ok) return { ok: false, error: r.error };
    return { ok: true, summary: `Moved "${item.title}" from ${hit.on} to ${to}`, result: { event: item.id, occurs_at: item.occursAt }, link: "/calendar" };
  },
  undo: async (r) => {
    const { sb } = await db();
    // Put the date back where it was: drop the move for that one date.
    const { error } = await sb.rpc("calendar_complete", { p_event: r.event, p_occurs_at: r.occurs_at, p_action: "move", p_move_to: r.occurs_at });
    return error ? { ok: false, error: "Undo didn't go through. Move it back on the calendar." } : { ok: true };
  },
});
