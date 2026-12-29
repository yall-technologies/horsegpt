-- Undo: a block no longer ends helpers or open asks. Those already ended stay ended.
drop trigger if exists blocks_end_links on horsegpt.blocks;
drop function if exists horsegpt._block_ends_links();
CREATE OR REPLACE FUNCTION horsegpt.can_act_for(p_owner uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select horsegpt.is_member() and exists (
    select 1 from horsegpt.delegates d
    where d.owner_id = p_owner and d.delegate_id = (select auth.uid()) and horsegpt.account_active(p_owner));
$function$
;
