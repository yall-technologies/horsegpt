import "server-only";
import { fromPlacings, fromProgeny, fromSales, fromStandings } from "../domain/wiki-db-core";
import { z } from "zod";
import { findResults, resultsFor, findEvents, eventPlacings, standingsBoards, standings, boardLabel, sireProgeny, findSales, incentivePayouts, placeLabel } from "@/lib/data/results-read";
import { countsForRows } from "@/lib/data/run-counts";
import { divisionLabel } from "@/lib/division-words";
import { countParts } from "@/lib/run-words";
import { money } from "../domain/chat-tools-shared";
import { ASSOCIATIONS } from "@/lib/rules/associations";
import { onlyNamedBooks } from "../domain/named-books";
import { MAY_MISS_NOTE, pastShows } from "../domain/past-shows";
import { tool, type ToolSet } from "@core/ai/sdk-types";
import type { ToolCtx } from "../domain/tool-ctx";

const BARE_6 = 6;
const BARE_8 = 8;
const BARE_10 = 10;
const BARE_15 = 15;
const BARE_25 = 25;
const BARE_40 = 40;
const BARE_50 = 50;
const BARE_60 = 60;
const BARE_80 = 80;
const BARE_120 = 120;
const BARE_160 = 160;
const BARE_1950 = 1950;
const BARE_2100 = 2100;
export function toolsResults({ sb, cite, keep }: ToolCtx): ToolSet {
  const read = new Set<string>(); // rulebook passages this answer already has
  return {
  search_rules_and_results: tool({
    description: "Search loaded rulebooks and event results (barrel racing, NBHA, WPRA, PRCA and others) by plain words. Look here first for any question about rules, race formats, divisions, ties, payouts, gear, penalties, standings or results. Name the association in the query when the question does; when it doesn't and the books differ, say each one's rule. What a rulebook says here is the rule itself: it wins over any web page. If nothing fits, search once more with the words a rulebook would use before you search the web.",
    inputSchema: z.object({ query: z.string().min(2).max(200) }),
    execute: async ({ query }) => {
      const { data, error } = await sb.rpc("knowledge_search", { p_q: query, p_limit: 8 });
      if (error) return { error: "Rulebooks and results could not be read right now." };
      const { rows, missing } = onlyNamedBooks(query, (data ?? []) as { chunk_id: string; heading: string | null; body: string; title: string; publisher: string | null; year: number | null; url: string }[], ASSOCIATIONS);
      const notes = missing.map((a) => ({ found: 0, note: `Nothing on this from ${a.short} (${a.name}) in our rulebooks. Another association's rule is not theirs. Their rulebook is linked as this source.`, source: cite(a.rulebook.label, a.rulebook.url) }));
      if (rows.length === 0) return notes.length ? notes : { found: 0, note: "Nothing on this in the loaded rulebooks and results." };
      const fresh = rows.filter((r) => !read.has(r.chunk_id));
      if (!fresh.length) return { found: 0, note: "Only passages you already have. Don't search the rulebooks for this again: answer from what they say, or say they don't cover it." };
      for (const r of fresh) read.add(r.chunk_id);
      return [...fresh.map((r) => ({
        title: r.title, publisher: r.publisher, year: r.year, heading: r.heading, text: r.body,
        source: cite([r.title, r.year && !r.title.includes(String(r.year)) ? r.year : null, r.heading].filter(Boolean).join(", "), r.url),
      })), ...notes];
    },
  }),
  search_published_results: tool({
    description: "Find a horse or rider in published results (barrel racing, PRCA rodeo, reining, cow horse, cutting, racing and more) and get their latest results with money, placings and source links. One run can count in several classes, so runs and class results are two numbers: say each by its own name, and never call a plain 'results' number runs. Divisions are in event_placings. Use for 'how has <horse or rider> done' questions.",
    inputSchema: z.object({ name: z.string().min(2).max(BARE_80) }),
    execute: async ({ name }) => {
      const found = await findResults(name);
      if (!found.ok) return { error: found.error };
      if (!found.data.length) return { found: 0, note: "No horse or rider by that name in published results. Names match from the start." };
      const top = found.data.slice(0, 2);
      const counts = await countsForRows(top, "barrel", (h) => (h.src === "barrel" ? { kind: h.kind, ref: h.ref } : null));
      return Promise.all(top.map(async (h) => {
        const page = `/results/${h.kind}/${h.src}/${encodeURIComponent(h.ref)}`;
        const r = await resultsFor(h.kind, h.src, h.ref, BARE_8);
        return {
          kind: h.kind, name: h.name, detail: h.detail, we_hold: countParts(h.results, counts.get(h)).join(", ") || undefined, money_counted: h.money, source: cite(`${h.name}, published results`, page),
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
    inputSchema: z.object({ board: z.string().max(BARE_60).optional(), season: z.number().int().min(BARE_1950).max(BARE_2100).optional(), top: z.number().int().min(1).max(BARE_50).optional() }),
    execute: async ({ board, season, top }) => {
      const boards = await standingsBoards();
      if (!boards.ok) return { error: boards.error };
      if (!board) return boards.data.map((b) => ({ board: b.board, ...boardLabel(b.board), seasons: b.seasons.slice(-BARE_6), rows: b.rows }));
      const b = boards.data.find((x) => x.board === board);
      if (!b) return { error: `No board ${board}. Call standings with no board to list them.` };
      const yr = season ?? Math.max(...b.seasons);
      const r = await standings(board, yr);
      if (!r.ok) return { error: r.error };
      const label = boardLabel(board);
      const id = cite(`${label.title} standings ${yr}`, `/standings?board=${encodeURIComponent(board)}&season=${yr}`);
      keep(fromStandings(board, label.title, yr, r.data));
      return { board: label.title, season: yr, latest_season_we_hold: Math.max(...b.seasons), note: label.note, source: id,
        rows: r.data.slice(0, top ?? BARE_15).map((x) => ({ rank: x.rank, name: x.name, detail: x.detail, money: x.money })) };
    },
  }),
  find_past_events: tool({
    description: "Find past events (rodeos, barrel races, futurities, shows) in our published results by name words, year, state or discipline, then get the placings for one with event_placings.",
    inputSchema: z.object({ q: z.string().max(BARE_80).optional(), year: z.number().int().min(BARE_1950).max(BARE_2100).optional(), state: z.string().max(2).optional(), discipline: z.string().max(BARE_40).optional() }),
    execute: async ({ q, year, state, discipline }) => {
      const r = await pastShows(findEvents, { q, year, state, discipline }, BARE_15, new Date().toISOString().slice(0, BARE_10));
      if (!r.ok) return { error: r.error };
      if (!r.data.length) return { found: 0, note: r.mayMiss ? MAY_MISS_NOTE : "No event like that in our published results. Try web_search." };
      const events = r.data.map((e) => ({ src: e.src, ref: e.ref, name: e.name, start: e.start_date, city: e.city, state: e.state, discipline: e.discipline, results: e.results,
        source: cite(`${e.name}, published results`, `/results/event/${e.src}/${encodeURIComponent(e.ref)}`) }));
      return r.mayMiss ? { events, note: MAY_MISS_NOTE } : events;
    },
  }),
  event_placings: tool({
    description: "Placings (winners, times, scores, money) for one event from find_past_events (src + ref). A clock time beside No time, Scratched or Disqualified doesn't count.",
    inputSchema: z.object({ src: z.enum(["equine", "barrel", "prca"]), ref: z.string().min(1).max(BARE_120), name: z.string().max(BARE_160).optional() }),
    execute: async ({ src, ref, name }) => {
      const r = await eventPlacings(src, ref);
      if (!r.ok) return { error: r.error };
      const page = `/results/event/${src}/${encodeURIComponent(ref)}`;
      const id = cite(`${name ?? "Event"}, published results`, page);
      keep(fromPlacings(name, src, ref, r.data));
      return { source: id, class_results: r.data.length, placings: r.data.slice(0, BARE_40).map((p) => ({
        class_name: p.class_name, division: divisionLabel(p.division), go_round: p.go_round, place: placeLabel(p.place), horse: p.horse, rider: p.rider, time_sec: p.time_sec, score: p.score, money: p.money,
        ...(p.source_url ? { source: cite(`${name ?? "Event"} results`, p.source_url) } : {}),
      })) };
    },
  }),
  sire_progeny: tool({
    description: "Offspring of a sire that show up in our published results, with their results count, money and best placing. Use for 'best <sire> foals', 'how do <sire> babies run'.",
    inputSchema: z.object({ sire: z.string().min(2).max(BARE_120) }),
    execute: async ({ sire }) => {
      const r = await sireProgeny(sire);
      if (!r.ok) return { error: r.error };
      if (!r.data.length) return { found: 0, note: "No offspring by that sire name in our results. Names must match the registered name." };
      const id = cite(`Offspring of ${sire} in published results`, `/results/find?q=${encodeURIComponent(sire)}`);
      keep(fromProgeny(sire, r.data));
      return { source: id, count: r.data.length, offspring: r.data.slice(0, BARE_25) };
    },
  }),
  sales_and_payouts: tool({
    description: "Horse sale prices (auctions, consignments) and incentive/futurity payouts we hold, by horse name (or sire for sales).",
    inputSchema: z.object({ name: z.string().min(2).max(BARE_120), sire: z.string().max(BARE_120).optional() }),
    execute: async ({ name, sire }) => {
      const [sales, pays] = await Promise.all([findSales(name), incentivePayouts(name, sire)]);
      keep(fromSales(sales.ok ? sales.data : [], pays.ok ? pays.data : []));
      return {
        sales: sales.ok ? sales.data.slice(0, BARE_15).map((x) => ({ ...x, source: x.source_url ? cite(`${x.sale_name ?? "Sale"}, ${x.source_label}`, x.source_url) : undefined })) : { error: sales.error },
        payouts: pays.ok ? pays.data.slice(0, BARE_15).map((x) => ({ ...x, source: x.source_url ? cite(`${x.program ?? "Payout"} ${x.year ?? ""}`.trim(), x.source_url) : undefined })) : { error: pays.error },
      };
    },
  }),
  };
}
