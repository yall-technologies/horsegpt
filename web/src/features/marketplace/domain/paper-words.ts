// A paper both sides sign (table dealpapers), and the plain words for it.
export type Paper = {
  id: string; owner_id: string; counterparty_id: string | null; kind: string; status: string; title: string | null; body: string | null;
  terms: string | null; liens: string | null; order_id: string | null; owner_signed: string | null; owner_signed_at: string | null;
  other_signed: string | null; other_signed_at: string | null; created_at: string;
};

export const PAPER_COLUMNS = "id, owner_id, counterparty_id, kind, status, title, body, terms, liens, order_id, owner_signed, owner_signed_at, other_signed, other_signed_at, created_at";

const KINDS: Readonly<Record<string, string>> = { bill_of_sale: "Bill of sale", contract: "Contract", waiver: "Waiver" };

export const paperTitle = (p: Paper) => p.title || KINDS[p.kind] || "Paper";

export function paperState(p: Paper): string {
  if (p.status === "signed") return "Signed by both sides";
  if (p.status === "renewal_due") return "Due to be renewed";
  return p.owner_signed || p.other_signed ? "Waiting for one more signature" : "Not signed yet";
}

export type PaperRole = "owner" | "other" | "parent" | "none";
/** Who the reader is on this paper. Anyone the row rules let through who is neither side is a parent, or staff. */
export function paperRole(p: Paper, me: string, admin: boolean): PaperRole {
  if (p.owner_id === me) return "owner";
  if (p.counterparty_id === me) return "other";
  return admin ? "none" : "parent";
}
