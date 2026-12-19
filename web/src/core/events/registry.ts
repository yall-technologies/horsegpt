// Every async message between mini-apps and outside systems. The one list: the database CHECK on
// horsegpt.outbound_events.kind, each manifest's emits/consumes, and the commission-events sender must match it.
// Emitters are database triggers owned by the named app; outside consumers are named "ext:<system>".
import type { z } from "zod";
import { invitePayload, inviterCorrectedPayload, moneyPayload, statusPayload, basePayload } from "./payloads";

type EventSpec = {
  readonly schema: z.ZodType;
  readonly emitter: string;
  readonly consumers: readonly string[];
  readonly what: string;
};

const AFFILIATES = "ext:yalls-affiliates";

export const EVENTS = {
  invite_sent: { schema: invitePayload, emitter: "invites-affiliates", consumers: [AFFILIATES], what: "An invite link was sent" },
  invite_opened: { schema: invitePayload, emitter: "invites-affiliates", consumers: [AFFILIATES], what: "An invite link was opened" },
  invite_accepted: { schema: invitePayload, emitter: "invites-affiliates", consumers: [AFFILIATES], what: "Someone signed up from an invite" },
  inviter_corrected: { schema: inviterCorrectedPayload, emitter: "invites-affiliates", consumers: [AFFILIATES], what: "Support changed who invited a member" },
  joined: { schema: basePayload, emitter: "accounts-signin", consumers: [AFFILIATES], what: "A member finished setup" },
  account_status_changed: { schema: statusPayload, emitter: "accounts-signin", consumers: [AFFILIATES], what: "A member was suspended, restored or deleted" },
  sale_paid: { schema: moneyPayload, emitter: "plans-billing", consumers: [AFFILIATES], what: "A real paid sale (net is figured by the receiver)" },
  refund: { schema: moneyPayload, emitter: "plans-billing", consumers: [AFFILIATES], what: "Money given back" },
  chargeback: { schema: moneyPayload, emitter: "plans-billing", consumers: [AFFILIATES], what: "A card company pulled money back" },
} as const satisfies Record<string, EventSpec>;

export type EventName = keyof typeof EVENTS;
