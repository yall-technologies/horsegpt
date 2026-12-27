-- Undo of 20261227030000_horsegpt_crewpay_rules.sql. Drops only what that file added.

delete from core.node_sources where home_table in ('crew_pay_rules', 'crew_paper_kinds');
drop table if exists horsegpt.crew_paper_kinds, horsegpt.crew_pay_rules;
drop function if exists horsegpt.admin_crew_pay_rule(p_id uuid, p jsonb, p_reason text);
drop function if exists horsegpt.admin_crew_paper_kind(p_id uuid, p jsonb, p_reason text);
delete from horsegpt.setting_definitions where key in ('crewpay_note', 'crewpay_run_days', 'crewpay_rows_per_day', 'crewpay_soon_days', 'crewpay_shown');
delete from horsegpt.system_settings where key in ('crewpay_note', 'crewpay_run_days', 'crewpay_rows_per_day', 'crewpay_soon_days', 'crewpay_shown');
delete from horsegpt.feature_flags where key in ('app_crewpay', 'crew_partner_pay');
