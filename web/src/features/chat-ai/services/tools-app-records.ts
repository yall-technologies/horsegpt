import "server-only";
import { z } from "zod";
import { findAppHorses } from "@features/uploads-documents/server";
import { findPagesWhere } from "@features/uploads-documents/server";
import { horseFacts } from "@features/uploads-documents/server";
import { horsePath } from "@features/uploads-documents/server";
import { horsesOfPage } from "@features/uploads-documents/server";
import { tool, type ToolSet } from "@core/ai/sdk-types";
import type { ToolCtx } from "../domain/tool-ctx";

const BARE_3 = 3;
const BARE_10 = 10;
const BARE_80 = 80;
const BARE_600 = 600;
export function toolsAppRecords({ sb, cite }: ToolCtx): ToolSet {
  return {
  search_app_horses: tool({
    description: "Find horses in HorseGPT's own records (horses on member, farm and business pages), by registered name or barn name. Use FIRST for any question about a horse: breed, color, sex, foal year, sire, dam, which farm has it. These records are the source; cite them as the HorseGPT horse page.",
    inputSchema: z.object({ name: z.string().min(2).max(BARE_80) }),
    execute: async ({ name }) => {
      const rows = await findAppHorses(sb, name);
      if (!rows.length) return { found: 0, note: "No horse by that name in HorseGPT's records. Try search_horses (registry) next." };
      const farmIds = [...new Set(rows.map((r) => r.farm_id).filter((x): x is string => !!x))];
      const farms = new Map<string, { name: string; slug: string }>();
      if (farmIds.length) {
        const { data } = await sb.from("profiles").select("id,name,slug").in("id", farmIds);
        for (const f of (data ?? []) as { id: string; name: string; slug: string }[]) farms.set(f.id, f);
      }
      return rows.map((r) => {
        const farm = r.farm_id ? farms.get(r.farm_id) : undefined;
        return { ...horseFacts(r, farm?.name), source: cite(`${r.name}, HorseGPT horse page`, horsePath(r)), farm_source: farm ? cite(`${farm.name} (HorseGPT page)`, `/profiles/${farm.slug}`) : undefined };
      });
    },
  }),
  search_member_pages: tool({
    description: "Search HorseGPT pages (farms, businesses, riders, trainers, events, producers) by name, words, city, state, discipline or kind. For 'riders from Oklahoma' or 'trainers who do barrel racing' fill state or discipline instead of guessing names; with only a kind it lists those pages. An empty list means none was found with those words: say it that way, and don't say there are none at all. Each farm or business comes back WITH the horses listed on its page. Use for 'what horses does <farm> have'. These are HorseGPT's own records: cite them as the HorseGPT page.",
    inputSchema: z.object({
      query: z.string().min(2).max(BARE_80).optional(),
      kind: z.enum(["farm", "business", "rider", "trainer", "event", "producer"]).optional(),
      city: z.string().min(2).max(BARE_80).optional(),
      state: z.string().min(2).max(BARE_80).optional(),
      discipline: z.string().min(2).max(BARE_80).optional(),
    }),
    execute: async ({ query, kind, city, state, discipline }) => {
      const pages = await findPagesWhere(sb, { words: query, city, state, discipline }, kind, BARE_10);
      if (!pages) return { error: "The page search did not answer. Say so, and do not say there are no pages." };
      return Promise.all(pages.map(async (p, i) => {
        const horses = i < BARE_3 ? await horsesOfPage(sb, p.id) : null;
        return {
          slug: p.slug, kind: p.kind, name: p.name, city: p.city, state: p.state, disciplines: p.disciplines ?? [], about: p.about?.slice(0, BARE_600),
          source: cite(`${p.name} (HorseGPT page)`, `/profiles/${p.slug}`),
          horses: horses ? horses.map((h) => ({ ...horseFacts(h), source: cite(`${h.name}, HorseGPT horse page`, horsePath(h)) })) : "not loaded: search this page by its exact name to list its horses",
        };
      }));
    },
  }),
  };
}
