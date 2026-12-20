-- Undo Day-1 setting seed rows.
delete from horsegpt.setting_definitions where key in (
  'ai_monthly_cap_usd','ai_default_cap_usd','vision_daily_limit','vision_match_photos','max_seats',
  'follow_daily_limit','feed_page_size','upload_route_mib','gestation_days','payout_first_pct',
  'sms_consent_version','ai_price_table','fallback_model_fast','fallback_model_tools','fallback_model_deep',
  'fallback_model_vision','due_farrier_weeks','health_ai_warn_pct','health_ai_crit_pct','match_score_cutoff'
);
