-- Undo 20261220010000. Restores the prior admin_set_setting and admin_set_flag bodies from 20261219042000 and baseline.
drop trigger if exists starter_asks_reason_check on horsegpt.starter_asks;
drop function if exists horsegpt.starter_asks_reason_check();
drop function if exists horsegpt.starter_triage_ask(uuid, text, text, uuid);
drop function if exists horsegpt.starter_save_ask(text, text);
drop function if exists horsegpt.starter_rule_mode(text);
drop function if exists horsegpt.starter_switch_on(text);
drop function if exists horsegpt.audit_reason_min();
drop table if exists horsegpt.starter_ask_requirements;
drop table if exists horsegpt.starter_asks;
delete from horsegpt.feature_flags where key in ('guard_new_tables', 'guard_no_md', 'guard_bare_numbers', 'guard_line_law');
delete from horsegpt.system_settings where key in ('audit_reason_min', 'rule_uuid_everywhere', 'rule_no_md', 'rule_bare_numbers', 'rule_line_law');

create or replace function horsegpt.admin_set_setting(p_key text, p_value jsonb, p_reason text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare s horsegpt.system_settings%rowtype;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can change settings' using errcode = '42501'; end if;
  select * into s from horsegpt.system_settings where key = p_key for update;
  if not found then raise exception 'HG_NOT_FOUND: no such setting' using errcode = '22023'; end if;
  if s.owner_only and not horsegpt.is_owner() then raise exception 'Only the Owner can change this setting' using errcode = '42501'; end if;
  update horsegpt.system_settings set value = p_value, updated_by = (select auth.uid()), updated_at = now() where key = p_key;
  perform horsegpt.audit_write('setting.update', 'setting', p_key, jsonb_build_object('value', s.value),
                               jsonb_build_object('value', p_value), p_reason);
end $$;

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
