import "server-only";
import { z } from "zod";
import { db } from "@core/data/db";
import { LOOK_AT_PAPER, positiveCoggins, READS_POSITIVE } from "@/lib/coggins-saved";
import { addCareRecord, callName } from "@/lib/data/care";
import { addCalendarItem } from "@/lib/data/calendar";
import { kindOf } from "@/lib/care-kinds";
import { zonedToUtc } from "@/lib/care-dates";
import { dayOf } from "../../domain/agent-policy";
import { str, opt, horseFor, isErr, deleteRow, CARE_KEYS } from "./kit";
import { define } from "./types";

const BARE_7 = 7;
const BARE_10 = 10;
const BARE_60 = 60;
const BARE_104 = 104;
const BARE_120 = 120;
const BARE_1000 = 1000;
const BARE_100000 = 100000;
export const logCareAction = define({
  key: "log_care", label: "Log care", area: "barn care", risk: "auto", reach: "private",
  describe: `Save a care record that already happened on one of the member's horses: shots, Coggins, deworming, farrier, dental, vet visit, medication, feed change, note. kind is one of: ${CARE_KEYS.join(", ")}.`,
  input: z.object({
    horse: str(BARE_120).describe("The horse's name as the member said it"), kind: z.enum(CARE_KEYS),
    date: opt(BARE_10).describe("YYYY-MM-DD, or today / yesterday. Default today"), title: opt(BARE_120),
    product: opt(BARE_120).describe("Vaccine, dewormer or medicine name"), dose: opt(BARE_60), given_by: opt(BARE_120).describe("Vet or farrier name"),
    findings: opt(BARE_1000).describe("What was found or done, in the member's words"), cost: z.number().min(0).max(BARE_100000).optional().describe("Dollars"),
    next_in_weeks: z.number().int().min(1).max(BARE_104).optional().describe("When the next one is due, in weeks, if the member said"),
  }),
  preview: async (a, ctx) => {
    const h = await horseFor(a.horse);
    if (isErr(h)) return h;
    return `Log ${kindOf(a.kind)?.label ?? a.kind}${a.product ? ` (${a.product})` : ""} for ${h ? callName(h) : a.horse}, ${dayOf(a.date, ctx.today) ?? a.date}`;
  },
  run: async (a, ctx) => {
    const h = await horseFor(a.horse);
    if (isErr(h)) return { ok: false, error: h.error };
    if (!h) return { ok: false, error: "Say which horse." };
    const date = dayOf(a.date, ctx.today);
    if (!date) return { ok: false, error: "Say the date like 2026-12-14, today or yesterday." };
    if (date > ctx.today) return { ok: false, error: "That date is in the future. Ask me to add a reminder instead." };
    const k = kindOf(a.kind)!;
    const details: Record<string, string> = {};
    if (a.product) details.product = a.product;
    if (a.dose) details.dose = a.dose;
    if (a.given_by) details.givenBy = a.given_by;
    if (a.findings) details.findings = a.findings;
    const title = a.title || (a.product ? a.product : k.label);
    const saved = await addCareRecord({ animalId: h.id, area: k.area, kind: a.kind, title, date, details, cost: a.cost ?? null });
    if (!saved.ok) return { ok: false, error: saved.error };
    let dueId: string | null = null;
    if (a.next_in_weeks) {
      const d = new Date(date + "T12:00:00Z");
      d.setUTCDate(d.getUTCDate() + a.next_in_weeks * BARE_7);
      const due = await addCalendarItem({
        animalId: h.id, area: k.area, kind: a.kind, title: `${title} due`, startsAt: zonedToUtc(d.toISOString().slice(0, BARE_10), null, ctx.tz),
        allDay: true, sourceKind: "care_record", sourceId: saved.id,
      });
      if (due.ok) dueId = due.id;
    }
    const warning = positiveCoggins(a.kind, `${a.title ?? ""} ${a.findings ?? ""}`) ? `. ${READS_POSITIVE} ${LOOK_AT_PAPER}` : "";
    return { ok: true, summary: `Logged ${title} for ${callName(h)} on ${date}${dueId ? `, next one on the calendar` : ""}${warning}`, result: { table: "care_records", id: saved.id, due: dueId }, link: `/care/${h.id}` };
  },
  undo: async (r) => {
    const { sb } = await db();
    if (typeof r.due === "string") await sb.from("calendar_events").delete().eq("id", r.due);
    await sb.from("expenses").delete().eq("care_record_id", String(r.id));
    return deleteRow("care_records", r.id);
  },
});
