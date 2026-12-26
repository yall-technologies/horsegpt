-- Undo of 20261225200000_horsegpt_rule_desk.sql. Undo the code first: the Admin settings screen calls these functions.
-- Values already saved stay as they are, and their lines stay in the audit log. Planned changes that never ran are lost.
drop function if exists horsegpt.svc_rule_plans_run();
drop function if exists horsegpt.rule_may(uuid, text, text);
drop function if exists horsegpt.admin_rule_plans(boolean);
drop function if exists horsegpt.admin_rule_decide(uuid, text, text);
drop function if exists horsegpt.admin_rule_plan(text, text, jsonb, text, timestamptz);
drop function if exists horsegpt.admin_rules_back_to(timestamptz, text);
drop function if exists horsegpt.admin_rules_since(timestamptz);
drop function if exists horsegpt.admin_rule_put_back(text, text, bigint, text);
drop function if exists horsegpt.admin_rule_history(text, text, integer);
drop function if exists horsegpt.admin_rule_set(text, text, jsonb, text, jsonb);
drop function if exists horsegpt.rule_write(text, text, jsonb, text, uuid);
drop function if exists horsegpt.rule_problem(text, text, jsonb);
drop function if exists horsegpt.admin_rules();
drop function if exists horsegpt.rule_rows();
delete from core.node_sources where home_table in ('rule_facts', 'rule_plans');
drop table if exists horsegpt.rule_plans;
drop table if exists horsegpt.rule_facts;
drop index if exists horsegpt.idx_audit_log_target;
