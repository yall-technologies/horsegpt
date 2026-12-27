import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// Plans and billing: what this app owns and touches. Checked by scripts/manifest_check.py in the gate (code must match it).
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "plans-billing",
  name: "Plans and billing",
  status: "rebuilt",
  owns: ["billing_start_checkout", "client_invoices", "invoice_lines", "my_plan", "plan_allows", "plans", "record_ticket_order", "refund_ticket_order", "stripe_apply_event", "svc_auction_hold_released", "svc_auction_hold_save", "svc_auction_holds_due", "svc_checkout_context", "svc_checkout_session_created", "svc_customer_for", "svc_learn_membership_paid", "svc_learn_membership_status", "svc_learn_purchase_paid", "svc_learn_refund", "svc_link_customer", "commerce_rules", "commerce_rule_int", "pay_accounts", "pay_intents", "payout_screens", "payout_signatures", "cash_wallets", "cash_transfers", "affiliate_downline", "lane4_outbox", "affiliate_gate2", "plan_quotas", "lane4_enqueue_outbox", "lane4_webhook_fail", "lane4_post_ledger", "lane4_require_idempotency", "lane4_ensure_wallet", "lane4_cash_transfer", "lane4_gate2_ready", "lane4_wallet_gate", "lane4_bind_downline", "lane4_pool_guard", "lane4_public_read_timeout", "lane4_reconcile_ledger", "lane4_release_payout", "lane4_reverse_ledger", "lane4_track_1099", "donation_confirm", "svc_seller_account_known", "svc_seller_account", "svc_seller_save", "svc_seller_status", "seller_signup_view", "seller_signup_ask", "seller_signup_open", "bill_takes_cards", "sale_takes_cards", "admin_seller_view", "admin_seller_start_over", "svc_seller_opened", "svc_seller_charge_open", "svc_seller_charge_saved", "svc_seller_charge_closed", "svc_seller_charges_to_close", "svc_seller_charge_paid", "svc_seller_wait_set", "lane4_outbox_wait", "cash_requests", "cash_splits", "cash_open", "cash_waiting", "cash_history", "cash_person", "cash_ask", "cash_request_answer", "cash_send", "cash_send_finish", "cash_balance_save", "cash_account", "cash_send_facts"],
  reads: ["calendar_events", "webhook_events", "feature_flags", "system_settings", "ledger_entries", "idempotency_keys", "affiliate_ledger", "affiliate_tax_year", "flags", "tax_w8", "tax_w9", "guardian_my_teens"],
  routes: ["/api/billing/checkout", "/api/billing/invoice-checkout", "/api/billing/portal", "/api/cron/seller-pages", "/api/stripe/webhook", "/api/webhooks/stripe", "/plans", "/pay", "/pay/intent", "/pay/seller", "/pay/seller/open", "/wallet", "/wallet/request", "/wallet/send", "/wallet/split", "/wallet/release", "/wallet/reverse"],
  aiTools: [{ name: "graph_read", risk: "read" }],
  switches: ["app_plans_billing", "app_yalls_cash_wallet", "cash_money_on", "seller_signup", "counsel_branded_debit", "counsel_token", "counsel_points_public", "payout_freeze"],
  emits: ["sale_paid", "refund", "chargeback"],
  consumes: [],
  ownedNodeTypes: ["crm_subscription_consent", "financial_ledger_entry"],
  consumedNodeTypes: ["person", "organization", "affiliate_node"],
  emittedEvents: ["sale_paid", "refund", "chargeback", "subscription_renewed"],
  graphPathways: ["plans_sub", "insurance_future", "money_ledger"],
  store: STORE["plans-billing"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
