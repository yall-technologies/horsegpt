import "server-only";
import { z } from "zod";
import { callName, type Horse } from "@/lib/data/care";
import { addCalendarItem } from "@/lib/data/calendar";
import { zonedToUtc } from "@/lib/care-dates";
import { dayOf } from "../../domain/agent-policy";
import { str, opt, horseFor, ALREADY_GONE, isErr, deleteRow, AREA_KEYS } from "./kit";
import { define } from "./types";

const BARE_10 = 10;
const BARE_30 = 30;
const BARE_120 = 120;
export const addCalendarItemAction = define({
  key: "add_calendar_item", label: "Add to the calendar", area: "calendar", risk: "auto", reach: "private",
  describe: `Put a plan on the member's calendar for one horse or several (farrier, vet, shots, show, lesson, haul). One item per horse when they name several. area is one of: ${AREA_KEYS.join(", ")}.`,
  input: z.object({
    title: str(200), date: str(BARE_10).describe("YYYY-MM-DD, today or tomorrow"), time: z.string().regex(/^\d{2}:\d{2}$/).optional().describe("24-hour HH:MM"),
    horses: z.array(str(BARE_120)).max(BARE_30).optional().describe("Horse names; leave out for a barn-wide item"), area: z.enum(AREA_KEYS).optional(),
    repeat: z.enum(["none", "weekly", "monthly", "yearly"]).optional(), notes: opt(500),
  }),
  preview: async (a) => `Put "${a.title}" on your calendar on ${a.date}${a.horses?.length ? ` for ${a.horses.join(", ")}` : ""}`,
  run: async (a, ctx) => {
    const date = dayOf(a.date, ctx.today);
    if (!date) return { ok: false, error: "Say the date like 2026-12-20, today or tomorrow." };
    const horses: (Horse | null)[] = [];
    for (const said of a.horses?.length ? a.horses : [""]) {
      const h = await horseFor(said);
      if (isErr(h)) return { ok: false, error: h.error };
      horses.push(h);
    }
    const rule = a.repeat && a.repeat !== "none" ? `FREQ=${a.repeat.toUpperCase()}` : null;
    const ids: string[] = [];
    for (const h of horses) {
      const r = await addCalendarItem({ animalId: h?.id ?? null, area: a.area ?? "health", kind: "item", title: a.title, notes: a.notes || null,
        startsAt: zonedToUtc(date, a.time ?? null, ctx.tz), allDay: !a.time, repeatRule: rule });
      if (!r.ok) { for (const id of ids) await deleteRow("calendar_events", id); return { ok: false, error: r.error }; }
      ids.push(r.id);
    }
    const who = horses.filter(Boolean).map((h) => callName(h!));
    return { ok: true, summary: `Put "${a.title}" on ${date}${a.time ? ` at ${a.time}` : ""}${who.length ? ` for ${who.join(", ")}` : ""}`, result: { table: "calendar_events", ids }, link: "/calendar" };
  },
  undo: async (r) => {
    const ids = Array.isArray(r.ids) ? (r.ids as string[]) : [];
    if (!ids.length) return { ok: false, error: "Nothing to undo." };
    for (const id of ids) { const x = await deleteRow("calendar_events", id); if (!x.ok && x.error !== ALREADY_GONE) return x; }
    return { ok: true };
  },
});
