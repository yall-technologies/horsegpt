-- Undo: take these Messages functions away. Put the older code back first. No saved message changes.
-- The functions as they were before.
CREATE OR REPLACE FUNCTION horsegpt.dm_thread_card(p_thread uuid)
 RETURNS TABLE(thread_id uuid, other_id uuid, other_name text, other_member_no bigint, i_follow boolean, follows_me boolean, blocked boolean, can_message text, other_read_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select t.id, o.uid, coalesce(horsegpt.display_name(o.uid), 'Member'), horsegpt.member_no_of(o.uid),
         horsegpt.follows_member((select auth.uid()), o.uid), horsegpt.follows_member(o.uid, (select auth.uid())),
         horsegpt.blocked_by_me(o.uid), horsegpt.dm_can_message(o.uid),
         case when not horsegpt.blocked_either(o.uid) then o.last_read_at end
  from horsegpt_lockbox.dm_threads t
  join horsegpt_lockbox.dm_members me on me.thread_id = t.id and me.link_id = horsegpt_lockbox.my_link()
  cross join lateral (select horsegpt.user_of_link(m.link_id) uid, m.last_read_at from horsegpt_lockbox.dm_members m
                      where m.thread_id = t.id and m.link_id <> me.link_id limit 1) o
  where t.id = p_thread and horsegpt.is_member();
$function$;
CREATE OR REPLACE FUNCTION horsegpt.dm_thread_seen(p_thread uuid)
 RETURNS timestamp with time zone
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select m.last_read_at from horsegpt_lockbox.dm_members m
  where m.thread_id = p_thread and m.link_id <> horsegpt_lockbox.my_link()
    and exists (select 1 from horsegpt_lockbox.dm_members me where me.thread_id = p_thread and me.link_id = horsegpt_lockbox.my_link())
  limit 1;
$function$;
-- Functions
drop function if exists horsegpt.msg_my_prefs();
drop function if exists horsegpt.msg_history(uuid);
drop function if exists horsegpt.msg_saved_list();
drop function if exists horsegpt.msg_people(uuid);
drop function if exists horsegpt.msg_search(text, uuid);
drop function if exists horsegpt.msg_read(uuid);
drop function if exists horsegpt.msg_typing(uuid);
drop function if exists horsegpt.msg_pulse(uuid);
drop function if exists horsegpt.msg_list(uuid, timestamptz, timestamptz, int, text);
drop function if exists horsegpt.msg_head(uuid);
drop function if exists horsegpt.msg_unread();
drop function if exists horsegpt.msg_inbox(text, text, text, boolean, int);
drop function if exists horsegpt._msg_mine();
drop function if exists horsegpt._msg_last_read(uuid, text);
drop function if exists horsegpt._msg_alerts(uuid, uuid);
drop function if exists horsegpt._msg_covers(text, uuid, uuid);
drop function if exists horsegpt._msg_shows(text, uuid, uuid);
