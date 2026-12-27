// A paper on a member's list, whether a deal wrote it or they made it here.
export type LegalPaper = {
  id: string; owner_id: string; counterparty_id: string | null; status: string; kind: string; title: string | null; body: string | null; order_id: string | null; visit_id: string | null;
  owner_signed: string | null; owner_signed_at: string | null; other_signed: string | null; other_signed_at: string | null; created_at: string;
  made_here: boolean; template_key: string | null; facts: Record<string, string> | null; horse_uuid: string | null; maker_role: string | null; other_role: string | null; draft_wording: boolean;
  sent_at: string | null; off_at: string | null; hand_signed_on: string | null; ends_on: string | null; notice_on: string | null;
};
export const LEGAL_PAPER_COLUMNS = "id, owner_id, counterparty_id, status, kind, title, body, order_id, visit_id, owner_signed, owner_signed_at, other_signed, other_signed_at, created_at, made_here, template_key, facts, horse_uuid, maker_role, other_role, draft_wording, sent_at, off_at, hand_signed_on, ends_on, notice_on";

export type PaperGroup = "you" | "them" | "draft" | "signed" | "off";
export const GROUPS: readonly { key: PaperGroup; title: string }[] = [
  { key: "you", title: "Waiting for you to sign" }, { key: "them", title: "Waiting for the other side" }, { key: "draft", title: "Not sent yet" }, { key: "signed", title: "Signed" }, { key: "off", title: "Called off" },
];
/** Where a paper stands for the person looking at it. */
export function groupOf(p: LegalPaper, me: string): PaperGroup {
  if (p.status === "signed") return "signed";
  if (p.off_at) return "off";
  if (p.made_here && !p.sent_at) return "draft";
  const mine = p.owner_id === me ? p.owner_signed : p.other_signed;
  return mine || (p.owner_id !== me && p.counterparty_id !== me) ? "them" : "you";
}
const STATE: Readonly<Record<PaperGroup, string>> = { you: "Your turn to sign", them: "Waiting for the other side", draft: "Not sent yet", signed: "Signed by both sides", off: "Called off" };
export const stateOf = (p: LegalPaper, me: string) => (p.hand_signed_on ? "Signed on paper" : STATE[groupOf(p, me)]);

/** The page asked for in the address, counted from 0. Anything odd is the first page. */
export const pageOf = (asked: unknown) => (typeof asked === "string" && /^[1-9]\d{0,3}$/.test(asked) ? Number(asked) - 1 : 0);
export const pageHref = (page: number) => (page ? `/deal-papers?page=${page + 1}` : "/deal-papers");
