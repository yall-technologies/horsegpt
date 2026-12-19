-- Admin support "All" tab showed only open + waiting tickets. The page passes null for All and Tester feedback;
-- null now means every ticket (closed included). Open/waiting/closed tabs pass their status and are unchanged.
CREATE OR REPLACE FUNCTION horsegpt.admin_support_tickets(p_status text DEFAULT NULL::text)
 RETURNS TABLE(id uuid, ticket_no bigint, topic text, subject text, status text, via text, member_name text, member_email text, error_id text, page_url text, about_child boolean, due_at timestamp with time zone, overdue boolean, emailed_at timestamp with time zone, created_at timestamp with time zone, updated_at timestamp with time zone, message_count integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can see support tickets' using errcode = '42501'; end if;
  return query
    select t.id, t.ticket_no, t.topic, t.subject, t.status, t.via,
           coalesce((select a.first_name || ' ' || a.last_name from horsegpt.accounts a where a.user_id = t.user_id), 'UNKNOWN'),
           (select u.email::text from auth.users u where u.id = t.user_id),
           t.error_id, t.page_url, t.about_child, t.due_at, t.status <> 'closed' and t.due_at < now(), t.emailed_at,
           t.created_at, t.updated_at,
           (select count(*)::int from horsegpt.support_messages m where m.ticket_id = t.id)
    from horsegpt.support_tickets t
    where p_status is null or t.status = p_status
    order by t.due_at nulls last, t.created_at limit 500;
end $function$

;
