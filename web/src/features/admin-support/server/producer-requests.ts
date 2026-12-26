import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";

type App = { id: string; user_id: string; org_name: string; website: string | null; about: string | null; created_at: string };
type Claim = { id: string; event_id: string; claimer: string; role: string; proof_link: string | null; note: string | null; created_at: string };
type Card = { display_name: string; member_no: number };
export type ProducerRequest = { id: string; kind: "producer" | "event"; title: string; href: string | null; who: string; memberNo: number | null; link: string | null; note: string | null; at: string };

/** Members asking to run events, and members saying an event is theirs, oldest first. The database shows these to admins only. */
export async function listProducerRequests(): Promise<Loaded<ProducerRequest>> {
  const sb = await supabaseServer();
  const [apps, claims] = await Promise.all([
    loadRows<App>(sb.from("producer_applications").select("id, user_id, org_name, website, about, created_at").eq("status", "pending").order("created_at")),
    loadRows<Claim>(sb.from("event_claims").select("id, event_id, claimer, role, proof_link, note, created_at").eq("status", "pending").order("created_at")),
  ]);
  const people = [...new Set([...apps.rows.map((a) => a.user_id), ...claims.rows.map((c) => c.claimer)])];
  const [events, cards] = await Promise.all([
    claims.rows.length ? loadRows<{ id: string; name: string }>(sb.from("events").select("id, name").in("id", claims.rows.map((c) => c.event_id))) : { rows: [] },
    Promise.all(people.map(async (id) => [id, (await loadRows<Card>(sb.rpc("member_card", { p_user: id }))).rows[0]] as const)),
  ]);
  const card = new Map(cards);
  const person = (id: string) => ({ who: card.get(id)?.display_name ?? "A member", memberNo: card.get(id)?.member_no ?? null });
  const rows: ProducerRequest[] = [
    ...apps.rows.map((a) => ({ id: a.id, kind: "producer" as const, title: a.org_name, href: null, ...person(a.user_id), link: a.website, note: a.about, at: a.created_at })),
    ...claims.rows.map((c) => ({ id: c.id, kind: "event" as const, title: events.rows.find((e) => e.id === c.event_id)?.name ?? "An event", href: `/events/${c.event_id}`,
      ...person(c.claimer), link: c.proof_link, note: c.note, at: c.created_at })),
  ];
  return { state: apps.state === "ok" ? claims.state : apps.state, rows: rows.sort((a, b) => a.at.localeCompare(b.at)) };
}
