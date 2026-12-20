import "server-only";
import { z } from "zod";
import { addAlert, removeAlert } from "@/lib/data/market";
import { KINDS as AD_KINDS, parseFilters, describeFilters, alertFilters } from "@/lib/market/core";
import { opt } from "./kit";
import { define } from "./types";

const BARE_40 = 40;
const BARE_80 = 80;
const BARE_10_000_000 = 10_000_000;
export const saveMarketSearchAction = define({
  key: "save_market_search", label: "Save a marketplace search", area: "marketplace", risk: "auto", reach: "private",
  describe: `Save a marketplace search for the member so they see new matching ads (private to them). kind is one of: ${AD_KINDS.join(", ")}. Fill only what they said.`,
  input: z.object({
    kind: z.enum(AD_KINDS).optional(), words: opt(BARE_80).describe("Search words, e.g. 'barrel horse'"), breed: opt(BARE_40), discipline: opt(BARE_40),
    state: z.string().length(2).optional().describe("Two-letter US state"), min_price: z.number().min(0).max(BARE_10_000_000).optional(), max_price: z.number().min(0).max(BARE_10_000_000).optional(),
    max_age: z.number().int().min(0).max(BARE_40).optional(),
  }),
  preview: async (a) => `Save the search "${describeFilters(parseFilters({ kind: a.kind, q: a.words, breed: a.breed, discipline: a.discipline, state: a.state, min: a.min_price?.toString(), max: a.max_price?.toString(), max_age: a.max_age?.toString() }))}"`,
  run: async (a) => {
    const f = parseFilters({ kind: a.kind, q: a.words, breed: a.breed, discipline: a.discipline, state: a.state,
      min: a.min_price != null ? String(Math.round(a.min_price)) : undefined, max: a.max_price != null ? String(Math.round(a.max_price)) : undefined,
      max_age: a.max_age != null ? String(a.max_age) : undefined });
    const label = describeFilters(f);
    const r = await addAlert(label, alertFilters(f));
    if (!r.ok) return { ok: false, error: r.error };
    return { ok: true, summary: `Saved the search "${label}". New matching ads show under Saved searches`, result: { table: "listing_alerts", id: r.data }, link: "/market/saved" };
  },
  undo: async (r) => {
    if (typeof r.id !== "string") return { ok: false, error: "Nothing to undo." };
    const x = await removeAlert(r.id);
    return x.ok ? { ok: true } : { ok: false, error: "Undo didn't go through. Remove it under Saved searches." };
  },
});
