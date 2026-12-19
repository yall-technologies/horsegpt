// Zod shapes of horsegpt.outbound_events payloads (built by horsegpt.affiliate_payload, schema_version 2).
// Ids only: the database strips email, card, name and reason before a row is written.
import { z } from "zod";

const id = z.uuid();
const cents = z.number().int();

export const basePayload = z.object({
  schema_version: z.literal(2),
  source_app: z.literal("horsegpt"),
  invite_id: id.optional(),
  inviter_yalls_id: id.optional(),
  inviter_member_no: z.number().int().optional(),
  yalls_id: id.optional(),
  member_no: z.number().int().optional(),
});

export const invitePayload = basePayload.extend({
  channel: z.string().optional(),
  expires_at: z.iso.datetime({ offset: true }).optional(),
});

export const moneyPayload = basePayload.extend({
  stripe_id: z.string().optional(),
  gross_cents: cents,
  fee_cents: cents.optional(),
  net_cents: cents.optional(),
  currency: z.string().optional(),
  source: z.string().optional(),
  item_kind: z.string().optional(),
  earning_id: id.optional(),
});

export const inviterCorrectedPayload = basePayload.extend({
  old_inviter_yalls_id: id.nullable().optional(),
  new_inviter_yalls_id: id.nullable().optional(),
  changed_by_yalls_id: id.nullable().optional(),
});

export const statusPayload = basePayload.extend({
  old_status: z.string(),
  new_status: z.string(),
});
