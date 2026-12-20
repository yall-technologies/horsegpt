import "server-only";
import { z } from "zod";
import { callName } from "@/lib/data/care";
import { addCalendarItem } from "@/lib/data/calendar";
import { zonedToUtc } from "@/lib/care-dates";
import { dayOf } from "../../domain/agent-policy";
import { str, opt, horseFor, isErr, deleteRow } from "./kit";
import { define } from "./types";

const BARE_10 = 10;
const BARE_120 = 120;
export const addReminderAction = define({
  key: "add_reminder", label: "Add a reminder", area: "calendar", risk: "auto", reach: "private",
  describe: "Put something coming up on the member's calendar (farrier, shots due, show, lesson), optionally for one horse.",
  input: z.object({
    title: str(200), date: str(BARE_10).describe("YYYY-MM-DD, today or tomorrow"), time: z.string().regex(/^\d{2}:\d{2}$/).optional().describe("24-hour HH:MM"),
    horse: opt(BARE_120), repeat: z.enum(["none", "weekly", "monthly", "yearly"]).optional(),
  }),
  preview: async (a) => `Add "${a.title}" to your calendar on ${a.date}`,
  run: async (a, ctx) => {
    const h = await horseFor(a.horse);
    if (isErr(h)) return { ok: false, error: h.error };
    const date = dayOf(a.date, ctx.today);
    if (!date) return { ok: false, error: "Say the date like 2026-12-20." };
    const rule = a.repeat && a.repeat !== "none" ? `FREQ=${a.repeat.toUpperCase()}` : null;
    const r = await addCalendarItem({
      animalId: h?.id ?? null, area: "health", kind: "item", title: a.title, startsAt: zonedToUtc(date, a.time ?? null, ctx.tz),
      allDay: !a.time, repeatRule: rule,
    });
    if (!r.ok) return { ok: false, error: r.error };
    return { ok: true, summary: `Added "${a.title}" on ${date}${a.time ? ` at ${a.time}` : ""}${h ? ` for ${callName(h)}` : ""}`, result: { table: "calendar_events", id: r.id }, link: `/calendar` };
  },
  undo: (r) => deleteRow("calendar_events", r.id),
});
