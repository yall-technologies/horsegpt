import "server-only";
import { z } from "zod";
import { tool, type ToolSet } from "@core/ai/sdk-types";
import { readLiveFlag } from "@core/policy/live-flag";
import type { supabaseServer } from "@core/supabase/server";
import { leftToPayAnswer, moneyCheckAnswer, payoutAnswer, pickByName, todayAnswer, upNextAnswer, type DueRow, type MoneyRow, type NextRow, type PlanRow, type TodayRow } from "../domain/ai-answers";

type Sb = Awaited<ReturnType<typeof supabaseServer>>;
type Cite = (label: string, href: string) => number;
type Klass = { id: string; name: string; status: string; payout_rule_id: string | null; payout_by: string };

const NAME_MAX = 120;
const words = z.string().max(NAME_MAX).optional();
const eventInput = z.object({ event: words.describe("Words from the event's name, if the member said one") });
const classInput = z.object({ event: words, class: words.describe("Words from the class name, if the member said one") });
const UNREAD = { error: "That couldn't be read. Only the people who run the event can see it." };
const NONE = { found: 0, note: "No current event that this member runs." };
const ask = (what: string, names: string[]) => ({ ask: `Ask which ${what}.`, choices: names });

/** Read-only lookups for people who run an event. They run as the signed-in member, so the database decides what they see. */
export async function producerTools(sb: Sb, cite: Cite): Promise<ToolSet> {
  if (!(await readLiveFlag("producer_ai_tools"))) return {};

  const read = async <T>(fn: string, args: Record<string, unknown> = {}) => {
    const { data, error } = await sb.rpc(fn, args);
    return error ? null : ((data ?? []) as T[]);
  };
  const screen = (event: TodayRow, label: string, tab: string) => cite(`${event.event_name}, ${label}`, `/producer/events/${event.event_id}?tab=${tab}`);
  async function event(typed?: string) {
    const rows = await read<TodayRow>("producer_today");
    if (!rows) return { stop: UNREAD };
    if (!rows.length) return { stop: NONE };
    const picked = pickByName(rows, (r) => r.event_name, typed);
    return "one" in picked ? { row: picked.one } : { stop: ask("event", picked.ask) };
  }
  async function klass(typedEvent?: string, typedClass?: string, preferRunning = false) {
    const e = await event(typedEvent);
    if (!e.row) return { stop: e.stop };
    const { data, error } = await sb.from("classes").select("id,name,status,payout_rule_id,payout_by").eq("event_id", e.row.event_id).order("sort");
    if (error) return { stop: UNREAD };
    const all = (data ?? []) as Klass[];
    if (!all.length) return { stop: { found: 0, note: "That event has no classes yet." } };
    const running = preferRunning && !typedClass ? all.filter((c) => c.status === "running") : [];
    const picked = pickByName(running.length ? running : all, (c) => c.name, typedClass);
    return "one" in picked ? { event: e.row, row: picked.one } : { stop: ask("class", picked.ask) };
  }

  return {
    producer_today: tool({
      description: "For someone who runs a show: what needs the office at their event today (entries, check-in, money taken, classes to draw or close). Read only.",
      inputSchema: eventInput,
      execute: async (i) => {
        const rows = await read<TodayRow>("producer_today");
        if (!rows) return UNREAD;
        if (!rows.length) return NONE;
        const picked = i.event ? pickByName(rows, (r) => r.event_name, i.event) : null;
        const shown = picked && "one" in picked ? [picked.one] : rows;
        const source = cite("Your events", "/producer");
        return { source, events: shown.map(todayAnswer) };
      },
    }),
    producer_class_payout: tool({
      description: "For someone who runs a show: what one class pays right now, in dollars for each division and place, with the name and source of the payout rule. Read only.",
      inputSchema: classInput,
      execute: async (i) => {
        const c = await klass(i.event, i.class);
        if (!c.row) return c.stop;
        const [plan, rule] = await Promise.all([
          read<PlanRow>("class_payout_plan", { p_class: c.row.id }),
          c.row.payout_rule_id
            ? sb.from("payout_rules").select("name,source_url").eq("id", c.row.payout_rule_id).maybeSingle()
            : sb.from("payout_rules").select("name,source_url").eq("key", "house").maybeSingle(),
        ]);
        if (!plan) return UNREAD;
        const used = rule.data as { name: string; source_url: string | null } | null;
        return {
          ...payoutAnswer(c.row.name, used?.name ?? "Standard split", c.row.payout_by === "rule", plan),
          source: screen(c.event, c.row.name, "classes"),
          ...(used?.source_url ? { rule_source: cite(used.name, used.source_url) } : {}),
        };
      },
    }),
    producer_up_next: tool({
      description: "For someone working a show: who is up next in a class, from the draw (riders who have not run yet). Read only.",
      inputSchema: classInput,
      execute: async (i) => {
        const c = await klass(i.event, i.class, true);
        if (!c.row) return c.stop;
        const rows = await read<NextRow>("announcer_list", { p_class: c.row.id });
        if (!rows) return UNREAD;
        return { ...upNextAnswer(c.row.name, rows), source: cite(`${c.row.name}, announcer screen`, `/producer/events/${c.event.event_id}/announcer/${c.row.id}`) };
      },
    }),
    producer_left_to_pay: tool({
      description: "For someone who runs a show: how much prize money is left to hand over and how many amounts have no name. Read only; pays nobody.",
      inputSchema: eventInput,
      execute: async (i) => {
        const e = await event(i.event);
        if (!e.row) return e.stop;
        const rows = await read<DueRow>("payouts_due", { p_event: e.row.event_id });
        return rows ? { event: e.row.event_name, ...leftToPayAnswer(rows), source: screen(e.row, "money", "money") } : UNREAD;
      },
    }),
    producer_money_check: tool({
      description: "For someone who runs a show: does the event's money add up, and what is still open (purses, fees to collect, prize money, uncashed checks). Read only.",
      inputSchema: eventInput,
      execute: async (i) => {
        const e = await event(i.event);
        if (!e.row) return e.stop;
        const rows = await read<MoneyRow>("event_settlement", { p_event: e.row.event_id });
        return rows ? { event: e.row.event_name, ...moneyCheckAnswer(rows), source: screen(e.row, "report", "report") } : UNREAD;
      },
    }),
  };
}
