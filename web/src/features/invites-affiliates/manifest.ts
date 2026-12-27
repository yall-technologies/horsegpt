import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// Invites and affiliates: what this app owns and touches. Checked by scripts/manifest_check.py in the gate (code must match it).
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "invites-affiliates",
  name: "Invites and affiliates",
  status: "rebuilt",
  owns: ["create_invite", "invite_resend", "create_phone_invite", "invite_chain", "invite_email_hint", "invite_phone_hint", "invite_preview", "mark_invite_sent", "my_invite_counts", "my_invites", "my_replaced_invites", "revoke_invite", "create_team_invite", "invite_set_label", "my_invite_earnings", "my_invite_program", "my_team_pages", "plan_affiliate_earnings"],
  reads: ["accounts"],
  routes: ["/invite", "/invites"],
  aiTools: ["graph_read"],
  switches: [],
  emits: ["invite_sent", "invite_opened", "invite_accepted", "inviter_corrected"],
  consumes: [],
  ownedNodeTypes: ["affiliate_node", "smart_link_campaign"],
  consumedNodeTypes: ["person"],
  emittedEvents: ["invite_sent", "invite_opened", "invite_accepted", "inviter_corrected"],
  graphPathways: ["invite_claim", "affiliate_node", "smart_link"],
  store: STORE["invites-affiliates"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
