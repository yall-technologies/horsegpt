import "server-only";
import { decodeToken } from "@/lib/quick-log-undo";
import { zonedToUtc, todayIn } from "@/lib/care-dates";
import { parseQuickLog, type CareDraft, type Draft, type FeedDraft, type QClient, type QContext, type QHorse, type QuickResult } from "@/lib/quick-log";
import type { AreaSlug } from "@/lib/areas";
import { healthLists } from "@features/horse-health/server";
import { getTz } from "@core/config/tz";
import { addFeedItem, deleteRow, ensurePlan } from "./barn";
import { barnTeam } from "./barn-team";
import { addCalendarItem } from "./calendar";
import { LOOK_AT_PAPER, READS_POSITIVE, savedWarning } from "../coggins-saved";
import { addCareRecord, callName, getMyBarn, listHorses } from "./care";
import { db, savedError, type Saved } from "@core/data/db";
import { addReading, deleteReading } from "./health";
import { addExpense, deleteExpense } from "./money";
import { addLog, deleteLog } from "./ride";
import { randomUUID } from "node:crypto";

// Quick log: loads who the member can name (horses, clients), parses the sentence, and saves a confirmed draft through the data functions
// that already exist (no database change). Every save returns an "undo" note that removes exactly what was just made.
const HOURS_IN_DAY = 24;
export type QuickCtx = QContext & { tz: string; barnId: string | null };

export async function quickContext(): Promise<QuickCtx> {
  const tz = await getTz();
  const [horses, barn, { vitals: ranges }] = await Promise.all([listHorses(), getMyBarn(), healthLists()]);
  const clients: QClient[] = [];
  if (barn) {
    const team = await barnTeam(barn.id);
    for (const m of team.rows) if (m.role === "client" && m.user_id) clients.push({ id: m.user_id, name: m.display_name });
  }
  const hs: QHorse[] = horses.rows.map((h) => ({ id: h.id, name: h.name, callName: callName(h) }));
  return { horses: hs, clients, today: todayIn(tz), tz, ranges, barnId: barn?.id ?? null };
}

/** Parse for the screen. On a horse's own page a sentence with no name means that horse. */
export async function parseFor(q: string, horseId?: string | null): Promise<{ ctx: QuickCtx; result: QuickResult }> {
  const ctx = await quickContext();
  let result = parseQuickLog(q, ctx);
  if (!result.ok && result.reason === "no_horse" && horseId) {
    const h = ctx.horses.find((x) => x.id === horseId);
    if (h) {
      result = parseQuickLog(q, { ...ctx, horses: [h] });
      // On a horse's own page the horse is implied: say that, not "your only horse".
      if (result.ok) result = { ...result, notes: result.notes.map((n) => (/because it is your only horse/.test(n) ? `Logged for ${h.callName ?? h.name}, the horse whose page you're on.` : n)) };
    }
  }
  return { ctx, result };
}

export type SavedDraft = { ok: true; message: string; undo: string; link?: { href: string; label: string }; shareUrl?: string; warn?: true; lines?: string[] } | { ok: false; error: string };
const token = (k: string, ids: string[]) => JSON.stringify({ k, ids });
const fail = (r: { ok: false; error: string }): SavedDraft => ({ ok: false, error: r.error });

export async function saveDraft(d: Draft, ctx: QuickCtx, origin: { shareUrl: (t: string) => string } | null): Promise<SavedDraft> {
  switch (d.type) {
    case "vitals": {
      const r = await addReading(d.horseId, d.date, d.details);
      if (!r.ok) return fail(r);
      return { ok: true, message: `Saved vitals for ${d.horseName}.`, undo: token("reading", [r.id]), link: { href: `/health`, label: "Open vitals" } };
    }
    case "care": return saveCare(d);
    case "feed": return saveFeed(d);
    case "reminder": {
      const r = await addCalendarItem({
        animalId: d.horseId, area: d.area as AreaSlug, kind: "reminder", title: d.title, startsAt: zonedToUtc(d.date, d.time, ctx.tz), allDay: !d.time, repeatRule: d.repeat,
      });
      if (!r.ok) return fail(r);
      return { ok: true, message: `Reminder set: ${d.title}.`, undo: token("event", [r.id]), link: { href: "/calendar", label: "Open calendar" } };
    }
    case "expense": {
      const r = await addExpense({ date: d.date, kind: d.kind as never, cents: d.cents, vendor: d.vendor, notes: null, horses: d.horses.map((h) => ({ id: h.id, cents: h.cents })) });
      if (!r.ok) return fail(r);
      return { ok: true, message: "Expense saved.", undo: token("expense", [r.id]), link: { href: "/money", label: "Open money" } };
    }
    case "invoice": return saveInvoice(d, ctx);
    case "ride": {
      const r = await addLog({ animalId: d.horseId, kind: d.kind, onDate: d.date, minutes: d.minutes, what: d.what, howItWent: d.howItWent, notes: d.notes, clientRef: randomUUID() });
      if (!r.ok) return fail(r);
      return { ok: true, message: `Saved to your ride log${d.horseName ? ` for ${d.horseName}` : ""}.`, undo: token("ride", [r.id]), link: { href: "/ride/log", label: "Open ride log" } };
    }
    case "share": {
      if (!origin) return { ok: false, error: "I couldn't make the link here." };
      const { makeReportLink } = await import("./report-link");
      const r = await makeReportLink(d.horseId, { preset: d.preset }, { hours: d.days * HOURS_IN_DAY, ranges: ctx.ranges });
      if (!r.ok) return { ok: false, error: r.error };
      return { ok: true, message: `Link ready for ${d.horseName}. It works for ${d.days} day${d.days === 1 ? "" : "s"}.`, undo: token("share", [r.path]), shareUrl: origin.shareUrl(r.token), link: { href: `/care/${d.horseId}/report`, label: "See the report" } };
    }
  }
}

async function saveCare(d: CareDraft): Promise<SavedDraft> {
  const ids: string[] = [];
  const names: string[] = [];
  for (const [i, animalId] of d.horseIds.entries()) {
    const r = await addCareRecord({
      animalId, area: d.area as AreaSlug, kind: d.appKind, title: d.title, date: d.date, details: d.positiveWords ? { findings: d.positiveWords } : d.product ? { product: d.product } : {},
      cost: d.centsEach != null ? d.centsEach / 100 : null, nextDueOn: d.nextDueOn,
    });
    if (!r.ok) {
      if (ids.length) await undoDraft(token("care", ids)); // never leave half of a group saved
      return fail(r);
    }
    ids.push(r.id); names.push((d.horseNames[i] ?? ""));
  }
  const message = `Saved ${d.kindLabel.toLowerCase()} for ${names.join(", ")}.`;
  return { ...(d.positiveWords ? savedWarning(message, READS_POSITIVE, LOOK_AT_PAPER) : { ok: true, message }), undo: token("care", ids), link: d.horseIds.length === 1 ? { href: `/care/${d.horseIds[0]}`, label: "Open record" } : { href: "/care", label: "Open records" } };
}

async function saveFeed(d: FeedDraft): Promise<SavedDraft> {
  const items: string[] = [];
  const plans = new Map<string, string>();
  for (const l of d.lines) {
    let plan = plans.get(l.time);
    if (!plan) {
      const p = await ensurePlan(d.horseId, l.time);
      if (!p.ok) { if (items.length) await undoDraft(token("feed", items)); return fail(p); }
      plan = p.id; plans.set(l.time, plan);
    }
    const r = await addFeedItem(plan, { kind: l.kind, product: l.product, amount: l.amount, unit: l.unit, soaked: l.soaked });
    if (!r.ok) { if (items.length) await undoDraft(token("feed", items)); return fail(r); }
    items.push(r.id);
  }
  return { ok: true, message: `Added to ${d.horseName}'s feeding chart.`, undo: token("feed", items), link: { href: "/barn/feed?view=plans", label: "Open feed plans" } };
}

async function saveInvoice(d: Extract<Draft, { type: "invoice" }>, ctx: QuickCtx): Promise<SavedDraft> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  if (!ctx.barnId) return { ok: false, error: "Add your barn page first." };
  const head = await sb.from("client_invoices").insert({ barn_id: ctx.barnId, client_user_id: d.clientId, period_start: d.date, period_end: d.date }).select("id").single();
  if (head.error || !head.data) {
    if (/HG_NOT_ON_TEAM/.test(head.error?.message ?? "")) return { ok: false, error: `${d.clientName} has to join your barn team as a client first.` };
    return fail(savedError(head.error, "quick invoice") as { ok: false; error: string });
  }
  const id = (head.data as { id: string }).id;
  const line = await sb.from("invoice_lines").insert({ invoice_id: id, description: d.description.slice(0, 200), qty: 1, unit_cents: d.cents, source_kind: "other" });
  if (line.error) { await sb.from("client_invoices").delete().eq("id", id); return fail(savedError(line.error, "quick invoice line") as { ok: false; error: string }); }
  return { ok: true, message: `Draft bill made for ${d.clientName}. Nothing is sent yet.`, undo: token("invoice", [id]), link: { href: "/barn/billing", label: "Open billing to send it" } };
}

/** Take back exactly what a save made. */
export async function undoDraft(raw: string): Promise<Saved> {
  const t = decodeToken(raw);
  if (!t) return { ok: false, error: "There is nothing to undo." };
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again." };
  const fails: string[] = [];
  for (const id of t.ids) {
    let r: Saved;
    if (t.k === "reading") r = await deleteReading(id);
    else if (t.k === "expense") r = await deleteExpense(id);
    else if (t.k === "ride") r = await deleteLog(id);
    else if (t.k === "feed") r = await deleteRow("feed_items", id);
    else if (t.k === "event") { const e = await sb.from("calendar_events").delete().eq("id", id); r = e.error ? savedError(e.error, "undo event") : { ok: true, id }; }
    else if (t.k === "invoice") { const e = await sb.from("client_invoices").delete().eq("id", id).eq("status", "draft"); r = e.error ? savedError(e.error, "undo invoice") : { ok: true, id }; }
    else if (t.k === "share") { const { revokeShare } = await import("./care-share"); r = (await revokeShare(id)) ? { ok: true, id } : { ok: false, error: "The link couldn't be taken back." }; }
    else {
      // a care record: its cost, its next-due calendar item, then the record
      await sb.from("expenses").delete().eq("care_record_id", id);
      await sb.from("calendar_events").delete().eq("source_id", id).eq("source_table", "care_records");
      const e = await sb.from("care_records").delete().eq("id", id);
      r = e.error ? savedError(e.error, "undo care") : { ok: true, id };
    }
    if (!r.ok) fails.push(r.error);
  }
  return fails.length ? { ok: false, error: fails[0] ?? "" } : { ok: true, id: "" };
}
