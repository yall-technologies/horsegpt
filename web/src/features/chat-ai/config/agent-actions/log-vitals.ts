import "server-only";
import { z } from "zod";
import { callName } from "@/lib/data/care";
import { addReading, deleteReading } from "@/lib/data/health";
import { dayOf } from "../../domain/agent-policy";
import { str, opt, horseFor, isErr } from "./kit";
import { define } from "./types";

const BARE_4 = 4;
const BARE_9 = 9;
const BARE_10 = 10;
const BARE_50 = 50;
const BARE_90 = 90;
const BARE_110 = 110;
const BARE_120 = 120;
const BARE_3000 = 3000;
export const logVitalsAction = define({
  key: "log_vitals", label: "Log vitals", area: "health", risk: "auto", reach: "private",
  describe: "Save a temperature (F), pulse, breathing rate, weight (lb) or body score for one of the member's horses.",
  input: z.object({
    horse: str(BARE_120), date: opt(BARE_10), temp_f: z.number().min(BARE_90).max(BARE_110).optional(), pulse: z.number().int().min(BARE_10).max(200).optional(),
    resp: z.number().int().min(BARE_4).max(BARE_120).optional(), weight_lb: z.number().min(BARE_50).max(BARE_3000).optional(), bcs: z.number().min(1).max(BARE_9).optional(), note: opt(500),
  }),
  preview: async (a) => `Save vitals for ${a.horse}`,
  run: async (a, ctx) => {
    const h = await horseFor(a.horse);
    if (isErr(h)) return { ok: false, error: h.error };
    if (!h) return { ok: false, error: "Say which horse." };
    if (a.temp_f == null && a.pulse == null && a.resp == null && a.weight_lb == null && a.bcs == null) return { ok: false, error: "Give at least one number." };
    const date = dayOf(a.date, ctx.today) ?? ctx.today;
    const r = await addReading(h.id, date, { vitals: true, temp_f: a.temp_f, pulse: a.pulse, resp: a.resp, weight_lb: a.weight_lb, bcs: a.bcs, note: a.note });
    if (!r.ok) return { ok: false, error: r.error };
    const bits = [a.temp_f != null && `${a.temp_f}°F`, a.pulse != null && `pulse ${a.pulse}`, a.resp != null && `breathing ${a.resp}`, a.weight_lb != null && `${a.weight_lb} lb`, a.bcs != null && `body score ${a.bcs}`].filter(Boolean);
    return { ok: true, summary: `Saved ${callName(h)}'s vitals: ${bits.join(", ")}`, result: { table: "care_records", id: r.id }, link: `/health/${h.id}` };
  },
  undo: async (r) => { const x = await deleteReading(String(r.id)); return x.ok ? { ok: true } : { ok: false, error: x.error }; },
});
