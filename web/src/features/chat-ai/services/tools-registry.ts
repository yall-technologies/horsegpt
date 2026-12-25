import "server-only";
import { z } from "zod";
import { searchHorses, getPedigree, getFoals, pathLabel, REGISTRY_SOURCE } from "@/lib/registry";
import { tool, type ToolSet } from "@core/ai/sdk-types";
import { parentLines } from "../domain/parents";
import type { ToolCtx } from "../domain/tool-ctx";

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
    description: "Get a horse's pedigree (ancestors up to 6 generations) by horse_id from search_horses.",
    inputSchema: z.object({ horse_id: z.string().min(1).max(BARE_40), name: z.string().max(BARE_120).optional() }),
    execute: async ({ horse_id, name }) => {
      try {
        const rows = await getPedigree(horse_id);
        const id = cite(`${name ?? "Horse"} pedigree`, `/horses/${encodeURIComponent(horse_id)}?name=${encodeURIComponent(name ?? "")}`);
        return { source: id, from: REGISTRY_SOURCE, parents: parentLines(name ?? "This horse", rows), ancestors: rows.map((r) => ({ relation: pathLabel(r.path), ...r })) };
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
