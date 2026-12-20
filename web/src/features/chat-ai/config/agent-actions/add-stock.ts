import "server-only";
import { z } from "zod";
import { addStock, deleteStock, listStock } from "@/lib/data/stock";
import { STOCK_KINDS, STOCK_USES, STOCK_SEXES } from "@/lib/stock-use";
import { dayOf } from "../../domain/agent-policy";
import { str, opt } from "./kit";
import { define } from "./types";

const BARE_10 = 10;
const BARE_40 = 40;
const BARE_50 = 50;
const BARE_4000 = 4000;
export const addStockAction = define({
  key: "add_stock", label: "Add a head of stock", area: "stock", risk: "auto", reach: "private",
  describe: `Add one head of cattle or other stock to the member's own stock list (private), by its tag or name. kind is one of: ${STOCK_KINDS.map((k) => k[0]).join(", ")}. use_for is one of: ${STOCK_USES.map((k) => k[0]).join(", ")}. sex is one of: ${STOCK_SEXES.map((k) => k[0]).join(", ")}.`,
  input: z.object({
    tag: str(BARE_40).describe("Ear tag number or name"), kind: z.enum(STOCK_KINDS.map((k) => k[0]) as [string, ...string[]]).default("cattle"),
    kind_other: opt(BARE_40).describe("What it is, when kind is other"), use_for: z.enum(STOCK_USES.map((k) => k[0]) as [string, ...string[]]).optional(),
    sex: z.enum(STOCK_SEXES.map((k) => k[0]) as [string, ...string[]]).optional(), born_on: opt(BARE_10).describe("YYYY-MM-DD if known"),
    color: opt(BARE_40), weight_lb: z.number().int().min(1).max(BARE_4000).optional(), notes: opt(500),
    max_runs_per_day: z.number().int().min(1).max(BARE_50).optional().describe("Only if the member said a limit"),
  }),
  preview: async (a) => `Add ${a.kind === "other" && a.kind_other ? a.kind_other : a.kind} #${a.tag} to your stock`,
  run: async (a, ctx) => {
    const { rows, state } = await listStock();
    if (state === "error") return { ok: false, error: "Your stock list could not be read right now. Try again in a minute." };
    if (rows.some((s) => s.tag.toLowerCase() === a.tag.toLowerCase() && s.status !== "sold" && s.status !== "died"))
      return { ok: false, error: `Tag ${a.tag} is already on your stock list.` };
    const born = a.born_on ? dayOf(a.born_on, ctx.today) : null;
    const r = await addStock({ tag: a.tag, kind: a.kind, kind_other: a.kind === "other" ? a.kind_other || null : null, use_for: a.use_for ?? null,
      sex: a.sex ?? null, born_on: born, color: a.color || null, weight_lb: a.weight_lb ?? null, notes: a.notes || null,
      max_runs_per_day: a.max_runs_per_day ?? BARE_10, for_sale: false });
    if (!r.ok) return { ok: false, error: r.error };
    return { ok: true, summary: `Added ${a.kind === "other" && a.kind_other ? a.kind_other : a.kind} #${a.tag} to your stock`, result: { table: "stock_animals", id: r.id }, link: `/stock/${r.id}` };
  },
  undo: async (r) => {
    if (typeof r.id !== "string") return { ok: false, error: "Nothing to undo." };
    const x = await deleteStock(r.id);
    return x.ok ? { ok: true } : { ok: false, error: "Undo didn't go through. Remove it on the Stock page." };
  },
});
