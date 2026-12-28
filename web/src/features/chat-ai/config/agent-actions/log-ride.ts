import "server-only";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { callName } from "@/lib/data/care";
import { addLog, deleteLog } from "@features/riding-training/server";
import { LOG_KINDS } from "@features/riding-training";
import { dayOf } from "../../domain/agent-policy";
import { opt, horseFor, isErr } from "./kit";
import { define } from "./types";

const BARE_5 = 5;
const BARE_10 = 10;
const BARE_120 = 120;
const BARE_1000 = 1000;
const BARE_1440 = 1440;
export const logRideAction = define({
  key: "log_ride", label: "Log a ride", area: "riding", risk: "auto", reach: "private",
  describe: `Save a ride, lesson or workout the member did. kind is one of: ${LOG_KINDS.map((k) => k[0]).join(", ")}. how_it_went is 1 (rough) to 5 (great).`,
  input: z.object({
    kind: z.enum(LOG_KINDS.map((k) => k[0]) as [string, ...string[]]), horse: opt(BARE_120), date: opt(BARE_10),
    minutes: z.number().int().min(1).max(BARE_1440).optional(), what: opt(200), how_it_went: z.number().int().min(1).max(BARE_5).optional(), notes: opt(BARE_1000),
  }),
  preview: async (a) => `Log a ${a.kind}${a.horse ? ` on ${a.horse}` : ""}`,
  run: async (a, ctx) => {
    const h = await horseFor(a.horse);
    if (isErr(h)) return { ok: false, error: h.error };
    const date = dayOf(a.date, ctx.today) ?? ctx.today;
    const r = await addLog({ animalId: h?.id ?? null, kind: a.kind, onDate: date, minutes: a.minutes ?? null, what: a.what || null, howItWent: a.how_it_went ?? null, notes: a.notes || null, clientRef: randomUUID() });
    if (!r.ok) return { ok: false, error: r.error };
    return { ok: true, summary: `Logged a ${a.kind}${a.minutes ? ` (${a.minutes} min)` : ""}${h ? ` on ${callName(h)}` : ""}, ${date}`, result: { table: "training_logs", id: r.id }, link: "/ride/log" };
  },
  undo: async (r) => { const x = await deleteLog(String(r.id)); return x.ok ? { ok: true } : { ok: false, error: x.error }; },
});
