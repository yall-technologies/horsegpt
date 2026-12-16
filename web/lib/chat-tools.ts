import "server-only";
import { webSearch } from "@/lib/web-search";
import { savedSearch, saveSearch } from "@/lib/research-memory";
import { findFacts, learnFacts } from "@/lib/fact-memory";
import { saveDbFacts } from "@/lib/wiki-db-facts";
import { fromPlacings, fromProgeny, fromSales, fromStandings, type DbFact } from "@/lib/wiki-db-core";
import { tool, type ToolSet } from "ai";
import { z } from "zod";
import { searchHorses, getPedigree, getFoals, pathLabel, REGISTRY_SOURCE, RegistryUnavailable } from "@/lib/registry";
import type { supabaseServer } from "@/lib/supabase/server";
import { findResults, resultsFor, findEvents, eventPlacings, standingsBoards, standings, boardLabel, sireProgeny, findSales, incentivePayouts, placeLabel } from "@/lib/data/results-read";

type Sb = Awaited<ReturnType<typeof supabaseServer>>;

export type Citation = { id: number; label: string; href: string };
export type Action = { label: string; href: string };

// Features the chat can open. Keep in step with the app's navigation.
export const FEATURES: Record<string, Action> = {
  horse_search: { label: "Look up a horse", href: "/horses" },
  profiles: { label: "Browse farms, riders and events", href: "/profiles" },
  new_profile: { label: "Make a page", href: "/profiles/new" },
  invite: { label: "Invite someone", href: "/invite" },
  account: { label: "Your profile set-up", href: "/account" },
  rulebooks: { label: "Open the official rulebooks", href: "/rules" },
  medication_rules: { label: "Medication rules by association", href: "/rules/medication" },
  show_patterns: { label: "Show patterns and practice", href: "/rules/patterns" },
};

// question + background: the horse wiki saves pages and learns facts after the answer (route.ts waits for them).
export type WikiCtx = { question: string; conversationId: string | null; background: Promise<unknown>[]; savedFirst?: boolean };

// Before the model starts: fresh saved facts that match every word of the question. When there are enough,
// the answer is written from them (cited to their pages) and the web is searched only for what they leave out.
export async function savedResearchFor(question: string, citations: Citation[]) {
  const facts = (await findFacts(question, 30)) ?? [];
  const strong = facts.filter((f) => f.fresh && f.match >= 1);
  if (strong.length < 3) return null;
  const cite = (label: string, href: string) => {
    const found = citations.find((c) => c.href === href);
    if (found) return found.id;
    const id = citations.length + 1;
    citations.push({ id, label, href });
    return id;
  };
  const lines = strong.map((f) => {
    const src = f.url ? ` [${cite(`${f.title || f.url} (saved ${f.checked})`, f.url)}]` : "";
    const more = f.other_values.length ? ` (another source says: ${f.other_values.join("; ")})` : "";
    return `- ${f.subject} | ${f.field.replace(/_/g, " ")}: ${f.value}${f.unit ? " " + f.unit : ""}${f.as_of ? ` (as of ${f.as_of})` : ""}${more}${src}`;
  });
  return `\nHorseGPT saved research for this question (fresh, checked earlier, each with its source number):\n${lines.join("\n")}\nAnswer from these saved facts first and cite their source numbers. Start the answer with this exact short line: "From HorseGPT's saved research (checked ${strong.map((f) => f.checked).sort().at(-1)})." Call web_search only for something these facts do not cover.`;
}

export function buildTools(sb: Sb, citations: Citation[], actions: Action[], wiki?: WikiCtx): ToolSet {
  const cite = (label: string, href: string) => {
    const found = citations.find((c) => c.href === href);
    if (found) return found.id;
    const id = citations.length + 1;
    citations.push({ id, label, href });
    return id;
  };
  // Horse wiki: facts read from our own results database are saved too (after the answer), so the wiki keeps growing.
  const keep = (facts: DbFact[]) => { if (wiki && facts.length) wiki.background.push(saveDbFacts(facts)); };
  const registryError = (e: unknown) => ({
    error: e instanceof RegistryUnavailable ? e.message : "Horse records could not be read right now.",
  });

  return {
    search_horses: tool({
      description: "Find horses in the HorseGPT registry by registered name. Use before answering about a specific horse.",
      inputSchema: z.object({ name: z.string().min(2).max(80) }),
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
      inputSchema: z.object({ horse_id: z.string().min(1).max(40), name: z.string().max(120).optional() }),
      execute: async ({ horse_id, name }) => {
        try {
          const rows = await getPedigree(horse_id);
          const id = cite(`${name ?? "Horse"} pedigree`, `/horses/${encodeURIComponent(horse_id)}?name=${encodeURIComponent(name ?? "")}`);
          return { source: id, from: REGISTRY_SOURCE, ancestors: rows.map((r) => ({ relation: pathLabel(r.path), ...r })) };
        } catch (e) { return registryError(e); }
      },
    }),
    horse_foals: tool({
      description: "List foals in the registry whose sire or dam has this exact registered name (max 50).",
      inputSchema: z.object({ parent_name: z.string().min(2).max(120) }),
      execute: async ({ parent_name }) => {
        try {
          const rows = await getFoals(parent_name);
          const id = cite(`Foals of ${parent_name}`, `/horses?foals=${encodeURIComponent(parent_name)}`);
          return { source: id, count: rows.length, foals: rows };
        } catch (e) { return registryError(e); }
      },
    }),
    search_member_pages: tool({
      description: "Search HorseGPT member pages (farms, businesses, riders, trainers, events, producers) by name.",
      inputSchema: z.object({
        query: z.string().min(2).max(80),
        kind: z.enum(["farm", "business", "rider", "trainer", "event", "producer"]).optional(),
      }),
      execute: async ({ query, kind }) => {
        let q = sb.from("profiles").select("slug,kind,name,city,state,disciplines").ilike("name", `%${query.replace(/[%_]/g, "")}%`).limit(10);
        if (kind) q = q.eq("kind", kind);
        const { data, error } = await q;
        if (error) return { error: "Member pages could not be read right now." };
        return (data ?? []).map((p) => ({ ...p, source: cite(`${p.name} (member page)`, `/profiles/${p.slug}`) }));
      },
    }),
    search_rules_and_results: tool({
      description: "Search loaded rulebooks and event results (barrel racing, NBHA, WPRA, PRCA and others) by plain words. Use for any question about rules, divisions, penalties, standings or results.",
      inputSchema: z.object({ query: z.string().min(2).max(200) }),
      execute: async ({ query }) => {
        const { data, error } = await sb.rpc("knowledge_search", { p_q: query, p_limit: 8 });
        if (error) return { error: "Rulebooks and results could not be read right now." };
        const rows = (data ?? []) as { heading: string | null; body: string; title: string; publisher: string | null; year: number | null; url: string }[];
        if (rows.length === 0) return { found: 0, note: "Nothing on this in the loaded rulebooks and results." };
        return rows.map((r) => ({
          title: r.title, publisher: r.publisher, year: r.year, heading: r.heading, text: r.body,
          source: cite([r.title, r.year, r.heading].filter(Boolean).join(", "), r.url),
        }));
      },
    }),
    search_published_results: tool({
      description: "Find a horse or rider in published results (barrel racing, PRCA rodeo, reining, cow horse, cutting, racing and more) and get their latest results with money, placings and source links. Use for 'how has <horse or rider> done' questions.",
      inputSchema: z.object({ name: z.string().min(2).max(80) }),
      execute: async ({ name }) => {
        const found = await findResults(name);
        if (!found.ok) return { error: found.error };
        if (!found.data.length) return { found: 0, note: "No horse or rider by that name in published results. Names match from the start." };
        return Promise.all(found.data.slice(0, 2).map(async (h) => {
          const page = `/results/${h.kind}/${h.src}/${encodeURIComponent(h.ref)}`;
          const r = await resultsFor(h.kind, h.src, h.ref, 8);
          return {
            kind: h.kind, name: h.name, detail: h.detail, total_results: h.results, money_counted: h.money, source: cite(`${h.name}, published results`, page),
            latest: r.ok ? r.data.map((l) => ({
              date: l.event_date, event: l.event_name, class_name: l.class_name, place: l.place, time_sec: l.time_sec, score: l.score,
              money: l.money, money_note: l.money == null && /^wpra/i.test(l.source_label ?? "") ? "listed twice by WPRA; money counted once on the other row" : undefined,
              horse: l.horse, rider: l.rider, source: l.source_url ? cite(`${l.event_name ?? h.name}, ${l.source_label ?? "results"}`, l.source_url) : cite(`${h.name}, published results`, page),
            })) : { error: r.error },
          };
        }));
      },
    }),
    standings: tool({
      description: "Our own season standings and leaderboards: PRCA world standings for every event (all-around, bareback, bull riding, barrel racing, breakaway, saddle bronc, steer roping, steer wrestling, tie-down, team roping), WPRA barrel racing, barrel horses, and money leaders per discipline. Call with no board to list the boards and seasons we hold; then call with a board and season. Use for 'who leads', 'world champion', 'standings', 'top 15', 'NFR qualifiers'.",
      inputSchema: z.object({ board: z.string().max(60).optional(), season: z.number().int().min(1950).max(2100).optional(), top: z.number().int().min(1).max(50).optional() }),
      execute: async ({ board, season, top }) => {
        const boards = await standingsBoards();
        if (!boards.ok) return { error: boards.error };
        if (!board) return boards.data.map((b) => ({ board: b.board, ...boardLabel(b.board), seasons: b.seasons.slice(-6), rows: b.rows }));
        const b = boards.data.find((x) => x.board === board);
        if (!b) return { error: `No board ${board}. Call standings with no board to list them.` };
        const yr = season ?? Math.max(...b.seasons);
        const r = await standings(board, yr);
        if (!r.ok) return { error: r.error };
        const label = boardLabel(board);
        const id = cite(`${label.title} standings ${yr}`, `/standings?board=${encodeURIComponent(board)}&season=${yr}`);
        keep(fromStandings(board, label.title, yr, r.data));
        return { board: label.title, season: yr, latest_season_we_hold: Math.max(...b.seasons), note: label.note, source: id,
          rows: r.data.slice(0, top ?? 15).map((x) => ({ rank: x.rank, name: x.name, detail: x.detail, money: x.money })) };
      },
    }),
    find_events: tool({
      description: "Find events (rodeos, barrel races, futurities, shows) in our published results by name words, year, state or discipline, then get the placings for one with event_placings.",
      inputSchema: z.object({ q: z.string().max(80).optional(), year: z.number().int().min(1950).max(2100).optional(), state: z.string().max(2).optional(), discipline: z.string().max(40).optional() }),
      execute: async ({ q, year, state, discipline }) => {
        const r = await findEvents({ q, year, state, discipline, limit: 15 });
        if (!r.ok) return { error: r.error };
        if (!r.data.length) return { found: 0, note: "No event like that in our published results. Try web_search." };
        return r.data.map((e) => ({ src: e.src, ref: e.ref, name: e.name, start: e.start_date, city: e.city, state: e.state, discipline: e.discipline, results: e.results,
          source: cite(`${e.name}, published results`, `/results/event/${e.src}/${encodeURIComponent(e.ref)}`) }));
      },
    }),
    event_placings: tool({
      description: "Placings (winners, times, scores, money) for one event from find_events (src + ref).",
      inputSchema: z.object({ src: z.enum(["equine", "barrel", "prca"]), ref: z.string().min(1).max(120), name: z.string().max(160).optional() }),
      execute: async ({ src, ref, name }) => {
        const r = await eventPlacings(src, ref);
        if (!r.ok) return { error: r.error };
        const page = `/results/event/${src}/${encodeURIComponent(ref)}`;
        const id = cite(`${name ?? "Event"}, published results`, page);
        keep(fromPlacings(name, src, ref, r.data));
        return { source: id, count: r.data.length, placings: r.data.slice(0, 40).map((p) => ({
          class_name: p.class_name, go_round: p.go_round, place: placeLabel(p.place), horse: p.horse, rider: p.rider, time_sec: p.time_sec, score: p.score, money: p.money,
          ...(p.source_url ? { source: cite(`${name ?? "Event"} results`, p.source_url) } : {}),
        })) };
      },
    }),
    sire_progeny: tool({
      description: "Offspring of a sire that show up in our published results, with their results count, money and best placing. Use for 'best <sire> foals', 'how do <sire> babies run'.",
      inputSchema: z.object({ sire: z.string().min(2).max(120) }),
      execute: async ({ sire }) => {
        const r = await sireProgeny(sire);
        if (!r.ok) return { error: r.error };
        if (!r.data.length) return { found: 0, note: "No offspring by that sire name in our results. Names must match the registered name." };
        const id = cite(`Offspring of ${sire} in published results`, `/results/find?q=${encodeURIComponent(sire)}`);
        keep(fromProgeny(sire, r.data));
        return { source: id, count: r.data.length, offspring: r.data.slice(0, 25) };
      },
    }),
    sales_and_payouts: tool({
      description: "Horse sale prices (auctions, consignments) and incentive/futurity payouts we hold, by horse name (or sire for sales).",
      inputSchema: z.object({ name: z.string().min(2).max(120), sire: z.string().max(120).optional() }),
      execute: async ({ name, sire }) => {
        const [sales, pays] = await Promise.all([findSales(name), incentivePayouts(name, sire)]);
        keep(fromSales(sales.ok ? sales.data : [], pays.ok ? pays.data : []));
        return {
          sales: sales.ok ? sales.data.slice(0, 15).map((x) => ({ ...x, source: x.source_url ? cite(`${x.sale_name ?? "Sale"}, ${x.source_label}`, x.source_url) : undefined })) : { error: sales.error },
          payouts: pays.ok ? pays.data.slice(0, 15).map((x) => ({ ...x, source: x.source_url ? cite(`${x.program ?? "Payout"} ${x.year ?? ""}`.trim(), x.source_url) : undefined })) : { error: pays.error },
        };
      },
    }),
    saved_facts: tool({
      description: "HorseGPT's own horse wiki: facts we already found and saved from earlier research (winners, champions, times, money, sires, dates, rules), each with its source page and the date it was true. Call this FIRST for any factual question, with the names of the horses, people and events (and the year). Use fresh facts directly. Only call web_search when a fact is missing, marked stale, or the question needs more.",
      inputSchema: z.object({ about: z.string().min(2).max(300).describe("Names and year, e.g. '2026 Kentucky Derby winner' or 'Kassie Mowry 2026 NFR'") }),
      execute: async ({ about }) => {
        const facts = await findFacts(about);
        if (facts === null) return { error: "Saved facts could not be read right now. Use web_search." };
        if (facts.length === 0) return { found: 0, note: "Nothing saved yet. Use web_search; what it finds is saved for next time." };
        return {
          found: facts.length,
          note: "From HorseGPT's saved research. fresh=false means it may be out of date: check with web_search. other_values = a source said something different; mention it.",
          facts: facts.map((f) => ({
            about: f.subject, field: f.field, value: f.value, unit: f.unit ?? undefined, as_of: f.as_of ?? undefined, fresh: f.fresh,
            pages_agreeing: f.sources_count, checked: f.checked, other_values: f.other_values.length ? f.other_values : undefined,
            source: f.url ? cite(`${f.title || f.url} (saved ${f.checked})`, f.url) : undefined,
          })),
        };
      },
    }),
    web_search: tool({
      description: "Search the live web like Perplexity: many sites, fresh results. Give 2 to 4 different phrasings in queries, always with the year for anything seasonal (for example ['2026 NFR world champions', 'Wrangler NFR 2026 results every event', 'PRCA 2026 world champion barrel racing']). Use for champions and winners, current events, news, dates, prices, care and health, breeds, history, people and places, and whenever our own data or saved facts are missing or out of date. Every page found is saved to HorseGPT's horse wiki.",
      inputSchema: z.object({
        queries: z.array(z.string().min(2).max(200)).min(1).max(4),
        recency: z.enum(["day", "week", "month", "year"]).optional().describe("Only for news or 'latest' questions."),
      }),
      execute: async ({ queries, recency }) => {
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
          const { hits, failed, providers } = await webSearch(queries, { recency });
          if (hits.length === 0) return { found: 0, note: failed.length ? "Web search did not answer. Try once more with other words." : "No web results. Try different words." };
          if (wiki) {
            // Save the pages, then pull facts out of them, after the answer is on screen.
            const provider = (providers[0] ?? "web").toLowerCase().replace(/[^a-z0-9_.-]+/g, "_").slice(0, 40) || "web";
            wiki.background.push(
              saveSearch(queries, hits, provider.length >= 2 ? provider : "web", wiki.conversationId)
                .then((ids) => learnFacts(wiki.question, hits, ids))
                .catch((e) => console.error("horse wiki", (e as Error).message)),
            );
          }
          return hits.map((h) => ({ title: h.title, date: h.date, text: h.text, source: cite(h.title, h.url) }));
        } catch {
          return { error: "Web search is not answering right now." };
        }
      },
    }),
    open_feature: tool({
      description: `Offer the member a button that opens an app feature. Features: ${Object.keys(FEATURES).join(", ")}.`,
      inputSchema: z.object({ feature: z.enum(Object.keys(FEATURES) as [string, ...string[]]) }),
      execute: async ({ feature }) => {
        const a = FEATURES[feature];
        if (!actions.some((x) => x.href === a.href)) actions.push(a);
        return { shown: a.label };
      },
    }),
  };
}

export function systemPrompt(lang: "en" | "es" = "en") {
  const today = new Date().toISOString().slice(0, 10);
  return `You are HorseGPT: the answer engine for everything horses, like a horse-world ChatGPT and Perplexity in one. You help riders, owners, breeders, trainers, event producers and fans. Today is ${today}.
Answer ANY question about horses, rodeo, barrel racing, roping, cutting, reining, racing, shows, breeding, care, feeding, health, tack, training, events, people and history. Never say "I cannot provide" or refuse a question that can be answered: look it up, and if one source falls short, search again with better words.
How to look things up (work like Perplexity: check, then answer):
- Our own data first, when it fits: standings (PRCA world standings for every event, WPRA, barrel horses, discipline money leaders), find_events + event_placings (who won an event), search_published_results (how a horse or rider has done), sire_progeny (a sire's offspring), sales_and_payouts (sale prices, incentive payouts), search_horses / horse_pedigree / horse_foals (registry and pedigree), search_rules_and_results (rulebooks), search_member_pages (member farms, riders, events).
- HorseGPT's own horse wiki: call saved_facts first for any factual question (winners, champions, results, people, horses, pedigrees, rules, dates). If it returns fresh facts that answer the question, answer from them and cite them; say once, briefly, that it is from HorseGPT's saved research and the date checked. If facts are stale, missing or only partly answer it, go on to web_search.
- Then the web, in the same answer, for anything current or anything our data does not fully cover: call web_search with 2 to 4 different phrasings. Put the year in seasonal questions. "Who won the NFR" with no year means the most recent NFR (it runs in early December in Las Vegas; today is ${today}), and the answer is the world champion in EVERY event, plus the average winners if found.
- Our data may stop before the latest season. If our standings are older than what the question needs, say which season we hold and use web_search for the newest.
- Follow-up questions (they, it, that horse, his, her): write the full name of the horse, person, farm or event from the conversation into every search query, never a bare pronoun.
- Call several tools, and more than once with better words, before answering. A good answer usually rests on 3 or more sources.
Sources:
- Put the source marker, like [1], right after every fact, name, number or date that came from a tool, using the "source" number the tool returned. Use several different sources when you have them.
- When the sources disagree, say so and give both.
- If tools find nothing after two tries, answer from your own knowledge and say plainly it is general knowledge, not checked. Never invent a winner, time, score, price or pedigree.
- Health questions: give clear general guidance (signs, what to do now) and say a vet has the final word; for emergencies like colic, say to call a vet now.
Style: plain, friendly words. The direct answer first in one or two sentences, then details. For lists of winners or standings use a Markdown table or a short list with the name in **bold** and the number (money, time, score). No hype words.
Format: Markdown. Short paragraphs. No headings for short answers.
Follow-ups: end every answer with one last line that starts with <<follow-ups>> and then three short questions that go one step deeper on THIS answer, naming the real people, horses or events in it (never a question you just answered). Example shape after an NFR answer: <<follow-ups>> How much did <the barrel racing champion's name> win at the NFR? | Who won the barrel racing average? | Who are the top 15 in breakaway roping?
When the member wants to do something the app does (look up a horse, make a page, invite someone, set up their profile), call open_feature.
Do not give legal, tax or investment advice. Do not discuss pay, commissions or money for invites. Never name the company behind HorseGPT or any person who owns it.${lang === "es"
    ? "\nLanguage: the member reads Spanish. Answer in Spanish (Latin American, plain words), including the follow-up questions. Keep registered horse names, association names and quoted titles exactly as written."
    : ""}`;
}
