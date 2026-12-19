-- Undo for change file M6 (20261219115000_horsegpt_messages_parent_door.sql): restores the parent view's old bodies
-- (1:1 conversations only) and removes the two new functions.
drop function if exists horsegpt.guardian_teen_dm_messages_ex(uuid, uuid, timestamptz, integer);

CREATE OR REPLACE FUNCTION "horsegpt"."guardian_teen_dm_threads"("p_teen" "uuid") RETURNS TABLE("thread_id" "uuid", "other_user" "uuid", "other_name" "text", "last_message_at" timestamp with time zone, "messages" bigint)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare v_t uuid := horsegpt.guardian_teen_link(p_teen);
begin
  if v_t is null then raise exception 'HG_NOT_PARENT: only a linked parent can see this' using errcode = '42501'; end if;
  return query
    select t.id, horsegpt.user_of_link(o.link_id),
           (select a.first_name || ' ' || a.last_name from horsegpt.accounts a where a.user_id = horsegpt.user_of_link(o.link_id)),
           t.last_message_at, (select count(*) from horsegpt_lockbox.dm_messages d where d.thread_id = t.id)
    from horsegpt_lockbox.dm_members m
    join horsegpt_lockbox.dm_threads t on t.id = m.thread_id
    left join lateral (select x.link_id from horsegpt_lockbox.dm_members x
                       where x.thread_id = t.id and x.link_id <> v_t limit 1) o on true
    where m.link_id = v_t
    order by t.last_message_at desc nulls last;
end $$;



CREATE OR REPLACE FUNCTION "horsegpt"."guardian_teen_dm_messages"("p_teen" "uuid", "p_thread" "uuid", "p_before" timestamp with time zone DEFAULT NULL::timestamp with time zone, "p_limit" integer DEFAULT 100) RETURNS TABLE("id" "uuid", "from_teen" boolean, "body" "text", "attachments" "jsonb", "created_at" timestamp with time zone, "hidden" boolean)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare v_t uuid := horsegpt.guardian_teen_link(p_teen);
begin
  if v_t is null or not exists (select 1 from horsegpt_lockbox.dm_members m where m.thread_id = p_thread and m.link_id = v_t) then
    raise exception 'HG_NOT_PARENT: only a linked parent can see this' using errcode = '42501';
  end if;
  insert into horsegpt_lockbox.guardian_views (guardian_link, minor_link, what, ref)
  values (horsegpt_lockbox.my_link(), v_t, 'dm_thread', p_thread);
  return query
    select d.id, d.sender_link = v_t, d.body, d.attachments, d.created_at, d.hidden_at is not null
    from horsegpt_lockbox.dm_messages d
    where d.thread_id = p_thread and d.created_at < coalesce(p_before, 'infinity'::timestamptz)
    order by d.created_at desc
    limit greatest(1, least(coalesce(p_limit, 100), 500));
end $$;



drop function if exists horsegpt.dm_thread_access_for(uuid, uuid);
