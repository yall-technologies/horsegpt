export type TriggerRow = { slug: string; label: string; status: string };
export type Feed = { table: "care_notifications" | "notifications"; kind: string };
export type SentLine = { key: string; label: string; built: boolean; lastAt: string | null; failed: boolean };

/** Which notice of the app stands behind a card. A card that isn't here has nothing that sends it. */
export const TRIGGER_FEEDS: Readonly<Record<string, Feed>> = {
  care_due: { table: "care_notifications", kind: "care_due" },
  profile_claimed: { table: "notifications", kind: "claim_approved" },
};

/** Notices the app sends by itself that have no card of their own. */
export const OTHER_FEEDS: readonly { label: string; feed: Feed }[] = [
  { label: "Booking coming up", feed: { table: "notifications", kind: "booking_reminder" } },
  { label: "Invoice overdue", feed: { table: "care_notifications", kind: "invoice_overdue" } },
  { label: "Safety check-in missed", feed: { table: "care_notifications", kind: "safety" } },
];

export const lineState = (l: SentLine): "off" | "unknown" | "waiting" | "sent" =>
  !l.built ? "off" : l.failed ? "unknown" : l.lastAt ? "sent" : "waiting";
