import "server-only";
import { tool, type ToolSet } from "@core/ai/sdk-types";
import { z } from "zod";
import { listHorses, callName } from "@/lib/data/care";
import { searchEvents, getEventPage } from "@/lib/data/events";
import { findPrograms } from "@features/farm-funding/server";
import { AGENT_ACTIONS } from "../config/agent-actions";
import { cardHref } from "./card-href";
import { propose } from "./propose";

const BARE_4 = 4;
const BARE_10 = 10;
const BARE_25 = 25;
const BARE_60 = 60;
const BARE_80 = 80;
type Action = { label: string; href: string };


// "Do it for me": chat tools that act in HorseGPT as the signed-in member. One tool per action in
// lib/agent/actions.ts, plus two lookups the actions need. Every result card goes on the answer as an action
// whose href starts /ai/do/ (the chat shows it as a card with Undo, or Confirm and Cancel).
export function agentTools(actions: Action[], conversationId: () => string | null): ToolSet {
  const card = (id: string, label: string) => {
    if (id && !actions.some((a) => a.href === cardHref(id))) actions.push({ label: label.slice(0, 200), href: cardHref(id) });
  };
  const out: ToolSet = {
    my_horses: tool({
      description: "List the member's own horses (names and barn names). Use before acting on a horse when unsure of its name.",
      inputSchema: z.object({}),
      execute: async () => {
        const { rows, failed } = await listHorses();
        if (failed) return { error: "Horses could not be read right now." };
        return rows.slice(0, BARE_60).map((h) => ({ name: h.name, barn_name: h.barnName, breed: h.breed, sex: h.sex, foal_year: h.foalYear, call: callName(h) }));
      },
    }),
    find_programs: tool({
      description: "Look up farm loans, grants, disaster programs and youth scholarships HorseGPT lists, with their dates and official pages. Use for questions about farm money help. Never say the member qualifies.",
      inputSchema: z.object({ kind: z.enum(["loan", "grant", "disaster", "scholarship"]).optional(), state: z.string().length(2).optional().describe("Two-letter state") }),
      execute: (ask) => findPrograms(ask),
    }),
    find_show: tool({
      description: "Find upcoming events on HorseGPT the member can enter, with their classes and fees. Use before enter_show.",
      inputSchema: z.object({ q: z.string().max(BARE_80).optional().describe("Event name or town"), state: z.string().length(2).optional() }),
      execute: async ({ q, state }) => {
        const today = new Date().toISOString().slice(0, BARE_10);
        const { rows, failed } = await searchEvents({ q, state: state?.toUpperCase() ?? null, from: today, limit: 8 });
        if (failed) return { error: "Events could not be read right now." };
        if (!rows.length) return { found: 0, note: "No upcoming events match. Try fewer words." };
        const pages = await Promise.all(rows.slice(0, BARE_4).map((e) => getEventPage(e.slug)));
        return rows.slice(0, BARE_4).map((e, i) => ({
          event: e.name, event_slug: e.slug, starts_on: e.starts_on, place: [e.venue, e.city, e.state].filter(Boolean).join(", "),
          entries_close_at: e.entries_close_at, status: e.status_tag, note_if_no_classes: "No class is open for entries right now.",
          classes: (pages[i]?.page?.classes ?? []).filter((c) => c.status === "open").slice(0, BARE_25)
            .map((c) => ({ class_id: c.id, name: c.name, entry_fee: (c.entry_fee_cents + c.office_fee_cents) / 100 })),
        }));
      },
    }),
  };
  for (const [key, act] of Object.entries(AGENT_ACTIONS)) {
    out[key] = tool({
      description: `${act.describe}${act.risk === "confirm" ? " Needs the member's tap on Confirm before anything happens." : " Saves right away; the member gets an Undo button."}`,
      inputSchema: act.input as z.ZodTypeAny,
      execute: async (args: unknown) => {
        const r = await propose(key, args, conversationId());
        if (r.state === "done") { card(r.id, r.summary); return { done: r.summary, note: "Saved. Tell the member in one line; the card under the answer has Undo." }; }
        if (r.state === "waiting") { card(r.id, r.summary); return { waiting_for_member: r.summary, note: "Nothing has happened yet. Tell the member to check the card and tap Confirm." }; }
        return { not_done: r.message };
      },
    });
  }
  return out;
}
