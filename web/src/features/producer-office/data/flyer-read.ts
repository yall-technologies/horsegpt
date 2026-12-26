import "server-only";
import { db } from "@core/data/db";
import { liveText } from "@core/policy/live";
import { siteUrl } from "@core/email/send";
import { eventClasses, eventExtras, eventSponsors, type OrgEvent } from "@/lib/data/producer";
import { missingFacts, requiredLines, type FlyerClass } from "../domain/flyer-lines";

type Rule = { id: string; name: string; flyer_office_pct: number | string | null; division_splits: Record<string, number[]> | null };

/** The payout rule of each class that has one. */
async function classRules(eventId: string): Promise<{ by: Map<string, Rule>; failed: boolean }> {
  const { sb } = await db();
  const picks = await sb.from("classes").select("id,payout_rule_id").eq("event_id", eventId);
  const list = (picks.data ?? []) as { id: string; payout_rule_id: string | null }[];
  const ids = [...new Set(list.map((c) => c.payout_rule_id).filter((x): x is string => Boolean(x)))];
  const rules = ids.length ? await sb.from("payout_rules").select("id,name,flyer_office_pct,division_splits").in("id", ids) : { data: [], error: null };
  const byId = new Map(((rules.data ?? []) as Rule[]).map((r) => [r.id, r]));
  const by = new Map<string, Rule>();
  for (const c of list) { const r = byId.get(c.payout_rule_id ?? ""); if (r) by.set(c.id, r); }
  return { by, failed: Boolean(picks.error || rules.error) };
}

/** Everything a flyer says, read from the event itself. */
export async function flyerFacts(event: OrgEvent) {
  const [classes, rules, extras, sponsors, officeLine, site] = await Promise.all([
    eventClasses(event.id), classRules(event.id), eventExtras(event.id), eventSponsors(event.id), liveText("producer_flyer_office_line"), siteUrl(),
  ]);
  const flyerClasses: FlyerClass[] = classes.rows.map((c) => {
    const r = rules.by.get(c.id);
    return {
      name: c.name, entryFeeCents: Number(c.entry_fee_cents), officeFeeCents: Number(c.office_fee_cents),
      rule: r ? { name: r.name, flyerOfficePct: r.flyer_office_pct === null ? null : Number(r.flyer_office_pct) } : null,
    };
  });
  const lines = requiredLines(flyerClasses, officeLine);
  const place = [event.venue, event.address, event.city, event.state].filter(Boolean).join(", ");
  const published = event.status !== "draft";
  const failed = classes.state === "error" || rules.failed || extras.state === "error" || sponsors.state === "error";
  return {
    failed, place, published, lines, path: `/events/${event.slug}`, url: `${site}/events/${event.slug}`,
    classes: classes.rows.map((c) => ({ ...c, splits: rules.by.get(c.id)?.division_splits?.[String(c.division_count)] ?? null })),
    stalls: extras.rows.filter((x) => x.kind === "stall" || x.kind === "rv"),
    sponsors: sponsors.rows,
    missing: failed ? [] : missingFacts({ published, place, contact: event.contact, closesAt: event.entries_close_at, groundRules: event.entry_terms, classes: flyerClasses, officeLineBlank: lines.officeLineBlank }),
  };
}
export type Flyer = Awaited<ReturnType<typeof flyerFacts>>;
