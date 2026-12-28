-- Undo of 20261228000000_horsegpt_rule_desk.sql. Undo the code first: the Admin settings screen calls these functions.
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
-- The switch function goes back to the words it had, and the column that says which way round a money switch is goes.
create or replace function horsegpt.admin_set_flag(p_key text, p_enabled boolean, p_note text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare f horsegpt.feature_flags%rowtype; v_me uuid := (select auth.uid());
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can flip switches' using errcode = '42501'; end if;
  select * into f from horsegpt.feature_flags where key = p_key for update;
  if not found then raise exception 'HG_NOT_FOUND: no such switch' using errcode = '22023'; end if;
  if p_enabled is null then raise exception 'HG_BAD_VALUE: on or off' using errcode = '22023'; end if;
  if f.enabled = p_enabled then return 'unchanged'; end if;
  if p_enabled and f.touches_money then
    if not horsegpt.is_owner() then raise exception 'Only the Owner can switch on anything that touches money' using errcode = '42501'; end if;
  end if;
  if char_length(btrim(coalesce(p_note, ''))) < horsegpt.audit_reason_min() then
    raise exception 'HG_BAD_VALUE: reason' using errcode = '22023';
  end if;
  if p_enabled and f.touches_money then
    if f.pending_on_by is distinct from v_me or f.pending_on_at < now() - interval '10 minutes' then
      update horsegpt.feature_flags set pending_on_by = v_me, pending_on_at = now() where key = p_key;
      perform horsegpt.audit_write('switch.confirm_requested', 'switch', p_key, null, null, p_note);
      return 'confirm_needed';
    end if;
  end if;
  update horsegpt.feature_flags
     set enabled = p_enabled, changed_by = v_me, changed_at = now(), note = left(p_note, 500), pending_on_by = null, pending_on_at = null
   where key = p_key;
  perform horsegpt.audit_write('switch.' || case when p_enabled then 'on' else 'off' end, 'switch', p_key,
                               jsonb_build_object('enabled', f.enabled), jsonb_build_object('enabled', p_enabled), p_note);
  return case when p_enabled then 'on' else 'off' end;
end $$;
alter table horsegpt.feature_flags drop column if exists money_when_off;
grant execute on function horsegpt.prompt_publish(text, text, text), horsegpt.prompt_activate(text, integer) to authenticated;
drop trigger if exists feature_switches_owner_rule on horsegpt.feature_switches;
drop function if exists horsegpt.feature_owner_rule();
drop table if exists horsegpt.rule_plans;
drop table if exists horsegpt.rule_facts;
drop index if exists horsegpt.idx_audit_log_target;
