import type { IconName } from "@core/ui";

/** One card: what it is about, the facts it was made from, and where to act on it. */
export type ProactiveCard = { id: string; slug: string; label: string; subject: string | null; facts: string[]; due_on: string | null; href: string | null; ask: string | null };
export type CardKind = { slug: string; label: string; muted: boolean };
export type CardAct = "done" | "dismiss" | "snooze" | "undo";

type Look = { title: string; icon: IconName; go: string; when?: string };

// The words for each kind of card. A kind added in the database with no words here still shows, with its own label.
const LOOKS: Record<string, Look> = {
  coggins_expiring: { title: "Coggins runs out", icon: "doc", go: "Open care", when: "Runs out" },
  coggins_for_show: { title: "Needs a Coggins for this show", icon: "alert", go: "Add the Coggins", when: "Show starts" },
  care_due: { title: "Care coming due", icon: "heart", go: "Open care", when: "Due" },
  show_plan: { title: "No plan yet for this show", icon: "calendar", go: "Plan the day", when: "Starts" },
  showday_closing: { title: "Entries close soon", icon: "clock", go: "Open the show", when: "Closes" },
  program_due: { title: "Program payment coming due", icon: "ribbon", go: "Open the horse", when: "Due" },
  earnings_win: { title: "Money won", icon: "trophy", go: "See the run", when: "Show" },
  claim_ready: { title: "This looks like your horse", icon: "horse", go: "Check and claim" },
  missing_facts: { title: "Facts missing on this horse", icon: "pencil", go: "Fill them in" },
};
const PLAIN: Omit<Look, "title"> = { icon: "sparkles", go: "Open" };

export function lookOf(slug: string, label: string): Look {
  return LOOKS[slug] ?? { ...PLAIN, title: label };
}

/** Only a page inside HorseGPT, never another site. */
export function safeCardHref(href?: string | null): string {
  const path = (href ?? "").trim();
  return path.startsWith("/") && !path.startsWith("//") && !path.includes("\\") ? path : "/today";
}

export const askHref = (question: string) => `/chat?q=${encodeURIComponent(question)}`;

export function isCardAct(v: unknown): v is CardAct {
  return v === "done" || v === "dismiss" || v === "snooze" || v === "undo";
}
