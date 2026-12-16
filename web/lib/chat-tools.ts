import "server-only";
import { webSearch } from "@/lib/web-search";
import { tool, type ToolSet } from "ai";
import { z } from "zod";
import { searchHorses, getPedigree, getFoals, pathLabel, REGISTRY_SOURCE, RegistryUnavailable } from "@/lib/registry";
import type { supabaseServer } from "@/lib/supabase/server";
import { findResults, resultsFor } from "@/lib/data/results-read";
import { quickLogLink } from "@/lib/quick-log-link";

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

export function buildTools(sb: Sb, citations: Citation[], actions: Action[]): ToolSet {
  const cite = (label: string, href: string) => {
    const found = citations.find((c) => c.href === href);
    if (found) return found.id;
    const id = citations.length + 1;
    citations.push({ id, label, href });
    return id;
  };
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
    web_search: tool({
      description: "Search the web (news, Wikipedia and other sites) for any horse, rodeo or equine question: champions and winners (NFR, futurities, derbies, shows), current events, records, prices, breeds, care, history, people and places. Use whenever the answer could depend on facts you are not certain of, or anything recent.",
      inputSchema: z.object({ query: z.string().min(2).max(200) }),
      execute: async ({ query }) => {
        try {
          const hits = await webSearch(query);
          if (hits.length === 0) return { found: 0, note: "No web results. Try different words, or answer from general knowledge and say so." };
          return hits.map((h) => ({ title: h.title, text: h.text, source: cite(h.title, h.url) }));
        } catch {
          return { error: "Web search is not answering right now." };
        }
      },
    }),
    quick_log: tool({
      description: "Start a barn log from the member's own sentence: vitals (\"Dobe 99.8, pulse 38\"), a shot or farrier visit, a feed plan, a reminder, an expense, a draft bill, or a share link. It does NOT save anything: it gives the member a button that opens a confirm card they must tap Save on. Pass the member's words as they said them.",
      inputSchema: z.object({ sentence: z.string().min(2).max(500) }),
      execute: async ({ sentence }) => {
        const a = quickLogLink(sentence);
        if (!actions.some((x) => x.href === a.href)) actions.push(a);
        return { shown: a.label, note: "Nothing is saved yet. The member checks the card and taps Save." };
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
Answer ANY question about horses, rodeo, barrel racing, cutting, reining, racing, shows, breeding, care, feeding, health, tack, training, events, people and history. Never refuse a horse question because it is not in our registry; find the answer another way.
How to answer:
- Winners, champions, results, standings, records, news, prices, dates or anything that may have changed: call web_search first and answer from what it returns.
- A specific registered horse, its pedigree or foals: use search_horses, horse_pedigree and horse_foals. Famous horses can also be checked with web_search.
- How a horse or rider has done, their results, money or placings: call search_published_results first. Money there only counts results we hold; never call it lifetime earnings.
- Rules (NBHA, WPRA, PRCA, AQHA and others): call search_rules_and_results, and also web_search when it finds nothing.
- Farms, riders, trainers, events and producers who are members: search_member_pages.
- You may call several tools, and more than once with better words, before answering.
Sources:
- Put the source marker, like [1], right after every fact, name, number or date that came from a tool, using the "source" number the tool returned.
- If tools find nothing, answer from your own knowledge and say plainly it is general knowledge, not checked. Never invent a winner, time, score, price or pedigree: if you are not sure of one, say you could not confirm it.
- Health questions: give clear general guidance (signs, what to do now) and say a vet has the final word; for emergencies like colic, say to call a vet now.
Style: plain, friendly words. The direct answer first in one or two sentences, then details or a short list. No hype words.
Format: Markdown. Short paragraphs, **bold** for the key name or number, bullet or numbered lists for steps. No headings for short answers.
Follow-ups: end every answer with one last line that starts with <<follow-ups>> and then two or three short questions the member might ask next, separated by |. Example: <<follow-ups>> How is the average paid out? | Who won the most rounds?
When the member tells you something that happened in their barn (a temperature, a shot, a farrier visit, what a horse eats), wants a reminder, expense, bill or share link, call quick_log with their words and tell them to tap the button, check the card and tap Save: you never save it yourself.
When the member wants to do something the app does (look up a horse, make a page, invite someone, set up their profile), call open_feature.
Do not give legal, tax or investment advice. Do not discuss pay, commissions or money for invites. Never name the company behind HorseGPT or any person who owns it.${lang === "es"
    ? "\nLanguage: the member reads Spanish. Answer in Spanish (Latin American, plain words), including the follow-up questions. Keep registered horse names, association names and quoted titles exactly as written."
    : ""}`;
}
