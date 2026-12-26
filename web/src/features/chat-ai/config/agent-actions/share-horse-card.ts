import "server-only";
import { z } from "zod";
import { cardPage, cardRules, closeCard, createCard, HORSE_TEXT, readCard } from "@features/my-horses/server";
import { addDays } from "@/lib/care-dates";
import { isErr, opt, str } from "./kit";
import { formOf, ownHorse } from "./own-horse";
import { define } from "./types";

const PARTS = ["pedigree", "numbers", "papers", "milestones", "results"] as const;

export const shareHorseCardAction = define({
  key: "share_horse_card", label: "Make a horse card to share", area: "horses", risk: "confirm", reach: "public", startsOff: true,
  describe: "Make a link that shows the member's horse to someone without an account (a buyer, vet or barn) until a day they pick. It sends nothing: the member shares the link themselves. Only add the parts they asked for.",
  input: z.object({ horse: str(HORSE_TEXT.name), for: str(HORSE_TEXT.cardName).describe("Who the card is for"), days: z.number().int().min(1).optional().describe("Days it stays open"), parts: z.array(z.enum(PARTS)).optional(), note: opt(HORSE_TEXT.cardNote) }),
  preview: async (a) => {
    const h = await ownHorse(a.horse);
    const { on, daysFirst } = await cardRules();
    if (isErr(h)) return h;
    if (!on) return { error: "Horse cards are switched off right now." };
    const n = a.days ?? daysFirst;
    return `Make a link for ${a.for} that shows ${h.call}${a.parts?.length ? ` with ${a.parts.join(", ")}` : ""} for ${n} ${n === 1 ? "day" : "days"}`;
  },
  run: async (a, ctx) => {
    const [h, rules] = await Promise.all([ownHorse(a.horse), cardRules()]);
    if (isErr(h)) return { ok: false, error: h.error };
    const read = readCard(formOf({ label: a.for, ends: addDays(ctx.today, a.days ?? rules.daysFirst), note: a.note }, { part: a.parts ?? [] }), ctx.today, rules.daysMax);
    if (!read.ok) return { ok: false, error: read.message };
    const made = await createCard(h.id, read.values, []);
    if (!made.ok) return { ok: false, error: made.message };
    return { ok: true, summary: `Made a card of ${h.call} for ${read.values.label}, open until ${read.values.ends_on}`, result: { token: made.token, card: cardPage(made.token) }, link: `${h.page}/cards` };
  },
  undo: async (r) => (typeof r.token === "string" && (await closeCard(r.token)) ? { ok: true } : { ok: false, error: "It didn't close. Close it on the horse's cards page." }),
});
