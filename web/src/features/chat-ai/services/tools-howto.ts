import "server-only";
import { z } from "zod";
import { PRACTICE_TESTS, testBySlug } from "@/lib/tools/dressage";
import { EXERCISES, GROUP_LABEL } from "@/lib/ride-exercises";
import { searchListings } from "@/lib/data/market";
import { factsLine, KINDS, parseFilters, placeLine, priceLabel } from "@/lib/market/core";
import { quickLogLink } from "@/lib/quick-log-link";
import { FEATURES, money } from "../domain/chat-tools-shared";
import { calcSchema } from "../domain/calc-schema";
import { calculate } from "./calculate";
import { tool, type ToolSet } from "@core/ai/sdk-types";
import type { Action, ToolCtx } from "../domain/tool-ctx";

// Given only a button's name back, a model wrote one line about the button and never answered the question.
const BUTTON_IS_NOT_THE_ANSWER = "The button will show under your answer, but the member has read nothing yet. Now answer their whole question in words, and name the button once.";
const BARE_4 = 4;
const BARE_6 = 6;
const BARE_40 = 40;
const BARE_80 = 80;
const CARE_SUMS: readonly string[] = ["hay_per_day", "water_per_day", "dewormer_dose"];
export function toolsHowto({ cite, actions }: ToolCtx): ToolSet {
  return {
  horse_calculator: tool({
    description: "Work out a horse calculation and show the working: barrel_payout (purse and money per place for a barrel race: entries, entry_fee, added_money, payback_pct, divisions, division_pcts, place_pcts), weight_tape (girth and length in inches or cm), hay_per_day, water_per_day, dewormer_dose, height_convert, foaling_date (bred_on as YYYY-MM-DD), strides (distance_ft between fences), arena_footing. Give the numbers and working in your answer; do not send the member to the tools page.",
    inputSchema: calcSchema,
    execute: async (i) => {
      const r = await calculate(i);
      const o = (r as { open?: Action }).open;
      if (o && !actions.some((x) => x.href === o.href)) actions.push(o);
      const care = CARE_SUMS.includes(i.calculator) && { note: "This is only the sum. Look up what a vet school advises with web_search too, and tell the member about both." };
      const worked = { ...r, ...care, worked_from: i }; // the numbers it was given, so an answer that repeats them has a source
      return o ? { ...worked, source: cite(`${String(r.calculator)}, HorseGPT calculator`, o.href) } : worked;
    },
  }),
  practice_test: tool({
    description: "Learn a dressage practice test. With no slug, lists the practice tests. With a slug (or words from its title), returns the steps in order with arena letters, gait and a tip. Teach it in chat: walk the member through the movements.",
    inputSchema: z.object({ slug: z.string().max(BARE_80).optional() }),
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
    inputSchema: z.object({ topic: z.string().min(2).max(BARE_80) }),
    execute: async ({ topic }) => {
      const words = topic.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !["the", "how", "teach", "learn", "step", "steps", "first", "second", "third", "ride", "riding", "for", "and", "with"].includes(w));
      const hay = (e: (typeof EXERCISES)[number]) => `${e.title} ${e.how} ${e.group} ${GROUP_LABEL[e.group]} ${e.key}`.toLowerCase();
      const stem = (w: string) => w.replace(/(ing|es|s)$/, "");
      let hits = EXERCISES.map((e) => ({ e, score: words.reduce((n, w) => n + (hay(e).includes(stem(w)) ? 1 : 0) + (e.title.toLowerCase().includes(stem(w)) ? 2 : 0), 0) })).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, BARE_4).map((x) => x.e);
      if (/barrel/i.test(topic) && !hits.some((h) => h.group === "speed")) hits = EXERCISES.filter((e) => e.group === "speed").slice(0, BARE_4);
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
      q: z.string().max(BARE_80).optional(), breed: z.string().max(BARE_40).optional(),
      sex: z.enum(["mare", "gelding", "stallion", "filly", "colt"]).optional(), discipline: z.string().max(BARE_40).optional(),
      state: z.string().length(2).optional().describe("Two-letter US state"),
      min_price: z.number().int().min(0).optional(), max_price: z.number().int().min(0).optional(),
      min_age: z.number().int().min(0).max(BARE_40).optional(), max_age: z.number().int().min(0).max(BARE_40).optional(),
    }),
    execute: async (a) => {
      const f = parseFilters({ kind: a.kind, q: a.q, breed: a.breed, sex: a.sex, discipline: a.discipline, state: a.state,
        min: a.min_price == null ? undefined : String(a.min_price), max: a.max_price == null ? undefined : String(a.max_price),
        min_age: a.min_age == null ? undefined : String(a.min_age), max_age: a.max_age == null ? undefined : String(a.max_age), sort: "new" });
      const r = await searchListings(f, BARE_6);
      if (r.state === "missing") return { error: "The marketplace isn't switched on yet." };
      if (r.state === "error") return { error: "The marketplace could not be read right now." };
      if (!r.rows.length) return { found: 0, note: "No ads match. Suggest fewer filters." };
      return r.rows.slice(0, BARE_6).map((c) => ({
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
    description: `Offer the member a button that opens an app feature, next to your full answer. A question such as 'what is' or 'how do I' still gets answered in words. Pick the one whose button says what the member needs, and offer none if none does. Features: ${Object.entries(FEATURES).map(([key, f]) => `${key} (${f.label})`).join(", ")}.`,
    inputSchema: z.object({ feature: z.enum(Object.keys(FEATURES) as [string, ...string[]]) }),
    execute: async ({ feature }) => {
      const a = FEATURES[feature];
      if (!a) return { shown: "" };
      if (!actions.some((x) => x.href === a.href)) actions.push(a);
      return { shown: a.label, note: BUTTON_IS_NOT_THE_ANSWER };
    },
  }),
  };
}
