-- Undo Day-1 Layer 8C.
drop function if exists horsegpt.promote_ident_to_yalls_id(uuid, uuid, uuid, text, text, text, text, text, text);
drop function if exists horsegpt.smart_link_hint(text, text, text);
drop function if exists horsegpt.resolve_smart_link(text);
drop function if exists horsegpt.match_record_veto(integer, integer, text, text, text, text, text, text, integer);
drop function if exists horsegpt.self_referral_blocked(uuid, text, text, text, text);
drop trigger if exists member_suggestion_window on horsegpt.member_match_suggestions;
drop function if exists horsegpt.member_suggestion_window();
drop function if exists horsegpt.setting_int(text, integer);
drop table if exists horsegpt.match_review_queue;
drop table if exists horsegpt.townless_name_bucket;
drop table if exists horsegpt.match_coverage_register;
drop table if exists horsegpt.profile_claim_binds;
drop table if exists horsegpt.self_referral_guards;
drop table if exists horsegpt.member_match_suggestions;
drop table if exists horsegpt.smart_links;
delete from horsegpt.setting_definitions where key in (
  'match_auto_link_min','max_horse_competition_age','attribution_first_or_last','attribution_window_days',
  'business_lead_hold_days','member_confirm_window_hours','answer_reward_ai_credits','wave_rollout_throttle'
);
delete from horsegpt.system_settings where key in (
  'match_auto_link_min','max_horse_competition_age','attribution_first_or_last','attribution_window_days',
  'business_lead_hold_days','member_confirm_window_hours','answer_reward_ai_credits','wave_rollout_throttle'
);
delete from horsegpt.rate_limit_rules where route_key in ('smart_link_open', 'smart_link_hint');
