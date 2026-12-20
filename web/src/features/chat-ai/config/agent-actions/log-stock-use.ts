import "server-only";
import { z } from "zod";
import { listStock, addUse, deleteRow as deleteStockRow } from "@/lib/data/stock";
import { dayOf } from "../../domain/agent-policy";
import { str, opt } from "./kit";
import { define } from "./types";

const BARE_10 = 10;
const BARE_40 = 40;
const BARE_80 = 80;
export const logStockUseAction = define({
  key: "log_stock_use", label: "Log stock use", area: "stock", risk: "auto", reach: "private",
  describe: "Log how many runs one head of the member's stock was used on a day (roping, cutting, practice). Name it by its tag.",
  input: z.object({
    tag: str(BARE_40).describe("The animal's ear tag or name"), runs: z.number().int().min(1).max(100),
    date: opt(BARE_10).describe("YYYY-MM-DD, or today / yesterday. Default today"), what: opt(BARE_80).describe("What it was used for, e.g. team roping practice"), notes: opt(500),
  }),
  preview: async (a) => `Log ${a.runs} run${a.runs === 1 ? "" : "s"} for #${a.tag}`,
  run: async (a, ctx) => {
    const { rows, state } = await listStock();
    if (state === "error") return { ok: false, error: "Your stock list could not be read right now. Try again in a minute." };
    const hits = rows.filter((s) => s.tag.toLowerCase() === a.tag.trim().replace(/^#/, "").toLowerCase());
    if (!hits.length) return { ok: false, error: `Tag ${a.tag} isn't on your stock list. Add it first.` };
    if (hits.length > 1) return { ok: false, error: `More than one of your stock has tag ${a.tag}. Log it on its page.` };
    const on = a.date ? dayOf(a.date, ctx.today) : ctx.today;
    if (!on) return { ok: false, error: `"${a.date}" isn't a date I can read.` };
    const stock = hits[0];
    if (!stock) return { ok: false, error: `Tag ${a.tag} isn't on your stock list. Add it first.` };
    const r = await addUse({ stockId: stock.id, usedOn: on, runs: a.runs, what: a.what || null, notes: a.notes || null });
    if (!r.ok) return { ok: false, error: r.error };
    return { ok: true, summary: `Logged ${a.runs} run${a.runs === 1 ? "" : "s"} for #${stock.tag} on ${on}`, result: { table: "stock_use_log", id: r.id }, link: `/stock/${stock.id}` };
  },
  undo: async (r) => {
    if (typeof r.id !== "string") return { ok: false, error: "Nothing to undo." };
    const x = await deleteStockRow("stock_use_log", r.id);
    return x.ok ? { ok: true } : { ok: false, error: "Undo didn't go through. Remove it on the animal's page." };
  },
});
