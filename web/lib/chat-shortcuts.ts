import "server-only";
import { tool, type ToolSet } from "ai";
import { z } from "zod";
import type { supabaseServer } from "@/lib/supabase/server";
import { findEvents, findPrograms } from "@/lib/data/results-read";
import { ASSOCIATIONS } from "@/lib/rules/associations";
import { PATTERNS } from "@/lib/rules/patterns";
import { clock, dateRange, money, when } from "@/lib/events-core";
import {
  bestMatch, drawSentence, entryHref, followHref, matchScore, monthRange, nominationHref, patternBookHref, patternHref, patternTarget, rankMatches,
  shiftHref, tokens, weekdayIn, weekdayIndex,
} from "@/lib/chat-shortcuts-core";
import { safeTz } from "@/lib/care-dates";

type Sb = Awaited<ReturnType<typeof supabaseServer>>;
type Action = { label: string; href: string };

type EventRow = { id: string; slug: string; name: string; starts_on: string; ends_on: string | null; venue: string | null; city: string | null; state: string | null; status: string; entries_close_at: string | null };
type ClassRow = { id: string; name: string; entry_fee_cents: number; office_fee_cents: number; status: string; starts_at: string | null; show_on_horsegpt: boolean };
type HorseRow = { id: string; name: string; barn_name: string | null };

const NOTE_NOT_FOUND = "No event by that name. Ask the member for the show's name or town.";
const clip = (s: string) => s.replace(/[%_\\,()]/g, " ").trim().slice(0, 80);

// Find one event the member can see, from the words they typed (name, venue or town). Returns the best few.
async function eventsNamed(sb: Sb, typed: string): Promise<EventRow[]> {
  const run = async (q: string) => {
    const { data } = await sb.rpc("event_search", { p_q: q, p_from: null, p_to: null, p_state: null, p_lat: null, p_lng: null, p_radius_km: null, p_kind: null, p_limit: 30 });
    return (data ?? []) as EventRow[];
  };
  const text = (e: EventRow) => [e.name, e.venue, e.city, e.state].filter(Boolean).join(" ");
  let rows = await run(clip(typed));
  if (!rows.length) {
    // Typed words may be in a different order than the name: search on the longest words and rank by how many match.
    const words = [...new Set(tokens(typed))].sort((a, b) => b.length - a.length).slice(0, 3).filter((w) => w.length >= 3);
    const seen = new Map<string, EventRow>();
    for (const w of words) for (const r of await run(w)) seen.set(r.id, r);
    rows = [...seen.values()];
  }
  const ranked = rankMatches(typed, rows, text, 0.5);
  const upcomingFirst = (list: EventRow[]) => {
    const today = new Date().toISOString().slice(0, 10);
    return [...list].sort((a, b) => Number((b.ends_on ?? b.starts_on) >= today) - Number((a.ends_on ?? a.starts_on) >= today) || a.starts_on.localeCompare(b.starts_on));
  };
  return upcomingFirst(ranked).slice(0, 5);
}

const brief = (e: EventRow) => ({ name: e.name, dates: dateRange(e.starts_on, e.ends_on), place: [e.city, e.state].filter(Boolean).join(", ") || null });

async function loadClasses(sb: Sb, eventId: string): Promise<ClassRow[]> {
  const { data } = await sb.from("classes").select("id,name,entry_fee_cents,office_fee_cents,status,starts_at,show_on_horsegpt").eq("event_id", eventId).is("revoked_at", null).order("sort").limit(300);
  return ((data ?? []) as ClassRow[]).map((c) => ({ ...c, entry_fee_cents: Number(c.entry_fee_cents), office_fee_cents: Number(c.office_fee_cents) }));
}
async function loadHorses(sb: Sb): Promise<HorseRow[]> {
  const { data } = await sb.rpc("my_horses");
  return ((data ?? []) as HorseRow[]).map((h) => ({ id: h.id, name: h.name, barn_name: h.barn_name }));
}
const push = (actions: Action[], a: Action) => { if (!actions.some((x) => x.href === a.href)) actions.push(a); };
const nobodyYet = { error: "The member is not signed in." };

export function shortcutTools(sb: Sb, actions: Action[]): ToolSet {
  return {
    find_events: tool({
      description: "Find events: upcoming shows, rodeos, races and jackpots in HorseGPT (member and producer events) plus past published results. Use for 'find barrel races near <town> in <month>'. Offers a button for each event. Town and state narrow it; month is 1 to 12.",
      inputSchema: z.object({
        place: z.string().max(80).optional().describe("Town, venue or event name words"),
        state: z.string().length(2).optional().describe("Two-letter state"),
        month: z.number().int().min(1).max(12).optional(),
        year: z.number().int().min(2000).max(2100).optional(),
        discipline: z.enum(["barrel_racing", "reining", "cutting", "roping", "rodeo", "other"]).optional(),
      }),
      execute: async ({ place, state, month, year, discipline }) => {
        const range = month ? monthRange(month, year) : null;
        const { data, error } = await sb.rpc("event_search", {
          p_q: place ? clip(place) : null, p_from: range?.from ?? null, p_to: range?.to ?? null, p_state: state?.toUpperCase() ?? null,
          p_lat: null, p_lng: null, p_radius_km: null, p_kind: null, p_limit: 12,
        });
        const upcoming = error ? [] : ((data ?? []) as EventRow[]);
        const past = await findEvents({ q: place ? clip(place) : "", discipline: discipline === "barrel_racing" || discipline === "reining" ? discipline : null, year: range ? Number(range.from.slice(0, 4)) : year ?? null, state: state?.toUpperCase() ?? null, limit: 6 });
        for (const e of upcoming.slice(0, 3)) push(actions, { label: e.name, href: `/events/${e.slug}` });
        const pastRows = past.ok ? past.data : [];
        for (const p of pastRows.slice(0, 2)) push(actions, { label: `${p.name} (results)`, href: `/results/event/${p.src}/${encodeURIComponent(p.ref)}` });
        return {
          upcoming_in_horsegpt: upcoming.map((e) => ({ ...brief(e), status: e.status })),
          past_published_results: pastRows.map((p) => ({ name: p.name, dates: dateRange(p.start_date, p.end_date), place: [p.city, p.state].filter(Boolean).join(", ") || null, discipline: p.discipline })),
          note: !upcoming.length && !pastRows.length ? "Nothing found. The finder searches town, venue and event names; try a nearby town or a wider month." : "Buttons for the first events are shown. Say distances are not measured: only town names are matched.",
          results_problem: past.ok ? undefined : "Past results could not be read right now.",
        };
      },
    }),

    prepare_entry: tool({
      description: "Get an entry ready. Use for 'enter my mare in the open 4D at <show>'. Finds the event, the class and the member's horse, then shows a button that opens the entry form already filled in. The member taps Send entry on that screen; nothing is sent from chat.",
      inputSchema: z.object({
        event: z.string().min(2).max(120).describe("Show name, venue or town"),
        class_name: z.string().max(80).optional().describe("For example 'open 4D'"),
        horse: z.string().max(80).optional().describe("The horse's name if the member said it"),
      }),
      execute: async ({ event, class_name, horse }) => {
        const evs = await eventsNamed(sb, event);
        if (!evs.length) return { found: 0, note: NOTE_NOT_FOUND };
        if (evs.length > 1 && matchScore(event, evs[0].name) === matchScore(event, evs[1].name)) {
          return { found: evs.length, note: "Several events match. Ask which one.", events: evs.map(brief) };
        }
        const ev = evs[0];
        const [classes, horses] = await Promise.all([loadClasses(sb, ev.id), loadHorses(sb)]);
        const open = classes.filter((c) => c.status === "open");
        const entriesOpen = (ev.status === "published" || ev.status === "live") && !(ev.entries_close_at && new Date(ev.entries_close_at) < new Date());
        const page = `/events/${ev.slug}#enter`;
        if (!entriesOpen || !open.length) {
          push(actions, { label: `Open ${ev.name}`, href: `/events/${ev.slug}` });
          return { event: brief(ev), entries_open: false, note: ev.entries_close_at && new Date(ev.entries_close_at) < new Date() ? "Entries have closed. The show office decides on late entries." : "This event is not taking entries right now." };
        }
        const cls = class_name ? bestMatch(class_name, open, (c) => c.name) : open.length === 1 ? open[0] : null;
        const mare = horse ? bestMatch(horse, horses, (h) => `${h.name} ${h.barn_name ?? ""}`, 0.5) : horses.length === 1 ? horses[0] : null;
        const label = cls && mare ? `Enter ${mare.barn_name ?? mare.name} in ${cls.name} (${money(cls.entry_fee_cents)})`
          : cls ? `Enter in ${cls.name} (${money(cls.entry_fee_cents)})` : `Open the entry form for ${ev.name}`;
        push(actions, { label, href: cls || mare ? entryHref({ slug: ev.slug, classId: cls?.id, animalId: mare?.id }) : page });
        return {
          event: brief(ev), entries_open: true,
          class: cls ? { name: cls.name, fee: money(cls.entry_fee_cents), office_fee: cls.office_fee_cents ? money(cls.office_fee_cents) : null } : null,
          horse: mare ? mare.name : null,
          open_classes: cls ? undefined : open.slice(0, 12).map((c) => `${c.name} (${money(c.entry_fee_cents)})`),
          your_horses: mare ? undefined : horses.slice(0, 10).map((h) => h.name),
          note: [!cls && "Class not matched: list the open classes and ask which.", !mare && (horses.length ? "Horse not matched: ask which of the member's horses." : "The member has no horses on HorseGPT; the form lets them type a horse's name."),
            "The button opens the filled-in form. Tell the member to tap Send entry there; nothing was sent."].filter(Boolean).join(" "),
        };
      },
    }),

    my_draw: tool({
      description: "Answer 'what's the order of go' or 'when do I go' from the live draw of an event. Says where the member's run falls in the class and, when the office stored ride times, about how long until then. Shows a button that follows them on the live board.",
      inputSchema: z.object({
        event: z.string().min(2).max(120),
        class_name: z.string().max(80).optional().describe("For example 'open 1D'"),
      }),
      execute: async ({ event, class_name }) => {
        const evs = await eventsNamed(sb, event);
        if (!evs.length) return { found: 0, note: NOTE_NOT_FOUND };
        const ev = evs[0];
        const { data: au } = await sb.auth.getUser();
        const uid = au.user?.id;
        if (!uid) return nobodyYet;
        const classes = (await loadClasses(sb, ev.id)).filter((c) => ["drawn", "running", "results_in", "final"].includes(c.status));
        const asked = class_name ? classes.filter((c) => matchScore(class_name, c.name) >= 0.6) : classes;
        const live = `/events/${ev.slug}#live`;
        if (!classes.length) {
          push(actions, { label: "Open the show", href: `/events/${ev.slug}` });
          return { event: brief(ev), drawn: false, note: "No class has a posted draw yet. It shows on the event page as soon as the office draws." };
        }
        const { data: mine } = await sb.from("entries").select("class_id,draw_position,rider_name,horse_name").eq("entrant_id", uid).eq("event_id", ev.id)
          .in("class_id", asked.map((c) => c.id)).not("draw_position", "is", null).not("status", "in", "(scratched,cancelled)");
        const mineRows = (mine ?? []) as { class_id: string; draw_position: number; rider_name: string | null; horse_name: string | null }[];
        if (!mineRows.length) {
          push(actions, { label: "See the order of go", href: live });
          return { event: brief(ev), drawn: true, you_are_drawn: false, drawn_classes: classes.map((c) => c.name), note: "The member has no drawn entry in " + (class_name ? `a class like "${class_name}"` : "these classes") + ". Point them to the live page for the full order of go." };
        }
        const answers = [];
        for (const m of mineRows.slice(0, 4)) {
          const c = classes.find((x) => x.id === m.class_id)!;
          const { data: draw } = await sb.rpc("event_draw_list", { p_class: c.id });
          const rows = (draw ?? []) as { draw_position: number; ride_at: string | null }[];
          const row = rows.find((r) => r.draw_position === m.draw_position);
          answers.push({ class: c.name, horse: m.horse_name, say: drawSentence({ position: m.draw_position, total: rows.length || m.draw_position, rideAt: row?.ride_at ?? null, className: c.name }) });
        }
        const follow = mineRows[0].rider_name ?? mineRows[0].horse_name ?? "";
        push(actions, { label: "Follow my run live", href: follow ? followHref(ev.slug, follow) : live });
        return { event: brief(ev), drawn: true, you_are_drawn: true, answers, note: "Say the 'say' sentence as written. Do not add times that are not in it." };
      },
    }),

    open_shifts: tool({
      description: "List open volunteer shifts at an event, for 'sign me up to volunteer Saturday at <show>'. Shows a button per shift that opens the volunteer list with that shift highlighted; the member taps Take shift there.",
      inputSchema: z.object({
        event: z.string().min(2).max(120),
        day: z.string().max(20).optional().describe("Weekday the member named, like Saturday"),
      }),
      execute: async ({ event, day }) => {
        const evs = await eventsNamed(sb, event);
        if (!evs.length) return { found: 0, note: NOTE_NOT_FOUND };
        const ev = evs[0];
        const { data: tzRow } = await sb.from("events").select("timezone").eq("id", ev.id).maybeSingle();
        const tz = safeTz((tzRow as { timezone: string | null } | null)?.timezone ?? "UTC");
        const { data } = await sb.from("volunteer_shifts").select("id,role,starts_at,ends_at,note").eq("event_id", ev.id).is("volunteer_id", null).eq("status", "open").order("starts_at").limit(60);
        const dow = weekdayIndex(day);
        const all = (data ?? []) as { id: string; role: string; starts_at: string; ends_at: string; note: string | null }[];
        const shifts = (dow == null ? all : all.filter((s) => weekdayIn(s.starts_at, tz) === dow)).slice(0, 6);
        if (!shifts.length) {
          push(actions, { label: "Open the volunteer list", href: `/events/${ev.slug}#volunteer` });
          return { event: brief(ev), open_shifts: [], note: all.length ? `No open shifts on ${day}. ${all.length} open on other days.` : "No open shifts. They may all be taken or not posted yet." };
        }
        for (const s of shifts.slice(0, 3)) push(actions, { label: `Take ${s.role}, ${when(s.starts_at, tz)}`, href: shiftHref(ev.slug, s.id) });
        return { event: brief(ev), open_shifts: shifts.map((s) => ({ role: s.role, when: `${when(s.starts_at, tz)} to ${clock(s.ends_at, tz)}`, note: s.note })), note: "Buttons open the list with the shift marked. The member taps Take shift there; nothing is signed up from chat." };
      },
    }),

    prepare_nomination: tool({
      description: "Get a nomination ready for an incentive, futurity or stallion program: 'nominate <horse> for <program>'. Finds the program and the member's horse and shows a button that opens the nomination form with the horse chosen. The member taps Save nomination there.",
      inputSchema: z.object({ program: z.string().min(2).max(100), horse: z.string().max(80).optional() }),
      execute: async ({ program, horse }) => {
        const found = await findPrograms(clip(program));
        if (!found.ok) return { error: found.error };
        const list = found.data.length ? found.data : [];
        const prog = bestMatch(program, list, (p) => p.name, 0.5) ?? (list.length === 1 ? list[0] : null);
        if (!prog) return list.length ? { found: list.length, note: "Several programs match. Ask which.", programs: list.slice(0, 8).map((p) => p.name) } : { found: 0, note: "No program by that name in the program list." };
        const horses = await loadHorses(sb);
        const mine = horse ? bestMatch(horse, horses, (h) => `${h.name} ${h.barn_name ?? ""}`, 0.5) : horses.length === 1 ? horses[0] : null;
        push(actions, { label: mine ? `Nominate ${mine.name} to ${prog.name}` : `Open ${prog.name}`, href: nominationHref(prog.slug, mine?.id) });
        return {
          program: prog.name, horse: mine?.name ?? null,
          your_horses: mine ? undefined : horses.slice(0, 10).map((h) => h.name),
          note: [!mine && (horses.length ? "Horse not matched: ask which of the member's horses." : "The member has no horses on HorseGPT yet; the page tells them to add one."),
            "The button opens the nomination form with the horse chosen. Tell the member to tap Save nomination there. Entry fees are paid to the program, not in HorseGPT."].filter(Boolean).join(" "),
        };
      },
    }),

    find_pattern: tool({
      description: "Open a show pattern: 'show me NRHA pattern 1', 'barrel pattern'. HorseGPT draws speed patterns (barrels, poles, keyhole, stake, goat). Reining and other association patterns are in the official pattern books, which the button points to.",
      inputSchema: z.object({ query: z.string().min(2).max(80) }),
      execute: async ({ query }) => {
        const t = patternTarget(query, PATTERNS, ASSOCIATIONS.filter((a) => a.patterns?.length).map((a) => ({ key: a.key, short: a.short, name: a.name, sports: a.sports })));
        if (!t) {
          push(actions, { label: "Show patterns and practice", href: "/rules/patterns" });
          return { found: 0, note: "No pattern by that name. The patterns page lists what is drawn in the app and the official pattern books." };
        }
        if (t.kind === "pattern") {
          push(actions, { label: t.name, href: patternHref(t.key) });
          return { pattern: t.name, note: "Opens the drawn pattern with measurements and practice mode. Shows may shorten a pattern; the show's rulebook wins." };
        }
        push(actions, { label: `${t.short} official pattern book`, href: patternBookHref(t.key) });
        return { book: `${t.short} official pattern book`, pattern_number: t.number, note: `${t.short}${t.number ? ` pattern ${t.number}` : " patterns"} are in the association's own pattern book, which the button points to. HorseGPT does not redraw them.` };
      },
    }),
  };
}

export const SHORTCUT_PROMPT = `Shortcuts: when the member wants to DO something at an event or program, call the matching tool, then say in one or two plain sentences what the button does. Never say you entered, signed up or nominated anyone: the member confirms by tapping the button and then the send button on the screen it opens.
- "Enter my horse in <class> at <show>": prepare_entry.
- "What's the order of go" / "when do I go": my_draw. Say its 'say' sentence as written.
- "Find barrel races near <town> in <month>": find_events (also call it for rodeos, jackpots, futurities). List the events by name, date and town.
- "Sign me up to volunteer at <show>": open_shifts.
- "Nominate <horse> for <program>": prepare_nomination.
- "Show me <association> pattern <n>" or a barrel/pole/keyhole pattern: find_pattern.
If a tool says the event, class or horse was not matched, ask the member which one instead of guessing.`;
