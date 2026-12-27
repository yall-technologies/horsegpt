import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import type { Book } from "../domain/book";
import type { Claim, ClaimStatus, Policy, PolicyKind } from "../domain/policy";

type PolicyRow = { id: string; kind: PolicyKind; company: string | null; policy_no: string | null; agent: string | null; claim_phone: string | null; covers_cents: number | null; deductible_cents: number | null; premium_cents: number | null; starts_on: string | null; ends_on: string | null; notes: string | null; horse_uuid: string | null; status: string };
type ClaimRow = { id: string; policy_id: string; happened_on: string; what: string; asked_cents: number | null; paid_cents: number | null; status: ClaimStatus };

/** The open book's policies, each with its claims. */
export async function policiesOfBook(book: Book): Promise<{ state: "ok" | "missing" | "error"; policies: Policy[] }> {
  const { sb } = await db();
  const all = sb.from("stablecover_policies").select("id,kind,company,policy_no,agent,claim_phone,covers_cents,deductible_cents,premium_cents,starts_on,ends_on,notes,horse_uuid,status");
  const r = await loadRows<PolicyRow>(book.barnId ? all.eq("barn_id", book.barnId) : all.is("barn_id", null).eq("owner_id", book.ownerId));
  if (r.state !== "ok" || r.rows.length === 0) return { state: r.state, policies: [] };
  const c = await loadRows<ClaimRow>(sb.from("money_claims").select("id,policy_id,happened_on,what,asked_cents,paid_cents,status").in("policy_id", r.rows.map((p) => p.id)).order("happened_on", { ascending: false }));
  const claimsOf = (id: string): Claim[] => c.rows.filter((x) => x.policy_id === id).map((x) => ({ id: x.id, day: x.happened_on, what: x.what, askedCents: x.asked_cents, paidCents: x.paid_cents, status: x.status }));
  return {
    state: c.state,
    policies: r.rows.map((p) => ({
      id: p.id, kind: p.kind, company: p.company, number: p.policy_no, agent: p.agent, claimPhone: p.claim_phone, coversCents: p.covers_cents, deductibleCents: p.deductible_cents,
      premiumCents: p.premium_cents, starts: p.starts_on, ends: p.ends_on, notes: p.notes, horseId: p.horse_uuid, status: p.status, claims: claimsOf(p.id),
    })),
  };
}
