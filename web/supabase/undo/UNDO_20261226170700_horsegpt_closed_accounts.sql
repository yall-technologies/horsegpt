-- Undo: the function as it was before.
CREATE OR REPLACE FUNCTION horsegpt.service_purge_closed_accounts(p_limit integer DEFAULT 500)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end $function$;
