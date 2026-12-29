import "server-only";
import { normalizeBreed, splitBarnName } from "@/lib/horse-names";
import { z } from "zod";
import { db, SAVE_FAILED } from "@core/data/db";
import { callName } from "@/lib/data/care";
import { str, opt, horseFor, isErr } from "./kit";
import { define } from "./types";

const BARE_40 = 40;
const BARE_60 = 60;
const BARE_120 = 120;
const BARE_1950 = 1950;
const BARE_2100 = 2100;
export const updateHorseAction = define({
  key: "update_horse", label: "Fix a horse's details", area: "horses", risk: "auto", reach: "private",
  describe: "Change details on one of the member's own horses: barn name, breed, sex, color, foal year, sire, dam. Only fields they said.",
  input: z.object({
    horse: str(BARE_120), barn_name: opt(BARE_60), breed: opt(BARE_60), sex: z.enum(["mare", "gelding", "stallion", "filly", "colt"]).optional(), color: opt(BARE_40),
    foal_year: z.number().int().min(BARE_1950).max(BARE_2100).optional(), sire: opt(BARE_120), dam: opt(BARE_120),
  }),
  preview: async (a) => `Update ${a.horse}'s details`,
  run: async (a) => {
    const h = await horseFor(a.horse);
    if (isErr(h)) return { ok: false, error: h.error };
    if (!h) return { ok: false, error: "Say which horse." };
    const keys = ["barn_name", "breed", "sex", "color", "foal_year", "sire", "dam"] as const;
    const patch: Record<string, unknown> = {};
    for (const k of keys) if (a[k] !== undefined && a[k] !== "") patch[k] = a[k];
    if (typeof patch.breed === "string") patch.breed = normalizeBreed(patch.breed);
    if (typeof patch.barn_name === "string") patch.barn_name = splitBarnName(patch.barn_name).barn;
    if (!Object.keys(patch).length) return { ok: false, error: "Say what to change (breed, color, foal year, sire, dam...)." };
    const { sb, userId } = await db();
    const { data: before } = await sb.from("animals").select(Object.keys(patch).join(",")).eq("id", h.id).maybeSingle();
    const { data, error } = await sb.from("animals").update(patch).eq("id", h.id).eq("owner_id", userId).select("id");
    if (error?.message.includes("HG_LOCKED")) return { ok: false, error: "That fact is locked because the horse is tied to its registry record. Ask for a fix on the horse's Edit page, with proof." };
    if (error) return { ok: false, error: SAVE_FAILED };
    if (!data?.length) return { ok: false, error: "Only the horse's owner can change its details." };
    const said = Object.entries(patch).map(([k, v]) => `${k.replace("_", " ")} ${v}`).join(", ");
    return { ok: true, summary: `Updated ${callName(h)}: ${said}`, result: { id: h.id, before: before ?? {} }, link: `/horses/a-${h.id}` };
  },
  undo: async (r) => {
    if (typeof r.id !== "string" || !r.before || typeof r.before !== "object") return { ok: false, error: "Nothing to undo." };
    const { sb } = await db();
    const { error } = await sb.from("animals").update(r.before as Record<string, unknown>).eq("id", r.id);
    return error ? { ok: false, error: "Undo didn't go through. Change it back on the horse's page." } : { ok: true };
  },
});
