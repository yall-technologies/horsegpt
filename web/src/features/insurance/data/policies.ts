import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import type { Book } from "@features/money";
import type { Claim, ClaimStatus, CoverLine, Policy } from "../domain/policy";

type PolicyRow = {
  id: string; kind: string; kind_key: string | null; company: string | null; policy_no: string | null; agent: string | null; claim_phone: string | null; covers_cents: number | null; deductible_cents: number | null;
  premium_cents: number | null; starts_on: string | null; ends_on: string | null; notes: string | null; horse_uuid: string | null; notice_hours: number | null; agent_page_id: string | null; paper_upload_id: string | null; show_insured: boolean;
};
type ClaimRow = { id: string; policy_id: string; happened_on: string; what: string; asked_cents: number | null; paid_cents: number | null; status: ClaimStatus; claim_no: string | null };
type CoverRow = { policy_id: string; cover_key: string; limit_cents: number | null; note: string | null };
type State = "ok" | "missing" | "error";

/** The open book's policies, or the one asked for, each with its extra cover and its claims. */
export async function policiesOfBook(book: Book, only?: string): Promise<{ state: State; policies: Policy[] }> {
  const { sb } = await db();
  let all = sb.from("stablecover_policies").select("id,kind,kind_key,company,policy_no,agent,claim_phone,covers_cents,deductible_cents,premium_cents,starts_on,ends_on,notes,horse_uuid,notice_hours,agent_page_id,paper_upload_id,show_insured");
  if (only) all = all.eq("id", only);
  const r = await loadRows<PolicyRow>(book.barnId ? all.eq("barn_id", book.barnId) : all.is("barn_id", null).eq("owner_id", book.ownerId));
  if (r.state !== "ok" || r.rows.length === 0) return { state: r.state, policies: [] };
  const ids = r.rows.map((p) => p.id);
  const [c, v] = await Promise.all([
    loadRows<ClaimRow>(sb.from("money_claims").select("id,policy_id,happened_on,what,asked_cents,paid_cents,status,claim_no").in("policy_id", ids).order("happened_on", { ascending: false })),
    loadRows<CoverRow>(sb.from("stablecover_covers").select("policy_id,cover_key,limit_cents,note").in("policy_id", ids).order("position")),
  ]);
  const claimsOf = (id: string): Claim[] => c.rows.filter((x) => x.policy_id === id).map((x) => ({ id: x.id, day: x.happened_on, what: x.what, askedCents: x.asked_cents, paidCents: x.paid_cents, status: x.status, number: x.claim_no }));
  const coversOf = (id: string): CoverLine[] => v.rows.filter((x) => x.policy_id === id).map((x) => ({ key: x.cover_key, limitCents: x.limit_cents, note: x.note }));
  return {
    state: c.state === "ok" ? v.state : c.state,
    policies: r.rows.map((p) => ({
      id: p.id, kind: p.kind_key ?? p.kind, company: p.company, number: p.policy_no, agent: p.agent, claimPhone: p.claim_phone, coversCents: p.covers_cents, deductibleCents: p.deductible_cents,
      premiumCents: p.premium_cents, starts: p.starts_on, ends: p.ends_on, notes: p.notes, horseId: p.horse_uuid, noticeHours: p.notice_hours, agentPageId: p.agent_page_id, paperId: p.paper_upload_id,
      showInsured: p.show_insured, covers: coversOf(p.id), claims: claimsOf(p.id),
    })),
  };
}
