// Shared words and rules for "Claim this page" on horse and person pages (no server imports: unit-tested).
export type ClaimKind = "person" | "horse";
export const HORSE_CLAIM_ROLES = [
  ["owner", "I own this horse"],
  ["breeder", "I bred this horse"],
  ["trainer", "I train this horse"],
  ["rider", "I ride or show this horse"],
] as const;

export function isClaimRole(kind: ClaimKind, role: string): boolean {
  return kind === "person" ? role === "self" : HORSE_CLAIM_ROLES.some(([r]) => r === role);
}

export function roleWord(role: string): string {
  return role === "self" ? "This is me" : role === "owner" ? "Owner" : role === "breeder" ? "Breeder" : role === "trainer" ? "Trainer" : role === "rider" ? "Rider" : role;
}

/** Turn a database error into the short message key shown on the page. */
export function claimMessageKey(m: string): string {
  return m.includes("PHONE_NOT_VERIFIED") ? "phone_needed" : m.includes("ALREADY_YOURS") ? "already_yours"
    : m.includes("ALREADY_CLAIMED") ? "already_claimed" : m.includes("CLAIM_OPEN") ? "claim_open"
    : m.includes("CLAIM_LIMIT") ? "limit" : m.includes("NOT_OPEN") ? "not_open" : m.includes("NOT_MEMBER") ? "not_member"
    : m.includes("OWN_CLAIM") ? "own_claim" : m.includes("HAS_PAGE") ? "has_page" : m.includes("CLAIM_CLOSED") ? "page_taken" : "failed";
}

export const CLAIM_MESSAGES: Record<string, { tone: "ok" | "warn" | "bad"; text: string }> = {
  approved: { tone: "ok", text: "Done. This page is now linked to your account." },
  pending: { tone: "ok", text: "Your claim is in. We couldn't match your phone or email to the records, so a person will check it. You'll get a notice when it's decided." },
  phone_needed: { tone: "warn", text: "Confirm your cell phone first (Settings, then Phone). A confirmed phone is how we know it's you." },
  already_yours: { tone: "ok", text: "This page is already linked to you." },
  already_claimed: { tone: "warn", text: "Another member already holds this page. Your claim went to a person to sort out." },
  claim_open: { tone: "warn", text: "You already have a claim waiting on this page." },
  limit: { tone: "warn", text: "That's all the claims you can send today. Try again tomorrow." },
  not_open: { tone: "warn", text: "That claim was already decided." },
  not_member: { tone: "bad", text: "Only active members can claim pages." },
  own_claim: { tone: "warn", text: "This is your own claim, so another admin has to decide it." },
  has_page: { tone: "warn", text: "This member already claimed another page by link, and one is the most for now. Turn it down or leave it waiting." },
  page_taken: { tone: "warn", text: "Somebody holds this page now, so it can't be given." },
  not_ready: { tone: "bad", text: "Claiming isn't switched on yet. Try again soon." },
  decided_yes: { tone: "ok", text: "Approved. They're linked to this page now." },
  decided_no: { tone: "ok", text: "Turned down. They've been told." },
  withdrawn: { tone: "ok", text: "Your claim was taken back." },
  left: { tone: "ok", text: "You're no longer linked to this page. Nothing else changed." },
  failed: { tone: "bad", text: "That didn't go through. Try again." },
};
