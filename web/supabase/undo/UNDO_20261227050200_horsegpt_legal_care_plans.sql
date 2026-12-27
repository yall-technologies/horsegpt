-- Undo of 20261227050200_horsegpt_legal_care_plans.sql. Put the older web version back first. The care plans are lost: back up first.
drop function if exists horsegpt.care_plans_mine(uuid);
drop function if exists horsegpt.care_plan_drop(uuid);
drop function if exists horsegpt.care_plan_answer(uuid, boolean, timestamptz);
drop function if exists horsegpt.care_plan_unshare(uuid);
drop function if exists horsegpt.care_plan_share(uuid, text);
drop function if exists horsegpt.care_plan_save(uuid, jsonb);
drop function if exists horsegpt.care_plan_shown(horsegpt.legal_care_plans, uuid);
drop table if exists horsegpt.legal_care_plans;
delete from core.node_sources where home_table in ('legal_care_plans');
