import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// Plans and billing: what this app owns and touches. Checked by scripts/manifest_check.py in the gate (code must match it).
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "plans-billing",
  name: "Plans and billing",
  status: "rebuilt",
  owns: ["billing_start_checkout", "client_invoices", "invoice_lines", "my_plan", "plan_allows", "plans", "record_ticket_order", "refund_ticket_order", "stripe_apply_event", "svc_checkout_context", "svc_checkout_session_created", "svc_customer_for", "svc_learn_membership_paid", "svc_learn_membership_status", "svc_learn_purchase_paid", "svc_learn_refund", "svc_link_customer"],
  reads: ["calendar_events"],
  routes: ["/api/billing/checkout", "/api/billing/invoice-checkout", "/api/billing/portal", "/api/stripe/webhook", "/plans"],
  aiTools: [],
  switches: [],
  emits: ["sale_paid", "refund", "chargeback"],
  consumes: [],
  ownedNodeTypes: ["crm_subscription_consent"],
  consumedNodeTypes: ["person"],
  emittedEvents: ["sale_paid", "refund", "chargeback"],
  graphPathways: ["plans_sub", "insurance_future"],
  store: STORE["plans-billing"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
