import "server-only";
import { randomUUID } from "node:crypto";
import { db, type Saved } from "@core/data/db";
import { slugify } from "@/lib/events-core";
import type { DraftFromFlyer } from "@features/uploads-documents";
import { err, eventFileUrl } from "./events-shared";
import { EVENT_COLS, type EventFull } from "./events-types";

// ---------- Flyer import: a draft event only the member sees ----------

export async function createDraftFromFlyer(d: DraftFromFlyer, flyerPath: string | null): Promise<Saved<{ id: string; slug: string }>> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const slug = slugify(d.name, randomUUID());
  const { data, error } = await sb.from("events").insert({
    name: d.name.length >= 2 ? d.name : "Event from flyer", slug, kind: d.kind, starts_on: d.startsOn, ends_on: d.endsOn, venue: d.venue, city: d.city,
    state: d.state, entries_close_at: d.entriesCloseAt, payment_link: d.paymentLink, contact: d.contact, about: d.about, flyer_path: flyerPath, status: "draft",
  }).select("id,slug").single();
  if (error || !data) return err(error, "createDraftFromFlyer", [[/HG_RATE_LIMIT/, "You've added all the events you can today. Try again tomorrow."]]);
  const ev = data as { id: string; slug: string };
  if (d.classes.length) {
    const { error: ce } = await sb.from("classes").insert(d.classes.map((c, n) => ({ event_id: ev.id, name: c.name, entry_fee_cents: c.feeCents, added_money_cents: c.addedCents, sort: (n + 1) * 10 })));
    if (ce) console.error("[events] flyer classes:", ce.message);
  }
  if (d.extras.length) {
    const { error: xe } = await sb.from("event_extras").insert(d.extras.map((x, n) => ({ event_id: ev.id, kind: x.kind, label: x.label, price_cents: x.priceCents, per_night: true, sort: (n + 1) * 10 })));
    if (xe) console.error("[events] flyer extras:", xe.message);
  }
  return { ok: true, id: ev };
}

export type DraftDetail = { event: EventFull; classes: { id: string; name: string; entry_fee_cents: number; added_money_cents: number }[]; flyerUrl: string | null };
export async function getDraft(id: string): Promise<DraftDetail | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { sb, userId } = await db();
  if (!userId) return null;
  const { data } = await sb.from("events").select(EVENT_COLS).eq("id", id).eq("owner_id", userId).maybeSingle();
  if (!data) return null;
  const cl = await sb.from("classes").select("id,name,entry_fee_cents,added_money_cents").eq("event_id", id).order("sort").limit(100);
  const event = data as EventFull;
  return {
    event, flyerUrl: await eventFileUrl(event.flyer_path),
    classes: ((cl.data ?? []) as DraftDetail["classes"]).map((c) => ({ ...c, entry_fee_cents: Number(c.entry_fee_cents), added_money_cents: Number(c.added_money_cents) })),
  };
}

export type DraftPatch = {
  name: string; kind: string; starts_on: string; ends_on: string | null; venue: string | null; city: string | null; state: string | null;
  entries_close_at: string | null; payment_link: string | null; contact: string | null; about: string | null;
};
export async function saveDraft(id: string, patch: DraftPatch, classes: { id: string | null; name: string; feeCents: number; addedCents: number; remove: boolean }[]): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("events").update(patch).eq("id", id).eq("owner_id", userId).select("id");
  if (error) return err(error, "saveDraft", [[/events_dates/, "The last day must be on or after the first day."]]);
  if (!data?.length) return { ok: false, error: "That draft wasn't found." };
  for (const [n, c] of classes.entries()) {
    const r = c.id
      ? c.remove ? await sb.from("classes").delete().eq("id", c.id).eq("event_id", id)
        : await sb.from("classes").update({ name: c.name, entry_fee_cents: c.feeCents, added_money_cents: c.addedCents }).eq("id", c.id).eq("event_id", id)
      : c.remove || !c.name ? { error: null }
        : await sb.from("classes").insert({ event_id: id, name: c.name, entry_fee_cents: c.feeCents, added_money_cents: c.addedCents, sort: (n + 1) * 10 });
    if (r.error) return err(r.error, "saveDraft classes");
  }
  return { ok: true, id };
}
export async function deleteDraft(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { error } = await sb.from("events").delete().eq("id", id).eq("owner_id", userId).eq("status", "draft");
  return error ? err(error, "deleteDraft") : { ok: true, id };
}
