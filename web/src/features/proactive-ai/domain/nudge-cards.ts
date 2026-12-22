export const GAP_MIN = 1;
export const GAP_MAX = 3;

export type DaySheetCard = { title: string; href: string; trigger: string };

export function daysheetCard(trigger: string, title: string, href: string): DaySheetCard {
  return { trigger, title, href };
}

export function claimGreeting(filled: readonly string[], gaps: readonly string[], invites: readonly string[]) {
  const missing = gaps.slice(0, GAP_MAX);
  return {
    filled,
    gaps: missing.length >= GAP_MIN ? missing : [],
    invites,
    reward: missing.length > 0,
  };
}

export function channelAllowed(optIn: { push_on: boolean; sms_on: boolean }, channel: "daysheet" | "push" | "sms") {
  if (channel === "daysheet") return true;
  if (channel === "push") return optIn.push_on;
  return optIn.sms_on;
}
