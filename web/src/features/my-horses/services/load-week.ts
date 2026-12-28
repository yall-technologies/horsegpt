import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import { addDays, daysBetween } from "@/lib/care-dates";
import { getMyHorses, type MyHorse } from "@/lib/data/horses";
import { myDeadlines } from "@/lib/data/programs";
import { horsePage, ownRef } from "@/lib/horse-ref";
import { LIST } from "../config/limits";
import { groupWeek, type WeekItem } from "../domain/week";
import { loadBirthdays } from "./load-birthdays";
import { loadLives } from "./load-life";
import { loadNews } from "./load-news";

type Session = Awaited<ReturnType<typeof supabaseServer>>;
type Care = { id: string; animal_id: string; kind: string; title: string | null; occurred_on: string; next_due_on: string | null };
type Span = { since: string; today: string; until: string };

const care = (r: Care) => r.title ?? r.kind.replace(/_/g, " ");

/** Care done and care due. A blanket profile is stored as care but is not something that was done. */
async function careItems(sb: Session, ids: string[], { since, today, until }: Span) {
  const rows = () => sb.from("care_records").select("id,animal_id,kind,title,occurred_on,next_due_on").in("animal_id", ids).neq("kind", "blanket");
  const [done, due] = await Promise.all([
    loadRows<Care>(rows().gte("occurred_on", since).lte("occurred_on", today).order("occurred_on", { ascending: false }).limit(LIST.history)),
    loadRows<Care>(rows().gte("next_due_on", today).lte("next_due_on", until).order("next_due_on").limit(LIST.history)),
  ]);
  const item = (r: Care, id: string, words: string, at: string): WeekItem => ({ id, horseId: r.animal_id, parts: [words, care(r)], at, href: `/care/${r.animal_id}` });
  return {
    failed: done.state === "error" || due.state === "error",
    done: done.rows.map((r) => item(r, `done-${r.id}`, "Care done:", r.occurred_on)),
    due: due.rows.map((r) => item(r, `due-${r.id}`, "Care due:", r.next_due_on ?? today)),
  };
}

/** One count per horse. Only the number is shown; who they are stays on the horse's own audience screen. */
async function followItems(sb: Session, ids: string[], me: string, since: string) {
  const r = await loadRows<{ target_id: string; created_at: string }>(sb.from("follows").select("target_id,created_at").eq("target_kind", "animal")
    .in("target_id", ids).neq("follower", me).gte("created_at", since).order("created_at", { ascending: false }).limit(LIST.follows));
  return { failed: r.state === "error", rows: ids.flatMap((id): WeekItem[] => {
    const mine = r.rows.filter((f) => f.target_id === id);
    return mine[0] ? [{ id: `follow-${id}`, horseId: id, parts: ["New followers:", String(mine.length)], at: mine[0].created_at, href: `${horsePage(id)}/audience` }] : [];
  }) };
}

/** Read from the owner's notices: opening the notes themselves would mark them read before anyone saw them. */
async function noteItems(sb: Session, since: string) {
  const r = await loadRows<{ id: string; link: string | null; created_at: string }>(sb.from("notifications").select("id,link,created_at").eq("kind", "horse_tag_note")
    .gte("created_at", since).order("created_at", { ascending: false }).limit(LIST.notes));
  return { failed: r.state === "error", rows: r.rows.flatMap((n): WeekItem[] => {
    const horseId = ownRef(n.link?.split("/")[2] ?? "");
    return horseId && n.link ? [{ id: n.id, horseId, parts: ["Someone left a note from the tag"], at: n.created_at, href: n.link }] : [];
  }) };
}

/** The last and next `days` days for the horses I own or can edit. One read per source, however many horses. */
export async function loadWeek(me: string, today: string, days: number) {
  const sb = await supabaseServer();
  const [mine, tied] = await Promise.all([getMyHorses(), loadRows<string>(sb.rpc("my_tied_animal_ids", { p_min_level: 2 }))]);
  const canEdit = new Set(tied.rows);
  const horses = (mine.rows as (MyHorse & { my_role?: string | null })[]).filter((h) => h.my_role === "owner" || canEdit.has(h.id)).slice(0, LIST.owned);
  const listFailed = mine.state === "error" || tied.state === "error";
  if (!horses.length) return { horses: [], quiet: 0, failed: false, listFailed, count: 0, viewOnly: mine.rows.length > 0, first: null };
  const ids = horses.map((h) => h.id);
  const span = { since: addDays(today, -days), today, until: addDays(today, days) };
  const lives = await loadLives(ids);
  const past = (h: MyHorse) => h.sale_status === "sold" || lives.get(h.id)?.status === "died";
  const current = horses.filter((h) => !past(h));
  const [news, records, follows, notes, birthdays, deadlines] = await Promise.all([
    // The news lines carry a name, not an id, so the id is passed in as the name.
    loadNews(ids.map((id) => ({ id, name: id, barn_name: null })), today, days),
    careItems(sb, ids, span), followItems(sb, ids, me, span.since), noteItems(sb, span.since),
    loadBirthdays(current, today), myDeadlines(days),
  ]);
  const living = new Set(current.map((h) => h.id));
  const happened: WeekItem[] = [...news.rows.map((n) => ({ id: n.id, horseId: n.horse, parts: [n.words], at: n.at, href: n.href, urgent: n.urgent })), ...records.done, ...follows.rows, ...notes.rows];
  const coming: WeekItem[] = [
    ...records.due.filter((i) => living.has(i.horseId)),
    ...birthdays.filter((b) => daysBetween(today, b.day) <= days).map((b) => ({ id: `born-${b.id}`, horseId: b.id, parts: ["Birthday, turns", String(b.turns)], at: b.day, href: horsePage(b.id) })),
    ...(deadlines.ok ? deadlines.data : []).filter((d) => living.has(d.animal_id) && d.due_on <= span.until)
      .map((d) => ({ id: `deadline-${d.animal_id}-${d.program}-${d.deadline}`, horseId: d.animal_id, parts: ["Deadline:", `${d.program}: ${d.deadline}`], at: d.due_on, href: `${horsePage(d.animal_id)}/dna` })),
  ];
  return {
    ...groupWeek(horses.map((h) => ({ id: h.id, name: h.barn_name || h.name, past: past(h) })), happened, coming),
    failed: news.failed || records.failed || follows.failed || notes.failed || !deadlines.ok,
    listFailed, count: horses.length, viewOnly: false, first: current[0]?.id ?? null,
  };
}
