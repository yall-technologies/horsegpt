-- One switch stops every outside app that uses a HorseGPT key; one action stops a single key. Additive: both start as today (on).
-- Undo: supabase/undo/UNDO_20261224172000_horsegpt_partner_stop.sql
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('partner_api_on', true, false, 'Outside apps may use HorseGPT with their key. Off: every key stops at once, answers being written included.')
on conflict (key) do nothing;

insert into horsegpt.ai_runtime_settings (key, value_int, value_text, label) values
  ('public_api_stop_check_seconds', 2, null, 'Seconds between checks that a running partner answer may go on')
on conflict (key) do nothing;

create or replace function horsegpt.admin_set_partner_key(p_key uuid, p_enabled boolean, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_was boolean;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can stop a partner key' using errcode = '42501'; end if;
  if p_enabled is null then raise exception 'HG_BAD_VALUE: on or off' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < horsegpt.audit_reason_min() then
    raise exception 'HG_BAD_VALUE: reason' using errcode = '22023';
  end if;
  select enabled into v_was from horsegpt.public_api_keys where id = p_key for update;
  if not found then raise exception 'HG_NOT_FOUND: no such key' using errcode = '22023'; end if;
  if v_was = p_enabled then return; end if;
  update horsegpt.public_api_keys set enabled = p_enabled where id = p_key;
  perform horsegpt.audit_write('partner_key.' || case when p_enabled then 'on' else 'off' end, 'public_api_keys', p_key::text,
                               jsonb_build_object('enabled', v_was), jsonb_build_object('enabled', p_enabled), p_reason);
end $$;
revoke all on function horsegpt.admin_set_partner_key(uuid, boolean, text) from public, anon;
grant execute on function horsegpt.admin_set_partner_key(uuid, boolean, text) to authenticated;
