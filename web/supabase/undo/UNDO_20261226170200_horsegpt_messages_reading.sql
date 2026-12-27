-- Undo: take these Messages functions away. Put the older code back first. No saved message changes.
-- The functions as they were before.
CREATE OR REPLACE FUNCTION horsegpt.muted_place(p_user uuid, p_ref_kind text, p_ref_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select horsegpt.starter_switch_on('mute_everywhere') and exists (select 1 from horsegpt.muted_places m where m.muter = p_user
    and ((p_ref_kind = 'thread' and m.target_kind = 'chat' and m.target_id = p_ref_id)
      or (p_ref_kind = 'group_post' and m.target_kind = 'group'
          and m.target_id = (select p.group_id from horsegpt.group_posts p where p.id = p_ref_id))));
$function$;
CREATE OR REPLACE FUNCTION horsegpt.social_my_mutes()
 RETURNS TABLE(target_kind text, target_id uuid, name text, member_no bigint, slug text, created_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select m.target_kind, m.target_id,
         case m.target_kind when 'member' then coalesce(horsegpt.display_name(m.target_id), 'A member')
              when 'group' then coalesce((select g.name from horsegpt.groups g where g.id = m.target_id and horsegpt.group_visible(g.id)), 'A group')
              when 'chat' then coalesce('Chat with ' || horsegpt.display_name(horsegpt.chat_other(m.target_id)), 'A private chat')
              else coalesce((select p.name from horsegpt.profiles p where p.id = m.target_id and horsegpt.social_page_visible(p.id)), 'A page') end,
         case when m.target_kind = 'member' then horsegpt.member_no_of(m.target_id) end,
         case m.target_kind
              when 'profile' then (select p.slug from horsegpt.profiles p where p.id = m.target_id and horsegpt.social_page_visible(p.id))
              when 'group' then (select g.slug from horsegpt.groups g where g.id = m.target_id and horsegpt.group_visible(g.id)) end,
         m.created_at
  from (select x.muter, x.target_kind, x.target_id, x.created_at from horsegpt.mutes x
        union all select y.muter, y.target_kind, y.target_id, y.created_at from horsegpt.muted_places y) m
  where m.muter = (select auth.uid()) and horsegpt.is_member()
  order by m.created_at desc limit horsegpt.setting_int('mute_list_rows');
$function$;
CREATE OR REPLACE FUNCTION horsegpt.chat_warnings(p_chat uuid)
 RETURNS TABLE(message_id uuid, why text[])
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_link uuid := horsegpt_lockbox.my_link(); v_other uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if exists (select 1 from horsegpt_lockbox.dm_members m where m.thread_id = p_chat and m.link_id = v_link) then
    v_other := horsegpt.dm_other(p_chat);
    if horsegpt.blocked_by_me(v_other) then return; end if;
    return query select q.id, q.found from (select d.id, horsegpt.scam_reasons(d.body) found from horsegpt_lockbox.dm_messages d
      where d.thread_id = p_chat and d.sender_link <> v_link and d.hidden_at is null order by d.created_at desc limit horsegpt.setting_int('scam_chat_messages')) q where cardinality(q.found) > 0;
  else
    select case when b.member_a = v_me then b.member_b else b.member_a end into v_other from horsegpt.barnline_threads b where b.id = p_chat and v_me in (b.member_a, b.member_b);
    if v_other is null then return; end if;
    return query select q.id, q.found from (select b.id, horsegpt.scam_reasons(b.body) found from horsegpt.barnline_messages b
      where b.thread_id = p_chat and b.sender_id <> v_me order by b.created_at desc limit horsegpt.setting_int('scam_chat_messages')) q where cardinality(q.found) > 0;
  end if;
  return query select null::uuid, array[w.why] from horsegpt.accounts a, lateral (select horsegpt.scam_sign_why('copied name') why) w
    where a.user_id = v_other and w.why is not null and horsegpt.copies_verified_name(a.first_name || ' ' || a.last_name, v_other);
end $function$;
CREATE OR REPLACE FUNCTION horsegpt.dm_messages(p_thread uuid, p_before timestamp with time zone DEFAULT NULL::timestamp with time zone, p_limit integer DEFAULT 50)
 RETURNS TABLE(id uuid, mine boolean, body text, attachments jsonb, card jsonb, created_at timestamp with time zone, hidden boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select d.id, d.sender_link = horsegpt_lockbox.my_link(), d.body, d.attachments, d.card, d.created_at, d.hidden_at is not null
  from horsegpt_lockbox.dm_messages d
  where d.thread_id = p_thread
    and exists (select 1 from horsegpt_lockbox.dm_members m where m.thread_id = p_thread and m.link_id = horsegpt_lockbox.my_link())
    and not horsegpt.blocked_by_me(horsegpt.dm_other(p_thread))
    and (d.hidden_at is null or d.sender_link = horsegpt_lockbox.my_link())
    and d.created_at < coalesce(p_before, 'infinity'::timestamptz)
  order by d.created_at desc
  limit greatest(1, least(coalesce(p_limit, 50), 200));
$function$;
CREATE OR REPLACE FUNCTION horsegpt.group_chat_messages(p_group uuid, p_before timestamp with time zone DEFAULT NULL::timestamp with time zone, p_limit integer DEFAULT 50)
 RETURNS TABLE(id uuid, sender uuid, sender_name text, mine boolean, body text, created_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select d.id, horsegpt.user_of_link(d.sender_link), horsegpt.safe_name(horsegpt.user_of_link(d.sender_link)),
         d.sender_link = horsegpt_lockbox.my_link(), d.body, d.created_at
  from horsegpt_lockbox.group_messages d
  where d.group_id = p_group and horsegpt.in_group(p_group)
    and (d.hidden_at is null or d.sender_link = horsegpt_lockbox.my_link())
    and horsegpt.account_active(horsegpt.user_of_link(d.sender_link))
    and not horsegpt.blocked_either(horsegpt.user_of_link(d.sender_link))
    and (d.sender_link = horsegpt_lockbox.my_link() or horsegpt.group_shows(p_group, horsegpt.user_of_link(d.sender_link)))
    and d.created_at < coalesce(p_before, 'infinity'::timestamptz)
  order by d.created_at desc
  limit greatest(1, least(coalesce(p_limit, 50), 200));
$function$;
CREATE OR REPLACE FUNCTION horsegpt.dm_threads()
 RETURNS TABLE(thread_id uuid, other_user uuid, other_name text, last_message_at timestamp with time zone, preview text, unread integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select t.id, o.uid, horsegpt.display_name(o.uid), t.last_message_at,
         (select left(coalesce(d.body, '[attachment]'), 120) from horsegpt_lockbox.dm_messages d
          where d.thread_id = t.id and (d.hidden_at is null or d.sender_link = me.link_id) order by d.created_at desc limit 1),
         (select count(*)::int from horsegpt_lockbox.dm_messages d
          where d.thread_id = t.id and d.sender_link <> me.link_id and d.hidden_at is null
            and d.created_at > coalesce(me.last_read_at, '-infinity'::timestamptz))
  from horsegpt_lockbox.dm_members me
  join horsegpt_lockbox.dm_threads t on t.id = me.thread_id
  cross join lateral (select horsegpt.user_of_link(m.link_id) uid from horsegpt_lockbox.dm_members m
                      where m.thread_id = t.id and m.link_id <> me.link_id limit 1) o
  where me.link_id = horsegpt_lockbox.my_link() and not horsegpt.blocked_by_me(o.uid)
  order by t.last_message_at desc limit 200;
$function$;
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
drop function if exists horsegpt._msg_muted_until(uuid, uuid);
drop function if exists horsegpt._msg_card_words(jsonb);
drop function if exists horsegpt._msg_covers(text, uuid, uuid);
drop function if exists horsegpt._msg_shows(text, uuid, uuid);
