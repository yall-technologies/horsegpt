// ---------- Seller side ----------

export const LEAD_STATUSES = [["new", "New"], ["contacted", "Contacted"], ["visit", "Visit set"], ["offer", "Offer made"], ["sold", "Sold to them"], ["lost", "Didn't buy"]] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number][0];
export const isLeadStatus = (v: unknown): v is LeadStatus => LEAD_STATUSES.some(([k]) => k === v);

export const LISTING_STATUSES = ["draft", "active", "pending", "sold", "withdrawn", "expired"] as const;
export type ListingStatus = (typeof LISTING_STATUSES)[number];
export const STATUS_LABEL: Record<ListingStatus, string> = { draft: "Draft", active: "Live", pending: "Sale pending", sold: "Sold", withdrawn: "Taken down", expired: "Expired" };
// What a seller may switch an ad to from where it is now.
export function nextStatuses(s: ListingStatus): ListingStatus[] {
  switch (s) {
    case "draft": return ["active"];
    case "active": return ["pending", "sold", "withdrawn"];
    case "pending": return ["active", "sold", "withdrawn"];
    case "sold": return ["active"];
    case "withdrawn": case "expired": return ["active"];
  }
}
export const STATUS_ACTION: Record<ListingStatus, string> = { active: "Put it live", pending: "Mark sale pending", sold: "Mark sold", withdrawn: "Take it down", draft: "Move to drafts", expired: "Expire" };

export const INQUIRY_KINDS = [["question", "Ask a question"], ["trial", "Request a trial ride"], ["offer", "Make an offer"], ["visit", "Set up a visit"]] as const;
export type InquiryKind = (typeof INQUIRY_KINDS)[number][0];
export const isInquiryKind = (v: unknown): v is InquiryKind => INQUIRY_KINDS.some(([k]) => k === v);
export const INQUIRY_LABEL: Record<InquiryKind, string> = { question: "Question", trial: "Trial ride request", offer: "Offer", visit: "Visit request" };

export const FEATURE_DAYS = [7, 30] as const;

// New matches for a saved search: ads newer than the last time the member looked.
export function newSince<T extends { created_at: string }>(rows: T[], since: string | null): T[] {
  const t = since ? Date.parse(since) : 0;
  return rows.filter((r) => Date.parse(r.created_at) > t);
}

export function ratingLabel(rating: number | null | undefined, count: number | null | undefined) {
  if (!count) return "No reviews yet";
  return `${Number(rating ?? 0).toFixed(1)} out of 5 · ${count} review${count === 1 ? "" : "s"}`;
}

export const isUuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export const safeFileName = (n: string) => n.replace(/[^\w.-]+/g, "_").slice(-60) || "photo";
export const PHOTO_MAX = 12;
export const PHOTO_BYTES = 12 * 1024 * 1024;
export const NO_PAYMENT_NOTE = "HorseGPT doesn't take payment; you pay the seller directly.";
