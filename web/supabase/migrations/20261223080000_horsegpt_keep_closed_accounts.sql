-- Kinnon, Dec 23 2026 (rule DATA-1): never delete a member's name, phone or email, also after they close their account.
-- Adds one owner-only switch, off, that the nightly job horsegpt-purge-closed-accounts must obey. Changes no member data.
insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, nullable, label, category) values
  ('delete_closed_accounts', 'false'::jsonb, false, true,
   'Off: closed accounts are kept with their name, phone and email. On: the nightly job deletes them after the return window.',
   'boolean', false, 'Delete closed accounts', 'Accounts');

insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'accounts-signin', s.category, s.value_kind, '{}'::jsonb, s.unit, s.label, s.description, 'high'
  from horsegpt.system_settings s where s.key = 'delete_closed_accounts';

create or replace function horsegpt.service_purge_closed_accounts(p_limit integer default 500) returns integer
    language plpgsql security definer
    set search_path to ''
    as $$
declare v_n int;
begin
  if not coalesce((select (s.value #>> '{}')::boolean from horsegpt.system_settings s where s.key = 'delete_closed_accounts'), false) then
    return 0; -- switch off or missing: every closed account is kept
  end if;
  with gone as (
    select a.user_id from horsegpt.accounts a
    where a.status = 'closed' and a.reactivate_until <= now()
    order by a.reactivate_until limit greatest(1, least(coalesce(p_limit, 500), 5000)))
  delete from auth.users u using gone where u.id = gone.user_id;
  get diagnostics v_n = row_count;
  return v_n;
end $$;
