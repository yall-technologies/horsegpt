import "server-only";
import { z } from "zod";
import { searchHorses, getPedigree, getFoals, pathLabel, REGISTRY_SOURCE } from "@/lib/registry";
import { tool, type ToolSet } from "@core/ai/sdk-types";
import { parentLines } from "../domain/parents";
import { registryWords } from "../domain/registry-words";
import type { ToolCtx } from "../domain/tool-ctx";

const BARE_40 = 40;
const BARE_80 = 80;
const BARE_120 = 120;
const MOST_FOALS = 50; // what the registry's own lookup stops at
export function toolsRegistry({ cite, registryError }: ToolCtx): ToolSet {
  return {
  search_horses: tool({
    description: "Find horses in the HorseGPT registry by registered name. Use before answering about a specific horse. It gives at most 25, so a longer list may be cut short: never call the number a total.",
    inputSchema: z.object({ name: z.string().min(2).max(BARE_80) }),
    execute: async ({ name }) => {
      try {
        const hits = await searchHorses(name);
        // The horse asked for comes with its parents, so nobody has to remember a second lookup for them.
        const asked = hits.find((h) => h.name.toUpperCase() === name.trim().toUpperCase());
        const parents = asked ? parentLines(asked.name, (await getPedigree(asked.horse_id).catch(() => [])).filter((a) => a.path.length === 1)) : [];
        const alike = asked ? hits.filter((h) => h.name.toUpperCase() === asked.name.toUpperCase()).length : 0;
        if (!hits.length) return { found: 0, note: `No horse in the registry has a name like ${name}. Call web_search before you say it can't be found.` };
        const horses = hits.map((h) => ({
          ...h, ...registryWords(h), ...(h === asked ? { horses_listed_with_this_name: alike, ...(parents.length ? { parents } : { parents_note: "The registry doesn't give its parents. Call web_search for them." }) } : {}),
          source: cite(`${h.name}, registry record`, `/horses/${encodeURIComponent(h.horse_id)}?name=${encodeURIComponent(h.name)}`),
        }));
        // Names that only sound alike are no answer about the horse that was asked for.
        return asked ? horses : { partly: true, note: `No horse is registered as exactly ${name}. These only have names like it. Call web_search before you say it can't be found.`, horses };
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
        return { source: id, from: REGISTRY_SOURCE, generations_shown: Math.max(0, ...rows.map((r) => r.path.length)), parents: parentLines(name ?? "This horse", rows), ancestors: rows.map((r) => ({ relation: pathLabel(r.path), ...r })) };
      } catch (e) { return registryError(e); }
    },
  }),
  horse_foals: tool({
    description: "List foals in the registry whose sire or dam has this exact registered name (max 50).",
    inputSchema: z.object({ parent_name: z.string().min(2).max(BARE_120) }),
    execute: async ({ parent_name }) => {
      try {
        const rows = await getFoals(parent_name);
        if (!rows.length) return { found: 0, note: `The registry lists no foals under the name ${parent_name}. That does not mean it had none: call web_search.` };
        const id = cite(`Foals of ${parent_name}`, `/horses?foals=${encodeURIComponent(parent_name)}`);
        return { source: id, count: rows.length, note: `The registry gives at most ${MOST_FOALS} foals, newest first, so there may be more. The same name with another horse_id may be the same horse listed twice: UNKNOWN.`, foals: rows.map((f) => ({ ...f, says: `${f.name} is ${f.parent === "S" ? "by" : "out of"} ${parent_name}` })) };
      } catch (e) { return registryError(e); }
    },
  }),
  };
}
