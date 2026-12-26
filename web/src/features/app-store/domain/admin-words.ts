import type { AdminAppReport, AdminAppRow, AdminMadeRow } from "./admin-types";
import type { FieldBlock } from "./blocks";

export const NAME_STATUS: Readonly<Record<AdminAppRow["approval"], string>> = {
  placeholder: "Name not final", semi_approved: "Name close", approved: "Name approved",
};

export const FIELD_KIND_WORDS: Readonly<Record<FieldBlock["kind"], string>> = {
  text: "Short words", long_text: "Long words", number: "A number", money: "Money", date: "A date",
  yes_no: "Yes or no", choice: "Pick from a list", horse: "Pick a horse",
};

export const TOTAL_WORDS = { sum: "Adds up", average: "Average of", latest: "Latest", count: "Counts the saved entries" } as const;

export const APP_STATE_WORDS: Readonly<Record<AdminMadeRow["app_state"], string>> = {
  private: "Not shared", live: "Shared", paused: "Paused",
};

export const REPORT_REASONS: Readonly<Record<string, string>> = {
  spam: "Spam", fake: "Fake", harassment: "Harassment", animal_welfare: "Animal welfare", minor: "About a child",
  inappropriate: "Not right for this place", other: "Something else",
};

export const REPORT_KINDS: Readonly<Record<AdminAppReport["kind"], string>> = { review: "Review of", mini_app: "Member-made app" };

const ICON_NAMES: Readonly<Record<string, string>> = {
  appsGrid: "Grid of squares", dna: "DNA", qr: "QR code", doc: "Document", newsfeed: "News feed", profiles: "People", user: "Person",
};

/** The spoken name of a picture an app can have. */
export const iconLabel = (name: string): string => ICON_NAMES[name] ?? `${name.charAt(0).toUpperCase()}${name.slice(1)}`;
