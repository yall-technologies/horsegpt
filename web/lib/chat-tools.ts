import "server-only";
import { webSearch } from "@/lib/web-search";
import { tool, type ToolSet } from "ai";
import { z } from "zod";
import { searchHorses, getPedigree, getFoals, pathLabel, REGISTRY_SOURCE, RegistryUnavailable } from "@/lib/registry";
import type { supabaseServer } from "@/lib/supabase/server";
import { findResults, resultsFor } from "@/lib/data/results-read";
import {
  weightTapeLb, weightTapeFromCm, feedPerDay, waterGallons, dewormerDose, heightAll, foalingDates, footingUS, hennekeFor, isYmdDate,
} from "@/lib/tools/calc";
import { strideCount, STRIDE_FT } from "@/lib/tools/strides";
import { barrelPayout, usd, ord } from "@/lib/tools/payout";
import { PRACTICE_TESTS, testBySlug } from "@/lib/tools/dressage";
import { EXERCISES, GROUP_LABEL } from "@/lib/ride-exercises";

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
  // Riding and training
  ride_track: { label: "Track a ride", href: "/ride/track" },
  ride_log: { label: "Ride log", href: "/ride/log" },
  ride_progress: { label: "Ride progress", href: "/ride/progress" },
  ride_goals: { label: "Riding goals", href: "/ride/goals" },
  ride_plans: { label: "Training plans", href: "/ride/plans" },
  ride_safety: { label: "Ride safety check-in", href: "/ride/safety" },
  // Tools
  tools: { label: "Tools and calculators", href: "/tools" },
  run_timer: { label: "Run timer", href: "/tools/timer" },
  run_log: { label: "Run log and analysis", href: "/tools/runs" },
  strides: { label: "Course walk and strides", href: "/tools/strides" },
  arena_designer: { label: "Arena and course designer", href: "/tools/arena" },
  qr_codes: { label: "QR codes", href: "/tools/qr" },
  emergency_contacts: { label: "Emergency contacts", href: "/tools/emergency" },
  stall_card: { label: "Stall card", href: "/tools/stall-card" },
  dressage_tests: { label: "Dressage practice tests", href: "/tools/dressage" },
  // Travel
  travel: { label: "Travel with your horse", href: "/travel" },
  haul_planner: { label: "Haul planner", href: "/travel/haul" },
  roadside_help: { label: "Roadside help", href: "/travel/roadside" },
  overnight_stops: { label: "Overnight horse stops", href: "/travel/stops" },
  // Connect
  import_timing: { label: "Import run times", href: "/connect/import" },
  cameras: { label: "Connect cameras", href: "/connect/cameras" },
  // Video and photo feedback
  video_ride: { label: "Ride or run video feedback", href: "/video/new/ride" },
  video_gait: { label: "Gait video check", href: "/video/new/gait" },
  video_hoof: { label: "Hoof photo check", href: "/video/new/hoof" },
  video_saddle: { label: "Saddle fit photos", href: "/video/new/saddle" },
  video_body_condition: { label: "Body condition photos", href: "/video/new/body_condition" },
  video_identify: { label: "Identify a horse from a photo", href: "/video/identify" },
};

const money = (n: number) => `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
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
              divisions: String(r.divisions.length), places: String(r.divisions[0].places.length),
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
Calculations, practice tests and lessons: use horse_calculator for any payout, weight, feed, water, dosage, height, foaling date, stride or footing question, practice_test to teach a dressage test, and lesson_steps to teach a short lesson from the exercise library. Answer with the numbers and the working right here in chat; do not just say "go to the tools page". State any assumption the tool reports (for example the payback percent or an equal division split). A button to the matching screen is added for you. When someone wants feedback on a ride or run video, link /video/new/ride with open_feature (video_ride) and tell them they can attach the video there (2 taps). For "watch a video" requests, use web_search and give the channel, the time in the video and the link.
When the member wants to do something the app does (look up a horse, make a page, invite someone, set up their profile), call open_feature.
Do not give legal, tax or investment advice. Do not discuss pay, commissions or money for invites. Never name the company behind HorseGPT or any person who owns it.${lang === "es"
    ? "\nLanguage: the member reads Spanish. Answer in Spanish (Latin American, plain words), including the follow-up questions. Keep registered horse names, association names and quoted titles exactly as written."
    : ""}`;
}
