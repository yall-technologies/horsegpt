import type { MadeAppRow } from "./types";

export type MadeState = { words: string; tone: "neutral" | "gold" };

/** How one of the member's own apps stands, in plain words. */
export function madeState(app: Pick<MadeAppRow, "state" | "open_state">): MadeState {
  if (app.open_state === "sent_back") return { words: "Needs a change", tone: "gold" };
  if (app.open_state === "in_review") return { words: "Being checked", tone: "gold" };
  if (app.state === "paused") return { words: "Paused", tone: "gold" };
  if (app.state === "live") return { words: "Shared", tone: "neutral" };
  return { words: "Only you", tone: "neutral" };
}

export const makerName = (maker: string | null) => maker ?? "A member";

export const REPORT_REASONS = [
  { value: "spam", label: "Spam or ads" },
  { value: "fake", label: "Not what it says it is" },
  { value: "harassment", label: "Bullying or harassment" },
  { value: "animal_welfare", label: "Could hurt an animal" },
  { value: "minor", label: "A child could be at risk" },
  { value: "inappropriate", label: "Doesn't belong here" },
  { value: "other", label: "Something else" },
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number]["value"];
