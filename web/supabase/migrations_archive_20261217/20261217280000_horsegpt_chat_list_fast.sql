-- Load test Dec 16: chat_list runs on EVERY signed-in page (side menu). It called my_link() per row
-- (security definer functions are never inlined), ~62 ms per call. Same rows, my_link() once: ~3 ms.
CREATE OR REPLACE FUNCTION horsegpt.chat_list(p_archived boolean DEFAULT false, p_project uuid DEFAULT NULL::uuid, p_limit integer DEFAULT 50, p_before timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS TABLE(id uuid, title text, updated_at timestamp with time zone, created_at timestamp with time zone, pinned boolean, archived boolean, project_id uuid, mine boolean)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
  with me as materialized (select horsegpt_lockbox.my_link() as l),
       pr as materialized (select case when p_project is null then null else horsegpt_lockbox.project_role(p_project) end as r)
  select c.id, c.title, c.updated_at, c.created_at, c.pinned_at is not null, c.archived_at is not null, c.project_id,
         c.link_id = me.l
  from me cross join pr join horsegpt_lockbox.conversations c on true
  where me.l is not null and not c.is_temporary
    and case when p_project is null
             then c.link_id = me.l and (c.archived_at is not null) = coalesce(p_archived, false)
             else c.project_id = p_project and pr.r is not null end
    and (p_before is null or c.updated_at < p_before)
  order by (c.pinned_at is not null) desc, c.updated_at desc
  limit greatest(1, least(coalesce(p_limit, 50), 200));
$function$;
