// horsegpt.system_settings keys. Bounds match each row's min/max (change file 20261219042000); the row wins live.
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
  // Chat and web-search dials (change file 20261219042200; Kinnon confirmed Dec 19).
  chat_max_steps: { table: S, kind: "integer", owner: "chat-ai", min: 1, max: 30 },
  chat_history_messages: { table: S, kind: "integer", owner: "chat-ai", min: 2, max: 100 },
  chat_deep_over_chars: { table: S, kind: "integer", owner: "chat-ai", min: 50, max: 4000 },
  chat_question_max_chars: { table: S, kind: "integer", owner: "chat-ai", min: 200, max: 20_000 },
  web_search_max_queries: { table: S, kind: "integer", owner: "chat-ai", min: 1, max: 10 },
  web_search_max_results: { table: S, kind: "integer", owner: "chat-ai", min: 1, max: 50 },
  // Waits stay under the hosting time limit, so the upper bound is 25 s, not 60.
  web_search_page_wait_seconds: { table: S, kind: "integer", owner: "chat-ai", min: 2, max: 25 },
  web_search_wait_seconds: { table: S, kind: "integer", owner: "chat-ai", min: 2, max: 25 },
  web_fresh_news_days: { table: S, kind: "integer", owner: "chat-ai", min: 0, max: 365 },
  web_fresh_standings_days: { table: S, kind: "integer", owner: "chat-ai", min: 0, max: 365 },
  web_fresh_results_days: { table: S, kind: "integer", owner: "chat-ai", min: 0, max: 365 },
  web_fresh_rulebook_days: { table: S, kind: "integer", owner: "chat-ai", min: 0, max: 365 },
  web_fresh_reference_days: { table: S, kind: "integer", owner: "chat-ai", min: 0, max: 365 },
  web_fresh_other_days: { table: S, kind: "integer", owner: "chat-ai", min: 0, max: 365 },
  // Admin AI accounts pool (change file 20261219042400; Kinnon, Dec 19): circuit breaker and tries.
  ai_account_cooldown_seconds: { table: S, kind: "integer", owner: "admin-support", min: 5, max: 3600 },
  ai_account_failures_to_trip: { table: S, kind: "integer", owner: "admin-support", min: 1, max: 10 },
  ai_max_tries: { table: S, kind: "integer", owner: "admin-support", min: 1, max: 10 },
  ai_model_list_wait_seconds: { table: S, kind: "integer", owner: "admin-support", min: 2, max: 25 },
  // Phase 3 Track B (change file 20261219111000): Messages and My Horses numbers, same values as before.
  messages_daily_send_limit: { table: S, kind: "integer", owner: "messages", min: 1, max: 100_000 },
  messages_group_daily_send_limit: { table: S, kind: "integer", owner: "messages", min: 1, max: 100_000 },
  messages_thread_page: { table: S, kind: "integer", owner: "messages", min: 10, max: 200 },
  messages_text_consent_version: { table: S, kind: "text", owner: "messages", maxLength: 40 },
  messages_text_consent_text: { table: S, kind: "text", owner: "messages", maxLength: 400 },
  messages_text_sender: { table: S, kind: "text", owner: "messages", maxLength: 80 },
  messages_voice_max_seconds: { table: S, kind: "integer", owner: "messages", min: 10, max: 3600 },
  messages_file_max_mb: { table: S, kind: "integer", owner: "messages", min: 1, max: 50 },
  horse_add_daily_limit: { table: S, kind: "integer", owner: "my-horses", min: 1, max: 1000 },
  horse_files_per_upload: { table: S, kind: "integer", owner: "my-horses", min: 1, max: 100 },
  horse_file_max_mb: { table: S, kind: "integer", owner: "my-horses", min: 1, max: 500 },
  horse_photo_max_mb: { table: S, kind: "integer", owner: "my-horses", min: 1, max: 50 },
} as const satisfies Record<string, PolicySpec>;
