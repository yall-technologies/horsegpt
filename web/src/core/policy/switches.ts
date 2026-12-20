// horsegpt.feature_flags: on/off switches an admin flips without a deploy. Each says what members see while off.
import type { PolicySpec } from "./types";

const F = "feature_flags" as const;
const B = "boolean" as const;

export const SWITCHES = {
  stop_ai: { table: F, kind: B, owner: "chat-ai", whenOff: "AI answers pause with a plain 'AI is paused' note; the rest of the app works" },
  pause_paid_signups: { table: F, kind: B, owner: "plans-billing", whenOff: "Paid plans can't be bought; Free sign-up still works" },
  free_trials: { table: F, kind: B, owner: "plans-billing", whenOff: "No trial offer on the plans page" },
  promo_codes: { table: F, kind: B, owner: "plans-billing", whenOff: "Checkout hides the promo code box" },
  business_plan: { table: F, kind: B, owner: "plans-billing", whenOff: "Business plan hidden from the plans page" },
  parent_pays_for_child: { table: F, kind: B, owner: "plans-billing", whenOff: "A parent can't buy a plan for a linked child" },
  impersonation: { table: F, kind: B, owner: "admin-support", whenOff: "Support can't view the app as a member" },
  guard_new_tables: { table: F, kind: B, owner: "admin-studio", whenOff: "New-table UUID and row-security scan is off" },
  guard_no_md: { table: F, kind: B, owner: "admin-studio", whenOff: "Markdown-file scan is off" },
  guard_bare_numbers: { table: F, kind: B, owner: "admin-studio", whenOff: "Bare-number ratchet is off" },
  guard_line_law: { table: F, kind: B, owner: "admin-studio", whenOff: "Python and shell line law is off" },
} as const satisfies Record<string, PolicySpec>;
