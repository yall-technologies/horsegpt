-- Removing a closed account for good, when the owner's setting allows it, no longer stops on a member who owns a horse, a group or a barn with a team.
-- The setting stays as it is. Changes no saved row.
-- Undo: web/supabase/undo/UNDO_20261225140700_horsegpt_closed_accounts.sql
CREATE OR REPLACE FUNCTION horsegpt.service_purge_closed_accounts(p_limit integer DEFAULT 500)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_n int; v_gone uuid[];
begin
  if not coalesce((select (s.value #>> '{}')::boolean from horsegpt.system_settings s where s.key = 'delete_closed_accounts'), false) then
    return 0; -- switch off or missing: every closed account is kept
  end if;
  select array_agg(q.user_id) into v_gone from (
    select a.user_id from horsegpt.accounts a
    where a.status = 'closed' and a.reactivate_until <= now()
    order by a.reactivate_until limit greatest(1, least(coalesce(p_limit, 500), 5000))) q;
  -- What they own goes first, each in its own step: rows on it can name the same person twice, and the removal stopped on those.
  delete from horsegpt.animals an where an.owner_id = any (v_gone);
  delete from horsegpt.groups g where g.owner_id = any (v_gone);
  delete from horsegpt.profiles p where p.owner_id = any (v_gone);
  delete from auth.users u where u.id = any (v_gone);
  get diagnostics v_n = row_count;
  return v_n;
end $function$;
