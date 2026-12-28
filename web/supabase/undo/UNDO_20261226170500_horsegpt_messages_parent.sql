-- Undo: take these Messages functions away. Put the older code back first. No saved message changes.
-- The function as it was before.
CREATE OR REPLACE FUNCTION horsegpt.guardian_teen_activity(p_teen uuid, p_limit integer DEFAULT 100)
 RETURNS TABLE(kind text, at timestamp with time zone, ref uuid, detail text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_t uuid := horsegpt.guardian_teen_link(p_teen); v_n int := greatest(1, least(coalesce(p_limit, 100), 500));
begin
  if v_t is null then raise exception 'HG_NOT_PARENT: only a linked parent can see this' using errcode = '42501'; end if;
  insert into horsegpt_lockbox.guardian_views (guardian_link, minor_link, what) values (horsegpt_lockbox.my_link(), v_t, 'activity');
  return query
    -- The newest of each kind, so a busy group never pushes who the teen follows off the page.
    select y.kind, y.at, y.ref, y.detail from (
     select x.*, row_number() over (partition by x.kind order by x.at desc) as nth from (
      select 'follows'::text as kind, f.created_at as at, f.target_id as ref,
             f.target_kind || ': ' || coalesce((select a.first_name || ' ' || a.last_name from horsegpt.accounts a
                                                where f.target_kind = 'member' and a.user_id = f.target_id),
                                               (select p.name from horsegpt.profiles p where p.id = f.target_id), '') as detail
        from horsegpt.follows f where f.follower = p_teen
      union all
      select 'followed_by', f.created_at, f.follower,
             coalesce((select a.first_name || ' ' || a.last_name from horsegpt.accounts a where a.user_id = f.follower), '')
        from horsegpt.follows f where f.target_kind = 'member' and f.target_id = p_teen
      union all
      select 'post', p.created_at, p.id, case when p.kind = 'story' then 'Story: ' else '' end || case when p.state in ('draft', 'scheduled', 'archived', 'deleted') then '(' || p.state || ') ' else '' end
             || left(coalesce(p.body, 'Photo or video'), 500) from horsegpt.posts p where p.author = p_teen
      union all
      select 'comment', c.created_at, c.post_id, left(c.body, 500) from horsegpt.post_comments c where c.author = p_teen
      union all
      select 'comment_received', c.created_at, c.post_id, left(horsegpt.safe_name(c.author) || ': ' || c.body, 500)
        from horsegpt.post_comments c join horsegpt.posts p on p.id = c.post_id where p.author = p_teen and c.author <> p_teen and c.hidden_at is null
      union all
      select 'group_message', g.created_at, g.group_id, left(coalesce(g.body, ''), 500)
        from horsegpt_lockbox.group_messages g where g.sender_link = v_t
      union all
      select 'group_message_received', g.created_at, g.group_id,
             left(horsegpt.safe_name(horsegpt.user_of_link(g.sender_link)) || ': ' || coalesce(g.body, ''), 500)
        from horsegpt_lockbox.group_messages g
        join horsegpt.group_members gm on gm.group_id = g.group_id and gm.user_id = p_teen and gm.status = 'active'
       where g.sender_link <> v_t and g.hidden_at is null
      union all
      select case when p.author = p_teen then 'group_message' else 'group_message_received' end, p.created_at, p.group_id,
             left(horsegpt.safe_name(p.author) || ': ' || coalesce(p.body, ''), 500)
        from horsegpt.group_posts p
        join horsegpt.group_members gm on gm.group_id = p.group_id and gm.user_id = p_teen and gm.status = 'active'
       where p.hidden_at is null
      union all
      select 'group_message_received', p.created_at, p.group_id, left(horsegpt.safe_name(p.author) || ': ' || coalesce(p.body, 'Photo or video'), 500)
        from horsegpt.posts p join horsegpt.group_members gm on gm.group_id = p.group_id and gm.user_id = p_teen and gm.status = 'active'
       where p.state = 'live' and p.hidden_at is null and p.author <> p_teen
      union all
      select case when m.sender_id = p_teen then 'group_message' else 'group_message_received' end, m.created_at, m.barn_id,
             left(horsegpt.safe_name(m.sender_id) || ': ' || m.body, 500)
        from horsegpt.barn_messages m
       where m.to_user_id is null and (m.sender_id = p_teen or horsegpt._barn_access(p_teen, m.barn_id, 'team'))
      union all
      select 'direct_message', d.created_at, d.thread_id, left(coalesce(d.body, ''), 500)
        from horsegpt_lockbox.dm_messages d where d.sender_link = v_t
      union all
      select case when b.sender_id = p_teen then 'direct_message' else 'direct_message_received' end, b.created_at, b.thread_id,
             left(horsegpt.safe_name(case when t.member_a = p_teen then t.member_b else t.member_a end) || ': ' || b.body, 500)
        from horsegpt.barnline_messages b join horsegpt.barnline_threads t on t.id = b.thread_id
       where p_teen in (t.member_a, t.member_b)
      union all
      select case when m.sender_id = p_teen then 'direct_message' else 'direct_message_received' end, m.created_at, m.barn_id,
             left(horsegpt.safe_name(case when m.sender_id = p_teen then m.to_user_id else m.sender_id end) || ': ' || m.body, 500)
        from horsegpt.barn_messages m where m.to_user_id is not null and p_teen in (m.sender_id, m.to_user_id)
      union all
      -- What was taken away while the teen was part of it. A private chat shows the other side's messages on its own page.
      select case when k.place = 'dm' or k.to_user is not null then 'direct_message' else 'group_message' end || case when k.sender_link = v_t then '' else '_received' end, k.created_at, k.chat,
             left(horsegpt.safe_name(horsegpt.user_of_link(k.sender_link)) || ': ' || horsegpt._kept_words(k.body), 500)
        from horsegpt_lockbox.msg_removed k where v_t = any (k.minors) and (k.place <> 'dm' or k.sender_link = v_t)
      union all
      select case when p_teen = r.asker_id then 'money_request' else 'money_request_received' end, r.created_at, r.id,
             left(horsegpt.safe_name(case when p_teen = r.asker_id then r.payer_id else r.asker_id end) || ': ' || horsegpt.cash_dollars(r.amount_cents) || coalesce(', ' || r.note, ''), 500)
        from horsegpt.cash_requests r where p_teen in (r.asker_id, r.payer_id)
      union all
      select case when p_teen = c.from_owner_id then 'money_sent' else 'money_received' end, c.finished_at, c.id,
             left(horsegpt.safe_name(case when p_teen = c.from_owner_id then c.to_owner_id else c.from_owner_id end) || ': ' || horsegpt.cash_dollars(c.amount_cents) || coalesce(', ' || c.note, ''), 500)
        from horsegpt.cash_transfers c where p_teen in (c.from_owner_id, c.to_owner_id) and c.accepted_at is not null and c.status = 'released'
     ) x) y where y.nth <= v_n order by y.at desc;
end $function$;
drop trigger if exists barn_members_left on horsegpt.barn_members;
drop trigger if exists group_members_left on horsegpt.group_members;
-- Functions
drop function if exists horsegpt.guardian_msg_rules_set(uuid, boolean, boolean);
drop function if exists horsegpt.guardian_msg_rules(uuid);
drop function if exists horsegpt.guardian_msg_list(uuid, uuid, timestamptz, int);
drop function if exists horsegpt.guardian_msg_chats(uuid);
drop function if exists horsegpt._parent_chats(uuid);
drop function if exists horsegpt.keep_left_chat();
drop function if exists horsegpt._in_team_chat(text, jsonb);
