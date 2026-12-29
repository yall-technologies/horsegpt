import "server-only";
import { z } from "zod";
import { searchHorses, getPedigree, getFoals, pathLabel, REGISTRY_SOURCE } from "@/lib/registry";
import { tool, type ToolSet } from "@core/ai/sdk-types";
import type { ToolCtx } from "../domain/tool-ctx";
import { plainWords } from "@core/ai/plain-words";

const BARE_40 = 40;
const BARE_80 = 80;
const BARE_120 = 120;
export function toolsRegistry({ cite, registryError }: ToolCtx): ToolSet {
  return {
  search_horses: tool({
    description: "Find horses in the HorseGPT registry by registered name. Use before answering about a specific horse.",
    inputSchema: z.object({ name: z.string().min(2).max(BARE_80) }),
    execute: async ({ name }) => {
      try {
        const hits = await searchHorses(name);
        return hits.map((h) => ({
          ...h,
          source: cite(`${h.name}, registry record`, `/horses/${encodeURIComponent(h.horse_id)}?name=${encodeURIComponent(h.name)}`),
        }));
      } catch (e) { return registryError(e); }
    },
  }),
  horse_pedigree: tool({
    description: "Get a horse's pedigree (ancestors up to 6 generations) by its exact registered name, or by horse_id from search_horses. When several horses share the name they are listed to pick from.",
    inputSchema: z.object({ horse_id: z.string().min(1).max(BARE_40).optional(), name: z.string().min(2).max(BARE_120).optional() }),
    execute: async ({ horse_id: given, name: asked }) => {
      try {
        let horse_id = given, name = asked;
        if (!horse_id) {
          if (!asked) return { error: "Give the horse's registered name." };
          const hits = await searchHorses(asked), same = hits.filter((h) => plainWords(h.name) === plainWords(asked));
          const [only] = same;
          if (!only || same.length > 1) return hits.length ? { pick_one: hits, note: "Call again with the horse_id of the right one. Ask the member if you can't tell." } : { found: 0, note: "No horse by that registered name in the registry." };
          horse_id = only.horse_id; name = only.name;
        }
        const rows = await getPedigree(horse_id);
        const id = cite(`${name ?? "Horse"} pedigree`, `/horses/${encodeURIComponent(horse_id)}?name=${encodeURIComponent(name ?? "")}`);
        return { source: id, from: REGISTRY_SOURCE, ancestors: rows.map((r) => ({ relation: pathLabel(r.path), ...r })) };
      } catch (e) { return registryError(e); }
    },
  }),
  horse_foals: tool({
    description: "List foals in the registry whose sire or dam has this exact registered name (max 50).",
    inputSchema: z.object({ parent_name: z.string().min(2).max(BARE_120) }),
    execute: async ({ parent_name }) => {
      try {
        const rows = await getFoals(parent_name);
        const id = cite(`Foals of ${parent_name}`, `/horses?foals=${encodeURIComponent(parent_name)}`);
        return { source: id, count: rows.length, foals: rows };
      } catch (e) { return registryError(e); }
    },
  }),
  };
}
