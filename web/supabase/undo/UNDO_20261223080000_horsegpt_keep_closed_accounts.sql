-- Undo: puts the old function back and removes the switch. The nightly job would delete closed accounts again.
create or replace function horsegpt.service_purge_closed_accounts(p_limit integer default 500) returns integer
    language plpgsql security definer
    set search_path to ''
    as $$
declare v_n int;
begin
  with gone as (
    select a.user_id from horsegpt.accounts a
    where a.status = 'closed' and a.reactivate_until <= now()
    order by a.reactivate_until limit greatest(1, least(coalesce(p_limit, 500), 5000)))
  delete from auth.users u using gone where u.id = gone.user_id;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

delete from horsegpt.setting_definitions where key = 'delete_closed_accounts';
delete from horsegpt.system_settings where key = 'delete_closed_accounts';
