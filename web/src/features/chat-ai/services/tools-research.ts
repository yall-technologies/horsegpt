import "server-only";
import { searchWords, webSearch } from "@core/ai";
import { saveSearch } from "./save-search";
import { savedSearch } from "./saved-search";
import { findFacts } from "./find-facts";
import { learnFacts } from "./learn-facts";
import { z } from "zod";
import { money } from "../domain/chat-tools-shared";
import { tool, type ToolSet } from "@core/ai/sdk-types";
import { factSource } from "../domain/fact-source";
import type { ToolCtx } from "../domain/tool-ctx";

const BARE_4 = 4;
const BARE_40 = 40;
const BARE_300 = 300;
export function toolsResearch({ cite, wiki }: ToolCtx): ToolSet {
  return {
  saved_facts: tool({
    description: "HorseGPT's own horse wiki: facts we already found and saved from earlier research (winners, champions, times, money, sires, dates, rules), each with its source page and the date it was true. Call this FIRST for any factual question, with the names of the horses, people and events (and the year). Use fresh facts directly. Only call web_search when a fact is missing, marked stale, or the question needs more.",
    inputSchema: z.object({ about: z.string().min(2).max(BARE_300).describe("Names and year, e.g. '2026 Kentucky Derby winner' or 'Kassie Mowry 2026 NFR'") }),
    execute: async ({ about }) => {
      const facts = await findFacts(about);
      if (facts === null) return { error: "Saved facts could not be read right now. Use web_search." };
      if (facts.length === 0) return { found: 0, note: "Nothing saved yet. Use web_search; what it finds is saved for next time." };
      return {
        found: facts.length,
        note: "From HorseGPT's saved research. fresh=false means it may be out of date: check with web_search. other_values = a source said something different; mention it.",
        facts: facts.map((f) => { const from = factSource(f); return {
          about: f.subject, field: f.field, value: f.value, unit: f.unit ?? undefined, as_of: f.as_of ?? undefined, fresh: f.fresh,
          pages_agreeing: f.sources_count, checked: f.checked, other_values: f.other_values.length ? f.other_values : undefined,
          source: from ? cite(from.label, from.href) : undefined,
        }; }),
      };
    },
  }),
  web_search: tool({
    description: "Search the live web like Perplexity: many sites, fresh results. Give 2 to 4 different phrasings in queries, always with the year for anything seasonal (for example ['2026 NFR world champions', 'Wrangler NFR 2026 results every event', 'PRCA 2026 world champion barrel racing']). Use for champions and winners, current events, news, dates, prices, care and health, breeds, history, people and places, and whenever our own data or saved facts are missing or out of date. Every page found is saved to HorseGPT's horse wiki.",
    inputSchema: z.object({
      queries: z.array(z.string().min(2).max(200)).min(1).max(BARE_4),
      recency: z.enum(["day", "week", "month", "year"]).optional().describe("Only for news or 'latest' questions."),
    }),
    execute: async ({ queries: asked, recency }) => {
      const queries = searchWords(asked);
      if (queries.length === 0) return { found: 0, note: "Private numbers and emails can't be searched on the web. Search for the horse, event or topic instead." };
      try {
        // The same searches inside their reuse window come back from what we saved: no new web search.
        if (wiki?.savedFirst) {
          // Saved facts already answer this question: the first web search is skipped, not wasted.
          wiki.savedFirst = false;
          return { note: "HorseGPT's saved research (in your instructions) already answers this. Answer from it. Search again only for something it does not cover." };
        }
        const saved = await savedSearch(queries);
        if (saved) {
          return { from: `HorseGPT saved research, checked ${saved.checked}`, results: saved.hits.map((h) => ({ title: h.title, checked: h.date, text: h.text, source: cite(h.title, h.url) })) };
        }
        const { hits, failed, providers } = await webSearch(queries, { recency, usage: { userId: wiki?.userId, conversationId: wiki?.conversationId } });
        if (hits.length === 0) return { found: 0, note: failed.length ? "Web search did not answer. Try once more with other words." : "No web results. Try different words." };
        if (wiki) {
          // Save the pages, then pull facts out of them, after the answer is on screen.
          const provider = (providers[0] ?? "web").toLowerCase().replace(/[^a-z0-9_.-]+/g, "_").slice(0, BARE_40) || "web";
          wiki.background.push(
            saveSearch(queries, hits, provider.length >= 2 ? provider : "web", wiki.conversationId)
              .then((ids) => learnFacts(wiki.question, hits, ids, { userId: wiki.userId, conversationId: wiki.conversationId }))
              .catch((e) => console.error("horse wiki", (e as Error).message)),
          );
        }
        return hits.map((h) => ({ title: h.title, date: h.date, text: h.text, source: cite(h.title, h.url) }));
      } catch {
        return { error: "Web search is not answering right now." };
      }
    },
  }),
  };
}
