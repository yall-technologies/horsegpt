import "server-only";
import { z } from "zod";
import { callName } from "@/lib/data/care";
import { enterClass, changeEntry, getEventPage } from "@/lib/data/events";
import { str, opt, horseFor, isErr, money } from "./kit";
import { define } from "./types";
import { entryCents } from "../../domain/entry-price";

const BARE_120 = 120;
export const enterShowAction = define({
  key: "enter_show", label: "Enter a show", area: "events", risk: "confirm", reach: "sends",
  describe: "Send an entry for one of the member's horses into a class at an event (it goes to the show office, so the member must confirm). Get event_slug and class_id from find_show first.",
  input: z.object({ event_slug: z.string().regex(/^[a-z0-9-]{3,90}$/), class_id: z.string().uuid(), horse: str(BARE_120), rider_name: opt(BARE_120), start_pref: z.enum(["early", "middle", "late", "none"]).optional(), notes: opt(500) }),
  preview: async (a) => {
    const { page } = await getEventPage(a.event_slug);
    if (!page) return { error: "That event wasn't found." };
    const c = page.classes.find((x) => x.id === a.class_id);
    if (!c) return { error: "That class isn't at this event." };
    if (c.status !== "open") return { error: `Entries aren't open for ${c.name} right now. Pick a class that is open, or check with the show office.` };
    const h = await horseFor(a.horse);
    if (isErr(h)) return h;
    const fee = entryCents(c);
    return `Enter ${h ? callName(h) : a.horse} in ${c.name} at ${page.event.name} (${page.event.starts_on})${fee ? `, ${money(fee)} entry` : ""}`;
  },
  run: async (a) => {
    const { page } = await getEventPage(a.event_slug);
    if (!page) return { ok: false, error: "That event wasn't found." };
    const c = page.classes.find((x) => x.id === a.class_id);
    if (!c) return { ok: false, error: "That class isn't at this event." };
    const h = await horseFor(a.horse);
    if (isErr(h)) return { ok: false, error: h.error };
    const r = await enterClass({ eventId: page.event.id, classId: c.id, animalId: h?.id ?? null, horseName: h ? null : a.horse, riderName: a.rider_name || null, startPref: a.start_pref ?? "none", notes: a.notes || null });
    if (!r.ok) return { ok: false, error: r.error };
    return { ok: true, summary: `Entered ${h ? callName(h) : a.horse} in ${c.name} at ${page.event.name}. The show office has it`, result: { table: "entries", id: r.id, slug: a.event_slug }, link: `/events/${a.event_slug}` };
  },
  undo: async (r) => { const x = await changeEntry(String(r.id), { status: "scratched" }); return x.ok ? { ok: true } : { ok: false, error: x.error }; },
});
