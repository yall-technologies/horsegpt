import "server-only";
import { z } from "zod";
import { tool, type ToolSet } from "@core/ai/sdk-types";
import { crossOf } from "@features/my-horses";
import { HORSE_TEXT, loadLives, loadPedigree, loadStory, pedigreeRules, storyOrder } from "@features/my-horses/server";
import { getHorse } from "@/lib/data/horses";
import { pathLabel } from "@/lib/registry-words";
import { pct } from "@/lib/breeding/inbreeding";
import { HORSE_SCREEN_KEYS, HORSE_SCREENS, TIMELINE_MOST, type HorseScreen } from "../config/horse-screens";
import { nothingOn } from "../domain/horse-found";
import { isErr } from "../config/agent-actions/kit";
import { ownHorse } from "../config/agent-actions/own-horse";

type Action = { label: string; href: string };
const input = z.object({ horse: z.string().trim().min(1).max(HORSE_TEXT.name).describe("One of the member's horses, by the name they said") });

/** Lookups about the member's own horses: the story, the pedigree with its inbreeding, and a button to a horse's screen. */
export function horseTools(actions: Action[]): ToolSet {
  const button = (h: { call: string; page: string }, screen: HorseScreen) => {
    const [words, path] = HORSE_SCREENS[screen];
    actions.push({ label: `${words} ${h.call}`, href: `${h.page}${path}` });
  };
  return {
    horse_timeline: tool({
      description: "Everything dated on one of the member's horses, newest first: milestones, results, care, people and photos, each season's totals and the About text. Use for 'tell me about my horse', 'what has she done' and before writing its story.",
      inputSchema: input,
      execute: async ({ horse }) => {
        const h = await ownHorse(horse);
        if (isErr(h)) return h;
        const { horse: rec } = await getHorse(`a-${h.id}`);
        if (!rec) return { error: "That horse could not be read right now." };
        const [story, lives] = await Promise.all([loadStory(h.id, { ref: `a-${h.id}`, name: rec.name, foaled: rec.foaled }), loadLives([h.id])]);
        const items = storyOrder(story.items, "all");
        button(h, "page");
        const life = lives.get(h.id);
        const any = Boolean(items.length || story.seasons.length || life?.about || rec.breed || rec.sex || rec.color || rec.foaled);
        const none = nothingOn({ any, failed: Boolean(story.failed), horse: rec.name, nothing: "Nothing is on this horse's record yet. The member can add to it on the horse's page." });
        if (none) return none;
        return { horse: rec.name, breed: rec.breed, sex: rec.sex, color: rec.color, foaled: rec.foaled, status: life?.status, about: life?.about, seasons: story.seasons.map(({ cents, ...s }) => ({ ...s, won: `$${cents / 100}` })),
          lines: items.slice(0, TIMELINE_MOST).map((i) => ({ day: i.yearOnly ? i.day.split("-")[0] : i.day, what: i.label, title: i.title, note: i.note })), lines_not_shown: Math.max(0, items.length - TIMELINE_MOST),
          problem: story.failed ? "Part of the story didn't load. Say so." : undefined };
      },
    }),
    explain_pedigree: tool({
      description: "The ancestors on file for one of the member's horses, which ones are on both sides, and the inbreeding percent already worked out. Use to explain a pedigree in plain words. Never work the percent out yourself.",
      inputSchema: input,
      execute: async ({ horse }) => {
        const h = await ownHorse(horse);
        if (isErr(h)) return h;
        const [{ horse: rec }, rules] = await Promise.all([getHorse(`a-${h.id}`), pedigreeRules()]);
        if (!rec) return { error: "That horse could not be read right now." };
        const { byPath, problem } = await loadPedigree(rec, h.id, rules.first);
        const names = new Map([...byPath].flatMap(([p, a]) => (a.ancestor_name ? [[p, a.ancestor_name] as [string, string]] : [])));
        const cross = crossOf(names, rules.first);
        button(h, "pedigree");
        const none = nothingOn({ any: names.size > 0, failed: Boolean(problem), horse: rec.name, nothing: "No ancestors on file. The member can add the sire and dam on the pedigree screen." });
        if (none) return none;
        return { horse: rec.name, generations: rules.first, ancestors: [...names].map(([p, name]) => ({ place: pathLabel(p), name })), inbreeding: cross ? pct(cross.coi) : "Not known: both parents have to be on file.",
          on_both_sides: cross?.common.map((c) => ({ name: c.name, adds: pct(c.share) })) ?? [], note: "Counted only from the ancestors on file, so the real percent can be higher.", problem: problem ?? undefined };
      },
    }),
    horse_screen: tool({
      description: `Give the member a button to one screen of their horse: ${HORSE_SCREEN_KEYS.join(", ")}. Use sell when they want to sell, give or hand over a horse; they finish it on that screen.`,
      inputSchema: input.extend({ screen: z.enum(HORSE_SCREEN_KEYS) }),
      execute: async ({ horse, screen }) => {
        const h = await ownHorse(horse);
        if (isErr(h)) return h;
        button(h, screen);
        return { button: `${HORSE_SCREENS[screen][0]} ${h.call}`, note: "Nothing has changed. Tell the member the button opens the screen." };
      },
    }),
  };
}
