import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { addDays } from "@/lib/care-dates";
import { SHOWN } from "../config/cover-limits";
import type { PacketItem, Pick } from "../domain/packet";
import type { Book } from "@features/money";
import { myPapers } from "./papers";

type ItemRow = { kind: Pick["kind"]; ref_id: string; happened_on: string | null; title: string; words: string | null; amount_cents: number | null };
type LinkRow = { ends_at: string; opened_at: string | null };
type CareRow = { id: string; kind: string; title: string | null; occurred_on: string };
type CostRow = { id: string; kind: string; vendor: string | null; spent_on: string; amount_cents: number };
const words = (key: string) => (key.charAt(0).toUpperCase() + key.slice(1)).replace(/_/g, " ");

export type PacketState = { note: string | null; items: PacketItem[]; link: { endsAt: string; opened: boolean } | null; failed: boolean };

export async function claimPolicyId(claimId: string): Promise<string | null> {
  const { sb } = await db();
  const { data } = await sb.from("money_claims").select("policy_id").eq("id", claimId).maybeSingle();
  return (data as { policy_id: string } | null)?.policy_id ?? null;
}
/** What is in a claim's packet now, and its private link when one still works. */
export async function packetOf(claimId: string): Promise<PacketState> {
  const { sb } = await db();
  const [c, i, l] = await Promise.all([
    loadRows<{ packet_note: string | null }>(sb.from("money_claims").select("packet_note").eq("id", claimId)),
    loadRows<ItemRow>(sb.from("stablecover_packet_items").select("kind,ref_id,happened_on,title,words,amount_cents").eq("claim_id", claimId).order("position")),
    loadRows<LinkRow>(sb.from("stablecover_packet_links").select("ends_at,opened_at").eq("claim_id", claimId).gt("ends_at", new Date().toISOString())),
  ]);
  const link = l.rows[0];
  return {
    note: c.rows[0]?.packet_note ?? null, failed: c.state !== "ok" || i.state !== "ok",
    items: i.rows.map((x) => ({ kind: x.kind, ref: x.ref_id, day: x.happened_on, title: x.title, words: x.words, amountCents: x.amount_cents })),
    link: link ? { endsAt: link.ends_at, opened: link.opened_at !== null } : null,
  };
}
/** Everything the member could put in: the horse's care records and costs around that day, and their own papers. */
export async function packetPicks(book: Book, horseId: string | null, day: string, backDays: number): Promise<{ picks: Pick[]; failed: boolean }> {
  const { sb } = await db();
  const from = addDays(day, -backDays);
  const costs = sb.from("expenses").select("id,kind,vendor,spent_on,amount_cents").gte("spent_on", from).order("spent_on", { ascending: false }).limit(SHOWN.costs);
  const inBook = book.barnId ? costs.eq("barn_id", book.barnId) : costs.is("barn_id", null).eq("created_by", book.ownerId);
  const [care, cost, papers] = await Promise.all([
    horseId ? loadRows<CareRow>(sb.from("care_records").select("id,kind,title,occurred_on").eq("animal_id", horseId).gte("occurred_on", from).order("occurred_on", { ascending: false }).limit(SHOWN.records)) : null,
    loadRows<CostRow>(horseId ? inBook.eq("animal_id", horseId) : inBook),
    myPapers(),
  ]);
  return {
    failed: (care !== null && care.state !== "ok") || cost.state !== "ok",
    picks: [
      ...(care?.rows ?? []).map((r): Pick => ({ kind: "care", ref: r.id, day: r.occurred_on, title: r.title?.trim() || words(r.kind), amountCents: null })),
      ...cost.rows.map((r): Pick => ({ kind: "cost", ref: r.id, day: r.spent_on, title: r.vendor?.trim() || words(r.kind), amountCents: r.amount_cents })),
      ...papers.map((p): Pick => ({ kind: "paper", ref: p.id, day: p.day, title: p.title, amountCents: null })),
    ],
  };
}
