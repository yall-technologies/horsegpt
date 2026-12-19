// The text a member sends with an invite link (Share, Send by text, Send by email from their own phone).
// Pure, unit-tested in tests/unit/plans.test.mjs. Uses the same "what it replaces" line and invite-earnings
// block as the Plans page, plus the disclosure the invite program terms ask members to use when they message
// about HorseGPT ("I may earn from subscriptions on HorseGPT.").
import { INVITE_EARN_TEXT, replacesOneLiner } from "../../../../lib/plans/replaces.ts";

export function inviteMessage(p: { email: string; link: string; origin: string; starterMonthlyCents?: number /* unused: every app feature is free */ }): string {
  return [
    `You're invited to HorseGPT. This link is just for you (${p.email}) and works once: ${p.link}`,
    replacesOneLiner(),
    `${INVITE_EARN_TEXT} I may earn from subscriptions on HorseGPT. How it works: ${p.origin}/legal/invite-program`,
  ].join("\n\n");
}
