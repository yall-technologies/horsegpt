import "server-only";
import { webSearch } from "@core/ai";
import { saveSearch } from "./save-search";
import { savedSearch } from "./saved-search";
import { findFacts } from "./find-facts";
import { learnFacts } from "./learn-facts";
import { saveDbFacts } from "./save-db-facts";
import { fromPlacings, fromProgeny, fromSales, fromStandings, type DbFact } from "../domain/wiki-db-core";
import { tool, type ToolSet } from "ai";
import { z } from "zod";
import { searchHorses, getPedigree, getFoals, pathLabel, REGISTRY_SOURCE, RegistryUnavailable } from "@/lib/registry";
import type { supabaseServer } from "@core/supabase/server";
import { findResults, resultsFor, findEvents, eventPlacings, standingsBoards, standings, boardLabel, sireProgeny, findSales, incentivePayouts, placeLabel } from "@/lib/data/results-read";
import { weightTapeLb, weightTapeFromCm, feedPerDay, waterGallons, dewormerDose, heightAll, foalingDates, footingUS, isYmdDate } from "@/lib/tools/calc";
import { strideCount, STRIDE_FT } from "@/lib/tools/strides";
import { barrelPayout, usd, ord } from "@/lib/tools/payout";
import { PRACTICE_TESTS, testBySlug } from "@/lib/tools/dressage";
import { EXERCISES, GROUP_LABEL } from "@/lib/ride-exercises";
import { shortcutTools } from "./shortcut-tools";
import { searchListings } from "@/lib/data/market";
import { factsLine, KINDS, parseFilters, placeLine, priceLabel } from "@/lib/market/core";
import { quickLogLink } from "@/lib/quick-log-link";
import { findAppHorses, findAppPages, horsesOfPage, horseFacts, horsePath } from "@/lib/app-records";
import { Citation, FEATURES, money } from "../domain/chat-tools-shared";

type Sb = Awaited<ReturnType<typeof supabaseServer>>;


export type Action = { label: string; href: string };


const calcLink = (slug: string) => ({ label: "Open this calculator", href: `/tools/calculators/${slug}` });

const num = z.number().finite();

const CALC_NOTE = "Estimates only; a vet or the product label has the final word.";


const calcSchema = z.object({
  calculator: z.enum(["barrel_payout", "weight_tape", "hay_per_day", "water_per_day", "dewormer_dose", "height_convert", "foaling_date", "strides", "arena_footing"]),
  entries: num.optional(), entry_fee: num.optional(), added_money: num.optional(),
  payback_pct: num.optional().describe("Percent of entry fees paid back. Omit if the member did not say; it defaults to 100."),
  divisions: num.optional().describe("Number of divisions, 1 to 6"),
  division_pcts: z.array(num).max(6).optional().describe("Each division's share of the purse in percent, e.g. [40,30,20,10] for 1D to 4D. Omit for an equal split."),
  place_pcts: z.array(num).max(20).optional().describe("Each place's share of a division in percent, e.g. [40,30,20,10]. Omit for 40/30/20/10."),
  girth: num.optional(), length: num.optional(), unit: z.enum(["in", "cm"]).optional().describe("Unit for girth and length. Default in."),
  weight_lb: num.optional(), pct_of_body_weight: num.optional(), load: z.enum(["rest", "hot_or_work", "hard"]).optional(),
  tube_treats_lb: num.optional(), tube_step_lb: num.optional(),
  height_in: num.optional(), height_hands: num.optional().describe("Hands as a decimal like 15.2 (15 hands 2 inches)"), height_cm: num.optional(),
  bred_on: z.string().max(10).optional().describe("YYYY-MM-DD"), last_bred_on: z.string().max(10).optional(),
  distance_ft: num.optional(), size: z.enum(["horse", "large_pony", "medium_pony", "small_pony"]).optional(),
  length_ft: num.optional(), width_ft: num.optional(), depth_in: num.optional(),
});

type CalcIn = z.infer<typeof calcSchema>;

async function calculate(i: CalcIn): Promise<Record<string, unknown>> {
  const missing = (what: string) => ({ error: `Need ${what} to work this out. Ask the member for it.` });
        switch (i.calculator) {
          case "barrel_payout": {
            if (i.entries == null || i.entry_fee == null) return missing("the number of entries and the entry fee");
            const r = barrelPayout({ entries: i.entries, entryFee: i.entry_fee, addedMoney: i.added_money, paybackPct: i.payback_pct, divisions: i.divisions, divisionPcts: i.division_pcts, placePcts: i.place_pcts });
            if ("error" in r) return r;
            const q = new URLSearchParams({
              entries: String(Math.round(i.entries)), fee: String(i.entry_fee), added: String(i.added_money ?? 0), payback: String(i.payback_pct ?? 100),
              divisions: String(r.divisions.length), places: String(r.divisions[0]?.places.length ?? 0),
            });
            return {
              calculator: "Barrel race payout",
              answer: `Purse ${usd(r.purseCents)}. ${r.divisions.map((d) => `${d.name} ${usd(d.totalCents)}`).join(", ")}.`,
              money_per_place: r.divisions.map((d) => ({ division: d.name, division_total: usd(d.totalCents), places: d.places.map((p) => `${ord(p.place)}: ${usd(p.cents)} (${Math.round(p.pct * 100) / 100}%)`) })),
              working: r.working, assumptions_to_state: r.assumptions,
              note: "Each division's places are shown in order. State any assumption in your answer. Payouts follow the event's own rules; the show office has the final say.",
              open: { label: "Open payout calculator", href: `/tools/payout?${q}` },
            };
          }
          case "weight_tape": {
            if (i.girth == null || i.length == null) return missing("heart girth and body length");
            const cm = i.unit === "cm";
            const lb = cm ? weightTapeFromCm(i.girth, i.length) : weightTapeLb(i.girth, i.length);
            if (lb == null) return { error: "Those measurements look off for an adult horse (girth and length should be about 30 to 110 inches). Ask the member to measure again." };
            return {
              calculator: "Weight tape", answer: `About ${Math.round(lb)} lb (${Math.round(lb * 0.45359237)} kg).`,
              working: [`Formula: girth x girth x length / 330, in inches`, cm ? `${i.girth} cm = ${(i.girth / 2.54).toFixed(1)} in girth, ${i.length} cm = ${(i.length / 2.54).toFixed(1)} in length` : `${i.girth} x ${i.girth} x ${i.length} / 330 = ${lb.toFixed(1)} lb`],
              note: `Adult horses only; a scale is better. ${CALC_NOTE}`, open: calcLink("weight"),
            };
          }
          case "hay_per_day": {
            if (i.weight_lb == null) return missing("the horse's weight");
            const f = feedPerDay(i.weight_lb, i.pct_of_body_weight ?? 2);
            if (!f) return { error: "That weight or percent looks off." };
            return { calculator: "Hay per day", answer: `About ${f.chosen.toFixed(1)} lb a day (normal range ${f.min.toFixed(1)} to ${f.max.toFixed(1)} lb).`, working: [`${i.weight_lb} lb x ${i.pct_of_body_weight ?? 2}% = ${f.chosen.toFixed(1)} lb`, `Split in 2 feedings: ${f.perFeeding2.toFixed(1)} lb each; in 3: ${f.perFeeding3.toFixed(1)} lb`], note: CALC_NOTE, open: calcLink("feed") };
          }
          case "water_per_day": {
            if (i.weight_lb == null) return missing("the horse's weight");
            const w = waterGallons(i.weight_lb, i.load ?? "rest");
            if (!w) return { error: "That weight looks off." };
            return { calculator: "Water per day", answer: `About ${w.low.toFixed(1)} to ${w.high.toFixed(1)} gallons a day (${i.load ?? "rest"}).`, working: [`Rule of thumb: 0.5 to 1 gallon per 100 lb, more when hot or working`], note: CALC_NOTE, open: calcLink("water") };
          }
          case "dewormer_dose": {
            if (i.weight_lb == null || i.tube_treats_lb == null) return missing("the horse's weight and how many pounds one tube treats");
            const d = dewormerDose(i.weight_lb, i.tube_treats_lb, i.tube_step_lb);
            if (!d) return { error: "Those numbers look off." };
            return { calculator: "Dewormer dose", answer: `Dose for ${d.setFor} lb (rounded up from ${i.weight_lb} lb): ${d.tubes} tube${d.tubes === 1 ? "" : "s"}${d.ringAt ? `, last one set at ${d.ringAt} lb` : ""}.`, working: [`Round up to the next mark: ${d.setFor} lb`, `${d.setFor} / ${i.tube_treats_lb} = ${d.fraction.toFixed(2)} tubes`], note: "The product label always wins; ask your vet about your worming plan.", open: calcLink("dewormer") };
          }
          case "height_convert": {
            const inches = i.height_in ?? (i.height_cm != null ? i.height_cm / 2.54 : i.height_hands != null ? Math.floor(i.height_hands) * 4 + Math.round((i.height_hands - Math.floor(i.height_hands)) * 10) : null);
            if (inches == null) return missing("a height");
            const h = heightAll(inches);
            if (!h) return { error: "That height looks off." };
            return { calculator: "Height", answer: `${h.hands} hands = ${h.inches} inches = ${Math.round(h.cm * 10) / 10} cm.`, working: ["1 hand = 4 inches; 15.2 means 15 hands and 2 inches"], open: calcLink("height") };
          }
          case "foaling_date": {
            if (!i.bred_on || !isYmdDate(i.bred_on)) return missing("the breeding date as YYYY-MM-DD");
            const f = foalingDates(i.bred_on, i.last_bred_on);
            if (!f) return { error: "That date does not look right." };
            const today = new Date().toISOString().slice(0, 10);
            return { calculator: "Foaling date", answer: `Due about ${f.due}. Common window ${f.early} to ${f.late}.`, working: [`Bred ${i.bred_on}; about 340 days on average, 320 to 370 is common`, `${f.daysFrom(today)} days since breeding as of ${today}`], note: "Mares vary a lot. Ask your vet to confirm with a pregnancy check.", open: calcLink("foaling") };
          }
          case "strides": {
            if (i.distance_ft == null) return missing("the distance in feet");
            const size = i.size ?? "horse";
            const s = strideCount(i.distance_ft, size);
            if (!s) return { error: "That distance does not look right (try 1 to 400 feet)." };
            return { calculator: "Strides", answer: `${i.distance_ft} ft: ${s.words} (about ${s.strides} stride${s.strides === 1 ? "" : "s"}, ideal ${s.idealFt.toFixed(1)} ft).`, working: [`Stride for a ${size.replace("_", " ")}: ${STRIDE_FT[size].stride} ft, plus landing and take-off room`, `Ideal distances: ${s.table.slice(0, 5).map((t) => `${t.strides} = ${t.ft.toFixed(0)} ft`).join(", ")}`], open: { label: "Open stride calculator", href: "/tools/strides" } };
          }
          case "arena_footing": {
            if (i.length_ft == null || i.width_ft == null || i.depth_in == null) return missing("arena length and width in feet and depth in inches");
            const f = footingUS(i.length_ft, i.width_ft, i.depth_in);
            if (!f) return { error: "Those measurements look off." };
            return { calculator: "Arena footing", answer: `About ${f.yd3.toFixed(1)} cubic yards, roughly ${f.tons.toFixed(1)} tons.`, working: [`${i.length_ft} x ${i.width_ft} ft x ${i.depth_in} in = ${f.ft3.toFixed(0)} cubic ft = ${f.yd3.toFixed(1)} cubic yd`, `At 1.35 tons per cubic yard (changes with material and wetness)`], open: calcLink("footing") };
          }
        }
  return missing("which calculator to use");
}



// question + background: the horse wiki saves pages and learns facts after the answer (route.ts waits for them).
export type WikiCtx = { question: string; conversationId: string | null; background: Promise<unknown>[]; savedFirst?: boolean; userId?: string | null };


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
    ...shortcutTools(sb, actions),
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
    search_app_horses: tool({
      description: "Find horses in HorseGPT's own records (horses on member, farm and business pages), by registered name or barn name. Use FIRST for any question about a horse: breed, color, sex, foal year, sire, dam, which farm has it. These records are the source; cite them as the HorseGPT horse page.",
      inputSchema: z.object({ name: z.string().min(2).max(80) }),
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
      description: "Search HorseGPT pages (farms, businesses, riders, trainers, events, producers) by name. Each farm or business comes back WITH the horses listed on its page. Use for 'what horses does <farm> have'. These are HorseGPT's own records: cite them as the HorseGPT page.",
      inputSchema: z.object({
        query: z.string().min(2).max(80),
        kind: z.enum(["farm", "business", "rider", "trainer", "event", "producer"]).optional(),
      }),
      execute: async ({ query, kind }) => {
        const pages = await findAppPages(sb, query, kind, 10);
        return Promise.all(pages.map(async (p, i) => {
          const horses = i < 3 ? await horsesOfPage(sb, p.id) : null;
          return {
            slug: p.slug, kind: p.kind, name: p.name, city: p.city, state: p.state, about: p.about?.slice(0, 600),
            source: cite(`${p.name} (HorseGPT page)`, `/profiles/${p.slug}`),
            horses: horses ? horses.map((h) => ({ ...horseFacts(h), source: cite(`${h.name}, HorseGPT horse page`, horsePath(h)) })) : "not loaded: search this page by its exact name to list its horses",
          };
        }));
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
    find_past_events: tool({
      description: "Find past events (rodeos, barrel races, futurities, shows) in our published results by name words, year, state or discipline, then get the placings for one with event_placings.",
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
      description: "Placings (winners, times, scores, money) for one event from find_past_events (src + ref).",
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
          const { hits, failed, providers } = await webSearch(queries, { recency, usage: { userId: wiki?.userId, conversationId: wiki?.conversationId } });
          if (hits.length === 0) return { found: 0, note: failed.length ? "Web search did not answer. Try once more with other words." : "No web results. Try different words." };
          if (wiki) {
            // Save the pages, then pull facts out of them, after the answer is on screen.
            const provider = (providers[0] ?? "web").toLowerCase().replace(/[^a-z0-9_.-]+/g, "_").slice(0, 40) || "web";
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
    horse_calculator: tool({
      description: "Work out a horse calculation and show the working: barrel_payout (purse and money per place for a barrel race: entries, entry_fee, added_money, payback_pct, divisions, division_pcts, place_pcts), weight_tape (girth and length in inches or cm), hay_per_day, water_per_day, dewormer_dose, height_convert, foaling_date (bred_on as YYYY-MM-DD), strides (distance_ft between fences), arena_footing. Give the numbers and working in your answer; do not send the member to the tools page.",
      inputSchema: calcSchema,
      execute: async (i) => {
        const r = await calculate(i);
        const o = (r as { open?: Action }).open;
        if (o && !actions.some((x) => x.href === o.href)) actions.push(o);
        return r;
      },
    }),
    practice_test: tool({
      description: "Learn a dressage practice test. With no slug, lists the practice tests. With a slug (or words from its title), returns the steps in order with arena letters, gait and a tip. Teach it in chat: walk the member through the movements.",
      inputSchema: z.object({ slug: z.string().max(80).optional() }),
      execute: async ({ slug }) => {
        const q = (slug ?? "").toLowerCase().trim();
        const t = q ? testBySlug(q) ?? PRACTICE_TESTS.find((x) => x.slug.includes(q) || x.title.toLowerCase().includes(q) || x.level.toLowerCase().includes(q)) ?? null : null;
        if (!t) {
          if (q) return { error: "No practice test matched that.", tests: PRACTICE_TESTS.map((x) => ({ slug: x.slug, title: x.title, level: x.level, about: x.about, link: `/tools/dressage/${x.slug}` })) };
          return { tests: PRACTICE_TESTS.map((x) => ({ slug: x.slug, title: x.title, level: x.level, about: x.about, movements: x.movements.length, link: `/tools/dressage/${x.slug}` })), note: "Original HorseGPT practice tests, not official USDF or USEF tests." };
        }
        const open = { label: `Open: ${t.title.replace("HorseGPT practice test: ", "")}`, href: `/tools/dressage/${t.slug}` };
        if (!actions.some((x) => x.href === open.href)) actions.push(open);
        return {
          slug: t.slug, title: t.title, level: t.level, arena: t.arena === "20x40" ? "small arena 20 x 40 m" : "large arena 20 x 60 m", about: t.about,
          steps: t.movements.map((m) => ({ step: m.n, letters: m.at, do: m.text, gait: m.gait, tip: m.tip })),
          note: "Original HorseGPT practice test, not an official USDF or USEF test. The linked page draws each movement and reads it out.", link: open.href,
        };
      },
    }),
    lesson_steps: tool({
      description: "Teach a short lesson from the exercise library. Give a topic (for example 'first barrel', 'rollbacks', 'leg yield') and get matching exercises with how-to steps and minutes. Teach the first three steps in chat, then offer 'Add to my plan'.",
      inputSchema: z.object({ topic: z.string().min(2).max(80) }),
      execute: async ({ topic }) => {
        const words = topic.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !["the", "how", "teach", "learn", "step", "steps", "first", "second", "third", "ride", "riding", "for", "and", "with"].includes(w));
        const hay = (e: (typeof EXERCISES)[number]) => `${e.title} ${e.how} ${e.group} ${GROUP_LABEL[e.group]} ${e.key}`.toLowerCase();
        const stem = (w: string) => w.replace(/(ing|es|s)$/, "");
        let hits = EXERCISES.map((e) => ({ e, score: words.reduce((n, w) => n + (hay(e).includes(stem(w)) ? 1 : 0) + (e.title.toLowerCase().includes(stem(w)) ? 2 : 0), 0) })).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, 4).map((x) => x.e);
        if (/barrel/i.test(topic) && !hits.some((h) => h.group === "speed")) hits = EXERCISES.filter((e) => e.group === "speed").slice(0, 4);
        if (!hits.length) return { found: 0, note: "No exercise matched. Answer from general knowledge and say so.", open: { label: "Training plans", href: "/ride/plans/new" } };
        const open = { label: "Add to my plan", href: "/ride/plans/new" };
        if (!actions.some((x) => x.href === open.href)) actions.push(open);
        return {
          exercises: hits.map((e) => ({ title: e.title, group: GROUP_LABEL[e.group], minutes: e.minutes, steps: e.how, key: e.key })),
          teach: "Teach the first 3 steps in plain words in chat, in order, then ask if they want to add it to their plan.",
          note: "Typical session lengths, not rules; shorten for young, unfit or older horses.", open,
        };
      },
    }),
    search_marketplace: tool({
      description: "Search the HorseGPT marketplace for horses, leases, rehoming, stallion service, tack, trailers and property for sale. Use for any 'find me a horse / saddle / trailer for sale' question. Prices are whole dollars.",
      inputSchema: z.object({
        kind: z.enum(KINDS).optional().describe("horse_sale when the member wants a horse to buy"),
        q: z.string().max(80).optional(), breed: z.string().max(40).optional(),
        sex: z.enum(["mare", "gelding", "stallion", "filly", "colt"]).optional(), discipline: z.string().max(40).optional(),
        state: z.string().length(2).optional().describe("Two-letter US state"),
        min_price: z.number().int().min(0).optional(), max_price: z.number().int().min(0).optional(),
        min_age: z.number().int().min(0).max(40).optional(), max_age: z.number().int().min(0).max(40).optional(),
      }),
      execute: async (a) => {
        const f = parseFilters({ kind: a.kind, q: a.q, breed: a.breed, sex: a.sex, discipline: a.discipline, state: a.state,
          min: a.min_price == null ? undefined : String(a.min_price), max: a.max_price == null ? undefined : String(a.max_price),
          min_age: a.min_age == null ? undefined : String(a.min_age), max_age: a.max_age == null ? undefined : String(a.max_age), sort: "new" });
        const r = await searchListings(f, 6);
        if (r.state === "missing") return { error: "The marketplace isn't switched on yet." };
        if (r.state === "error") return { error: "The marketplace could not be read right now." };
        if (!r.rows.length) return { found: 0, note: "No ads match. Suggest fewer filters." };
        return r.rows.slice(0, 6).map((c) => ({
          title: c.title, price: priceLabel(c.price_cents, c.price_mode, c.kind), facts: factsLine(c), place: placeLine(c),
          source: cite(`${c.title}, marketplace ad`, `/market/${c.id}`),
        }));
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
        if (!a) return { shown: "" };
        if (!actions.some((x) => x.href === a.href)) actions.push(a);
        return { shown: a.label };
      },
    }),
  };
}
