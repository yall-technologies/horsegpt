-- Puts back the chat_list definition that was live before 20261217280000 (copied from the live DB Dec 16 ~10:20Z).
CREATE OR REPLACE FUNCTION horsegpt.chat_list(p_archived boolean DEFAULT false, p_project uuid DEFAULT NULL::uuid, p_limit integer DEFAULT 50, p_before timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS TABLE(id uuid, title text, updated_at timestamp with time zone, created_at timestamp with time zone, pinned boolean, archived boolean, project_id uuid, mine boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select c.id, c.title, c.updated_at, c.created_at, c.pinned_at is not null, c.archived_at is not null, c.project_id,
         c.link_id = horsegpt_lockbox.my_link()
  from horsegpt_lockbox.conversations c
  where horsegpt_lockbox.my_link() is not null and not c.is_temporary
    and case when p_project is null
             then c.link_id = horsegpt_lockbox.my_link() and (c.archived_at is not null) = coalesce(p_archived, false)
             else c.project_id = p_project and horsegpt_lockbox.project_role(p_project) is not null end
    and (p_before is null or c.updated_at < p_before)
  order by (c.pinned_at is not null) desc, c.updated_at desc
  limit greatest(1, least(coalesce(p_limit, 50), 200));
$function$;
