import "server-only";
import { db } from "@core/data/db";
import { liveNumbers } from "@core/policy/live";
import { readLiveFlag } from "@core/policy/live-flag";
import { supabaseService } from "@core/supabase/service";
import { listHaulPosts } from "@/lib/data/travel";
import { horseRuleWords } from "../domain/entry-lines";
import { readRows } from "./call";
import { friendsGoing, type Friend } from "./friends";

// The parts of an event page that came after the first build. The first page data stays in lib/data/events.
export type ClassRules = { id: string; entry_limit: number | null; min_age: number | null; max_age: number | null; needs_membership: string | null; team_event: boolean;
  registered_only: boolean; registry: string | null; min_horse_age: number | null; max_horse_age: number | null; words: string[];
};
export type Spot = { class_id: string; entry_limit: number; spots_left: number; waiting: number; my_wait_id: string | null; my_place: number | null; my_offer_until: string | null; my_animal: string | null; my_horse: string | null };
export type Partner = { id: string; entry_id: string; name: string; class_name: string; team_role: string | null; status: "asked" | "yes" | "no"; to_me: boolean };
export type Question = { id: string; body: string; asked_name: string; mine: boolean; answer: string | null; answered_name: string | null; from_office: boolean; can_answer: boolean; can_drop: boolean; created_at: string };
export type Edit = { id: string; event_id: string; event_name: string; event_slug: string; field: string; value: string; note: string | null; now_value: string | null; votes: number; mine: boolean; voted: boolean; can_decide: boolean; created_at: string };
export type Owed = { total_cents: number; paid_cents: number; payments: number };
type Facts = {
  source_key: string | null; source_url: string | null; source_seen_at: string | null; producer_name: string | null; address: string | null; enter_how: string | null;
  facts: [string, string][] | null; entry_terms: string | null; venue_id: string | null; event_venues: { slug: string; name: string } | null; cover: string | null; ground: string | null;
};
const FACTS = "source_key,source_url,source_seen_at,producer_name,address,enter_how,facts,entry_terms,venue_id,event_venues(slug,name),cover,ground";

export async function eventMore(id: string, today: string) {
  const { sb, userId } = await db();
  const [saved, tickets, ev, rules, spots, partners, friends, going, office, rides, owed, rsvp, outside, numbers, questionsOn, editsOn, waitOn, namesOn, payOn] = await Promise.all([
    sb.from("event_saves").select("event_id").eq("event_id", id).eq("user_id", userId ?? "").maybeSingle(), sb.from("event_ticket_types").select("id").eq("event_id", id).limit(1),
    sb.from("events").select(FACTS).eq("id", id).maybeSingle(),
    sb.from("classes").select("id,entry_limit,min_age,max_age,needs_membership,team_event,registered_only,registry,min_horse_age,max_horse_age").eq("event_id", id).is("revoked_at", null),
    readRows<Spot>("event_spots", { p_event: id }), readRows<Partner>("partner_asks", { p_event: id }), friendsGoing([id]),
    sb.rpc("event_going_count", { p_event: id }), sb.rpc("event_has_office", { p_event: id }),
    listHaulPosts({ event: id, onOrAfter: today }),
    readRows<Owed>("my_event_owed", { p_event: id }),
    sb.from("event_rsvps").select("show_name").eq("event_id", id).eq("user_id", userId ?? "").maybeSingle(),
    sb.from("outside_entries").select("id,class_name,horse_name,status").eq("event_id", id).eq("user_id", userId ?? ""),
    liveNumbers(["event_run_seconds", "event_up_next_riders", "events_quiet_days", "event_pay_parts_max", "event_enter_many_max", "events_here_meters", "event_card_fee_percent", "event_card_fee_cents"]),
    readLiveFlag("event_questions"), readLiveFlag("event_member_edits"), readLiveFlag("event_waitlist"), readLiveFlag("event_going_names"), readLiveFlag("event_card_pay"),
  ]);
  const facts = (ev.data as unknown as Facts | null) ?? null;
  const [questions, edits, source] = await Promise.all([
    questionsOn ? readRows<Question>("event_questions_list", { p_event: id }) : { rows: [], failed: false },
    editsOn ? readRows<Edit>("event_edits_open", { p_event: id }) : { rows: [], failed: false },
    facts?.source_key ? sourceOf(facts.source_key) : null,
  ]);
  const o = owed.rows[0];
  return {
    saved: Boolean(saved.data), tickets: Boolean(tickets.data?.length), facts, source, numbers, going: Number(going.data ?? 0), hasOffice: office.data === true, friends: (friends.get(id) ?? []) as Friend[],
    rules: new Map(((rules.data ?? []) as Omit<ClassRules, "words">[]).map((r) => [r.id, { ...r, words: horseRuleWords({ registeredOnly: r.registered_only, registry: r.registry, minHorseAge: r.min_horse_age, maxHorseAge: r.max_horse_age }) }])), spots: new Map(spots.rows.map((s) => [s.class_id, s])), partners: partners.rows,
    rides: rides.rows, owed: o ? { total_cents: Number(o.total_cents), paid_cents: Number(o.paid_cents), payments: o.payments } : null,
    showName: (rsvp.data as { show_name: boolean } | null)?.show_name ?? true, outside: (outside.data ?? []) as { id: string; class_name: string | null; horse_name: string | null; status: string }[],
    questions: questions.rows, edits: edits.rows, on: { questions: questionsOn, edits: editsOn, wait: waitOn, names: namesOn, pay: payOn },
    failed: Boolean(ev.error) || spots.failed || questions.failed || edits.failed,
  };
}
export type EventMore = Awaited<ReturnType<typeof eventMore>>;

/** The site an event was listed by. Members can't read the sources table, only the name shown with the event. */
async function sourceOf(key: string): Promise<{ name: string; site: string | null } | null> {
  const svc = supabaseService();
  if (!svc) return null;
  const { data } = await svc.from("event_sources").select("name,site").eq("key", key).maybeSingle();
  return data as { name: string; site: string | null } | null;
}
/** What the class rules look at on the member's horses: papers and the year each was born. */
export async function horseFacts(ids: string[]): Promise<Map<string, { registered: boolean; foalYear: number | null }>> {
  if (!ids.length) return new Map();
  const { sb } = await db();
  const { data } = await sb.from("animals").select("id,registered,registry_ref,foal_year,foaled_on").in("id", ids);
  const rows = (data ?? []) as { id: string; registered: boolean; registry_ref: string | null; foal_year: number | null; foaled_on: string | null }[];
  return new Map(rows.map((h) => [h.id, { registered: h.registered || Boolean(h.registry_ref?.trim()), foalYear: h.foal_year ?? (h.foaled_on ? new Date(h.foaled_on).getUTCFullYear() : null) }]));
}
/** Names a parent can pick as the rider: their child riders and linked teens. Any other name can still be typed. */
export async function familyRiders(): Promise<string[]> {
  const { sb } = await db();
  const [kids, teens] = await Promise.all([sb.rpc("my_children"), sb.rpc("guardian_my_teens")]);
  return [...((kids.data ?? []) as { first_name: string; last_name: string }[]).map((k) => `${k.first_name} ${k.last_name}`.trim()),
    ...((teens.data ?? []) as { display_name: string }[]).map((t) => t.display_name)];
}
export const invitePeople = async (event: string) => (await readRows<{ user_id: string; name: string; invited: boolean; going: boolean }>("event_people", { p_event: event })).rows;
export async function movedTo(slug: string): Promise<string | null> {
  const { sb } = await db();
  const { data } = await sb.rpc("event_moved_to", { p_slug: slug });
  return typeof data === "string" && data ? data : null;
}
