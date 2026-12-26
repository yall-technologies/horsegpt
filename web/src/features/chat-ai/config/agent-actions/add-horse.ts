import "server-only";
import { findDuplicate, normalizeBreed, splitBarnName } from "@/lib/horse-names";
import { z } from "zod";
import { db } from "@core/data/db";
import { listHorses } from "@/lib/data/care";
import { str, opt, deleteRow } from "./kit";
import { define } from "./types";

const BARE_40 = 40;
const BARE_60 = 60;
const BARE_120 = 120;
const BARE_1950 = 1950;
const BARE_2100 = 2100;
export const addHorseAction = define({
  key: "add_horse", label: "Add a horse", area: "horses", risk: "auto", reach: "private",
  describe: "Add a horse to the member's own horse list (private to them until they share it). Only for a horse they own or care for.",
  input: z.object({
    name: str(BARE_120).describe("Registered or show name"), barn_name: opt(BARE_60).describe("Nickname around the barn"),
    breed: opt(BARE_60), sex: z.enum(["mare", "gelding", "stallion", "filly", "colt"]).optional(), color: opt(BARE_40),
    foal_year: z.number().int().min(BARE_1950).max(BARE_2100).optional(), sire: opt(BARE_120), dam: opt(BARE_120),
  }),
  preview: async (a) => `Add ${a.name}${a.barn_name ? ` ("${a.barn_name}")` : ""} to your horses`,
  run: async (a) => {
    const { sb, userId } = await db();
    if (!userId) return { ok: false, error: "Sign in again." };
    const { rows } = await listHorses();
    // 2.98 / 2.99: a second copy of a horse (case, spaces, barn name) is caught; "X or Y" barn names split.
    const barn = splitBarnName(a.barn_name).barn;
    const dup = findDuplicate(rows.map((h) => ({ id: String(h.id), name: h.name ?? null, barn_name: (h as { barn_name?: string | null }).barn_name ?? null })), a.name, barn);
    if (dup) return { ok: false, error: `We already have ${dup.barn_name || dup.name} on your horse list. Open that horse instead of adding a second one.` };
    const year = a.foal_year && a.foal_year <= new Date().getUTCFullYear() ? a.foal_year : null;
    const { data, error } = await sb.from("animals").insert({
      name: a.name, barn_name: barn, breed: normalizeBreed(a.breed), sex: a.sex ?? null, color: a.color || null,
      foal_year: year, sire: a.sire || null, dam: a.dam || null,
    }).select("id").single();
    if (error?.message?.includes("HG_RATE_LIMIT")) return { ok: false, error: "You've reached today's limit for new horses. You can add more tomorrow." };
    if (error || !data) return { ok: false, error: "The horse didn't save. Try again." };
    const id = (data as { id: string }).id;
    return { ok: true, summary: `Added ${a.name} to your horses`, result: { table: "animals", id }, link: `/care/${id}` };
  },
  undo: (r) => deleteRow("animals", r.id),
});
