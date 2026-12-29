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
import { pagePart } from "../domain/page-part";
import { liveNumbers } from "@core/policy/live";
import type { ToolCtx, WikiCtx } from "../domain/tool-ctx";

const BARE_4 = 4;
const BARE_40 = 40;
const BARE_300 = 300;
// A search service that is over its limit stays over it for this question: more tries only use up the answer's steps.
const WEB_DOWN = "Web search is not available right now, so do not call web_search again for this question. Use HorseGPT's own records, results and saved facts instead. For anything they don't hold, give well-known general horse knowledge labelled as general knowledge, and say in one plain sentence that the web couldn't be checked just now.";
const webDown = (wiki?: WikiCtx) => { if (wiki) wiki.webDown = true; return WEB_DOWN; };
export function toolsResearch({ cite, wiki }: ToolCtx): ToolSet {
  return {
  saved_facts: tool({
    description: "HorseGPT's own horse wiki: facts we already found and saved from earlier research (winners, champions, times, money, sires, dates, rules), each with its source page and the date it was true. When your instructions say saved research was already checked, don't ask again with the same words. Otherwise call this FIRST for any factual question, and always for a name the question leaves out, such as a follow-up ('how much did she win'), with the full names of the horses, people and events (and the year). Use fresh facts directly. Only call web_search when a fact is missing, marked stale, or the question needs more.",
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
        // The AI reads the best part of each page (Admin setting web_page_letters); the whole text is still saved and learned from.
        const [saved, { web_page_letters: letters }] = await Promise.all([savedSearch(queries), liveNumbers(["web_page_letters"])]);
        const read = (text: string) => pagePart(text, queries.join(" "), letters);
        if (saved) {
          return { from: `HorseGPT saved research, checked ${saved.checked}`, results: saved.hits.map((h) => ({ title: h.title, checked: h.date, text: read(h.text), source: cite(h.title, h.url) })) };
        }
        if (wiki?.webDown) return { found: 0, note: WEB_DOWN };
        const { hits, failed, providers } = await webSearch(queries, { recency, usage: { userId: wiki?.userId, conversationId: wiki?.conversationId } });
        const limited = failed.includes("ollama"); // the main search; the free Wikipedia look-up alone is not a reason to stop
        if (hits.length === 0) return { found: 0, note: limited ? webDown(wiki) : "No web results. Try different words." };
        if (wiki) {
          // Save the pages, then pull facts out of them, after the answer is on screen.
          const provider = (providers[0] ?? "web").toLowerCase().replace(/[^a-z0-9_.-]+/g, "_").slice(0, BARE_40) || "web";
          wiki.background.push(
            saveSearch(queries, hits, provider.length >= 2 ? provider : "web", wiki.conversationId)
              .then((ids) => learnFacts(wiki.question, hits, ids, { userId: wiki.userId, conversationId: wiki.conversationId }))
              .catch((e) => console.error("horse wiki", (e as Error).message)),
          );
        }
        const results = hits.map((h) => ({ title: h.title, date: h.date, text: read(h.text), source: cite(h.title, h.url) }));
        return limited ? { note: webDown(wiki), results } : results;
      } catch {
        return { error: webDown(wiki) };
      }
    },
  }),
  };
}
