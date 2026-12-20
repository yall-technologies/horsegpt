-- Undo Day-1 CRM.
drop function if exists horsegpt.crm_audience_contact(uuid);
drop view if exists horsegpt.crm_audience_view;
drop table if exists horsegpt.crm_export_audit;
drop table if exists horsegpt.business_scheduled_posts;
drop table if exists horsegpt.business_ai_questions;
drop table if exists horsegpt.crm_broadcasts;
drop table if exists horsegpt.crm_subscriptions;
drop table if exists horsegpt.business_team_roles;
