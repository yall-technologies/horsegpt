import "server-only";
import { ISO_DATE_CHARS } from "@core/config/units";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import type { Quote, QuoteStatus } from "../domain/quote";
import { SHOWN } from "../config/cover-limits";

type Row = { id: string; owner_id: string; agent_page_id: string; kind_key: string; covers_cents: number | null; facts: Quote["facts"]; words: string | null; reach: string; status: QuoteStatus; answer: string | null; premium_cents: number | null; created_at: string };

/** Requests the member sent, and ones sent to a page they run. Asked for by name, so an admin sees only their own here. */
export async function myQuotes(): Promise<{ failed: boolean; quotes: Quote[] }> {
  const { sb, userId } = await db();
  if (!userId) return { failed: false, quotes: [] };
  const pages = await loadRows<{ id: string }>(sb.from("profiles").select("id").eq("owner_id", userId).eq("service_kind", "insurance"));
  const ids = pages.rows.map((p) => p.id);
  const own = `owner_id.eq.${userId}`;
  const r = await loadRows<Row>(sb.from("stablecover_quotes").select("id,owner_id,agent_page_id,kind_key,covers_cents,facts,words,reach,status,answer,premium_cents,created_at")
    .or(ids.length ? `${own},agent_page_id.in.(${ids.join(",")})` : own).order("created_at", { ascending: false }).limit(SHOWN.quotes));
  return {
    failed: r.state !== "ok",
    quotes: r.rows.map((q) => ({
      id: q.id, mine: q.owner_id === userId, agentPageId: q.agent_page_id, kind: q.kind_key, coversCents: q.covers_cents, facts: q.facts, words: q.words, reach: q.reach,
      status: q.status, answer: q.answer, premiumCents: q.premium_cents, sentOn: q.created_at.slice(0, ISO_DATE_CHARS),
    })),
  };
}
