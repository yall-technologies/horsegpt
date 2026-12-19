-- Undo for 20261219127000_horsegpt_messages_topics_communities.sql (Messages W28). Puts dm_thread_messages back to its
-- 20261219117000 body (every top-level post, no topics), removes the new functions, the setting and the switches.
-- The topic and community tables and dm_messages.topic_id stay (unused).
create or replace function horsegpt.dm_thread_messages(p_thread uuid, p_before timestamptz default null, p_limit integer default null,
                                            p_root uuid default null)
  returns table (id uuid, sender uuid, sender_name text, mine boolean, body text, attachments jsonb, card jsonb,
                 created_at timestamptz, hidden boolean, client_id uuid, transcript text, edited boolean, format text,
                 reply_to uuid, reply_name text, reply_body text, reactions jsonb, pinned boolean, saved boolean,
                 thread_replies integer)
  language sql stable security definer set search_path = ''
as $$
  with me as (select horsegpt_lockbox.my_link() l),
  page as (
    select d.* from horsegpt_lockbox.dm_messages d, me
    where d.thread_id = p_thread and horsegpt.dm_thread_access(p_thread)
      and (d.sender_link = me.l or not horsegpt.blocked_either(horsegpt.user_of_link(d.sender_link)))
      and (d.hidden_at is null or d.sender_link = me.l)
      and d.created_at < coalesce(p_before, 'infinity'::timestamptz)
      and (case when p_root is null then d.thread_root_id is null else d.thread_root_id = p_root or d.id = p_root end)
    order by d.created_at desc
    limit (select greatest(1, least(coalesce(p_limit, s), s)) from (select horsegpt.setting_int('messages_thread_page') s) x))
  select d.id, horsegpt.user_of_link(d.sender_link), horsegpt.safe_name(horsegpt.user_of_link(d.sender_link)),
         d.sender_link = me.l, d.body, d.attachments, d.card, d.created_at, d.hidden_at is not null,
         case when d.sender_link = me.l then d.client_id end, d.transcript, d.edited_at is not null, d.format, d.reply_to_id,
         case when horsegpt.dm_message_ok(d.reply_to_id) is not null
              then horsegpt.safe_name(horsegpt.user_of_link(r.sender_link)) end,
         case when horsegpt.dm_message_ok(d.reply_to_id) is not null then left(coalesce(r.body, r.transcript, ''), 120) end,
         coalesce((select jsonb_agg(jsonb_build_object('emoji', g.emoji, 'count', g.n, 'mine', g.mine) order by g.n desc, g.emoji)
                   from (select a.emoji, count(*) n, bool_or(a.link_id = me.l) mine
                         from horsegpt_lockbox.dm_reactions a where a.message_id = d.id group by a.emoji) g), '[]'::jsonb),
         d.pinned_at is not null,
         exists (select 1 from horsegpt_lockbox.dm_saved s where s.message_id = d.id and s.link_id = me.l),
         (select count(*)::int from horsegpt_lockbox.dm_messages t
          where t.thread_root_id = d.id and t.hidden_at is null and p_root is null)
  from page d cross join me
  left join horsegpt_lockbox.dm_messages r on r.id = d.reply_to_id
  order by d.created_at desc;
$$;
drop function if exists horsegpt.communities_mine();
drop function if exists horsegpt.community_home(uuid);
drop function if exists horsegpt.community_group_set(uuid, uuid, boolean);
drop function if exists horsegpt.community_create(text, text, uuid);
drop function if exists horsegpt.dm_topic_post(uuid, text, uuid, text);
drop function if exists horsegpt.dm_topic_messages(uuid, timestamptz, integer);
drop function if exists horsegpt.dm_topics_list(uuid, text);
drop function if exists horsegpt.dm_topic_close(uuid, boolean);
drop function if exists horsegpt.dm_topic_create(uuid, text, text[]);
drop function if exists horsegpt.dm_topics_ok(uuid);
drop function if exists horsegpt.dm_messages_view(uuid, timestamptz, integer, uuid, uuid);
delete from horsegpt.feature_switches where key in ('messages_topics_on', 'messages_communities_on');
delete from horsegpt.system_settings where key = 'messages_topic_older_days';
drop policy if exists community_groups_select on horsegpt.community_groups;
drop policy if exists communities_select on horsegpt.chat_communities;
