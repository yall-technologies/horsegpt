// horsegpt.system_settings keys. Bounds match each row's min/max (change file 20261219020000); the row wins live.
import type { PolicySpec } from "./types";

const S = "system_settings" as const;

export const SETTINGS = {
  grace_days: { table: S, kind: "integer", owner: "plans-billing", min: 0, max: 60 },
  quota_timezone: { table: S, kind: "timezone", owner: "chat-ai", maxLength: 64 },
  renewal_terms_version: { table: S, kind: "text", owner: "plans-billing", maxLength: 60 },
  site_banner: { table: S, kind: "text", owner: "app-shell", maxLength: 280 },
  brand_draft: { table: S, kind: "json", owner: "admin-support" },
  brand: { table: S, kind: "json", owner: "admin-support" },
  helper_default_refund_limit_cents: { table: S, kind: "integer", owner: "admin-support", min: 0, max: 100_000_000 },
  research_cost_per_search_usd: { table: S, kind: "number", owner: "chat-ai", min: 0, max: 10 },
  featured_ad_prices: { table: S, kind: "json", owner: "legacy:market" },
  ai_training_teens: { table: S, kind: "boolean", owner: "chat-ai" },
  inviter_reactivate_days: { table: S, kind: "integer", owner: "invites-affiliates", min: 0, max: 3650 },
  learn_affiliate_pool_bps: { table: S, kind: "integer", owner: "legacy:learn", min: 0, max: 10_000 },
  learn_affiliate_tier_bps: { table: S, kind: "json", owner: "legacy:learn" },
  learn_earnings_hold_days: { table: S, kind: "integer", owner: "legacy:learn", min: 0, max: 365 },
  learn_platform_fee_bps: { table: S, kind: "integer", owner: "legacy:learn", min: 0, max: 10_000 },
  chat_per_minute_limit: { table: S, kind: "integer", owner: "chat-ai", min: 1, max: 1000 },
  chat_daily_safety_limit: { table: S, kind: "integer", owner: "chat-ai", min: 1, max: 100_000 },
} as const satisfies Record<string, PolicySpec>;
