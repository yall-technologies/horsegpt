-- Social, second part, together with the apps before it: the five functions they share, each as it stands in 20261226170100, 170200, 170500 and 190000 with the Social lines added.
-- 1) A linked parent's list: a post without a name keeps its writer to itself here too. What Messages keeps for a parent stays as it was.
-- 2) "Download my data" holds what posts carry and what goes on around them (social_my_data).
-- 3) The chat of a group for paying members is closed to whoever stopped paying, in Messages too, like its posts and files.
-- The rest of each function is unchanged. No place in the horse merge is used: nothing here is kept on a horse.
-- Additive; changes no saved row.
-- Undo: web/supabase/undo/UNDO_20261227010900_horsegpt_social_joined.sql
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
    with chats as materialized (select * from horsegpt._parent_chats(p_teen))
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
      select 'group_message', g.created_at, g.group_id, left(case when x.deleted_at is null then coalesce(g.body, '') else horsegpt._kept_words(g.body) end, 500)
        from horsegpt_lockbox.group_messages g left join horsegpt_lockbox.msg_extras x on x.message_id = g.id where g.sender_link = v_t
      union all
      select 'group_message_received', g.created_at, g.group_id,
             left(horsegpt.safe_name(horsegpt.user_of_link(g.sender_link)) || ': ' || case when x.deleted_at is null then coalesce(g.body, '') else horsegpt._kept_words(g.body) end, 500)
        from horsegpt_lockbox.group_messages g left join horsegpt_lockbox.msg_extras x on x.message_id = g.id
        join chats gm on gm.chat = g.group_id and gm.kind = 'group' and g.created_at <= gm.until
       where g.sender_link <> v_t and (g.hidden_at is null or x.deleted_at is not null)
      union all
      select case when p.author = p_teen then 'group_message' else 'group_message_received' end, p.created_at, p.group_id,
             left(horsegpt.safe_name(p.author) || ': ' || coalesce(p.body, ''), 500)
        from horsegpt.group_posts p
        join chats gm on gm.chat = p.group_id and gm.kind = 'group' and p.created_at <= gm.until
       where p.hidden_at is null
      union all
      select 'group_message_received', p.created_at, p.group_id, left(case when horsegpt.post_nameless(p.id) then 'A group member' else horsegpt.safe_name(p.author) end || ': ' || coalesce(p.body, 'Photo or video'), 500)
        from horsegpt.posts p join chats gm on gm.chat = p.group_id and gm.kind = 'group' and p.created_at <= gm.until
       where p.state = 'live' and p.hidden_at is null and p.author <> p_teen
      union all
      select case when m.sender_id = p_teen then 'group_message' else 'group_message_received' end, m.created_at, m.barn_id,
             left(horsegpt.safe_name(m.sender_id) || ': ' || m.body, 500)
        from horsegpt.barn_messages m
       where m.to_user_id is null and (m.sender_id = p_teen or exists (select 1 from chats c where c.chat = m.barn_id and c.kind = 'barn' and m.created_at <= c.until))
      union all
      select 'direct_message', d.created_at, d.thread_id, left(case when x.deleted_at is null then coalesce(d.body, '') else horsegpt._kept_words(d.body) end, 500)
        from horsegpt_lockbox.dm_messages d left join horsegpt_lockbox.msg_extras x on x.message_id = d.id where d.sender_link = v_t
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

create or replace function horsegpt.social_my_data() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if v_me is null then return '{}'; end if;
  return jsonb_build_object(
    'post_extras', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.post_extras x join horsegpt.posts p on p.id = x.post_id where p.author = v_me), '[]'),
    'lives', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.post_lives x join horsegpt.posts p on p.id = x.post_id where p.author = v_me), '[]'),
    'post_sets', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id' || jsonb_build_object('posts', (select jsonb_agg(i.post_id) from horsegpt.post_set_items i where i.set_id = x.id))) from horsegpt.post_sets x where x.owner_id = v_me), '[]'),
    'shared_folders_joined', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.post_set_people x where x.user_id = v_me), '[]'),
    'post_parts', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.post_people x where x.user_id = v_me), '[]'),
    'friend_requests', coalesce((select jsonb_agg(jsonb_build_object('by_me', x.from_id = v_me, 'other', horsegpt.display_name(case when x.from_id = v_me then x.to_id else x.from_id end), 'at', x.asked_at, 'answered', case when x.answered in ('yes', 'taken_back') or x.to_id = v_me then x.answered end)) from horsegpt.friend_asks x where v_me in (x.from_id, x.to_id)), '[]'),
    'post_notes', coalesce((select jsonb_agg(to_jsonb(x) - 'author') from horsegpt.post_notes x where x.author = v_me), '[]'),
    'post_note_votes', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.post_note_votes x where x.user_id = v_me), '[]'),
    'post_boosts', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.post_boosts x where x.user_id = v_me), '[]'),
    'page_links', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.social_links x where x.owner_id = v_me), '[]'),
    'feed_time', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.social_days x where x.user_id = v_me), '[]'));
end $$;
revoke all on function horsegpt.social_my_data() from public, anon, authenticated;

CREATE OR REPLACE FUNCTION horsegpt.my_data_export()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_link uuid := horsegpt_lockbox.my_link();
begin
  if v_link is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  return jsonb_build_object(
    'exported_at', now(),
    'account', (select to_jsonb(a) - 'invite_id' from horsegpt.accounts a where a.user_id = v_me),
    'login_email', (select u.email from auth.users u where u.id = v_me),
    'setup_answers', coalesce((select jsonb_agg(to_jsonb(s) - 'user_id') from horsegpt.setup_answers s where s.user_id = v_me), '[]'),
    'add_later', coalesce((select jsonb_agg(to_jsonb(s) - 'user_id') from horsegpt.add_later s where s.user_id = v_me), '[]'),
    'pages', coalesce((select jsonb_agg(to_jsonb(p)) from horsegpt.profiles p where p.owner_id = v_me), '[]'),
    'horses', coalesce((select jsonb_agg(to_jsonb(an)) from horsegpt.animals an where an.owner_id = v_me), '[]'),
    'follows', coalesce((select jsonb_agg(to_jsonb(f) - 'follower') from horsegpt.follows f where f.follower = v_me), '[]'),
    'posts', coalesce((select jsonb_agg(to_jsonb(p)) from horsegpt.posts p where p.author = v_me), '[]'),
    'comments', coalesce((select jsonb_agg(to_jsonb(c)) from horsegpt.post_comments c where c.author = v_me), '[]'),
    'saved_posts', coalesce((select jsonb_agg(to_jsonb(s) - 'user_id') from horsegpt.post_saves s where s.user_id = v_me), '[]'),
    'lists', coalesce((select jsonb_agg(jsonb_build_object('name', l.name, 'people', (select jsonb_agg(horsegpt.display_name(lp.user_id)) from horsegpt.social_list_people lp where lp.list_id = l.id))) from horsegpt.social_lists l where l.owner_id = v_me), '[]'),
    'feed_choices', coalesce((select jsonb_agg(to_jsonb(c) - 'user_id') from horsegpt.feed_choices c where c.user_id = v_me), '[]'),
    'poll_votes', coalesce((select jsonb_agg(to_jsonb(v) - 'user_id') from horsegpt.post_votes v where v.user_id = v_me), '[]'),
    'posts_seen', coalesce((select jsonb_agg(to_jsonb(v) - 'user_id') from horsegpt.post_views v where v.user_id = v_me), '[]'),
    'invites_sent', coalesce((select jsonb_agg(to_jsonb(i)) from horsegpt.my_invites() i), '[]'),
    'private_notes', coalesce((select jsonb_agg(to_jsonb(n) - 'link_id') from horsegpt_lockbox.private_notes n where n.link_id = v_link), '[]'),
    'chats', coalesce((select jsonb_agg(jsonb_build_object('title', c.title, 'created_at', c.created_at,
                 'messages', (select jsonb_agg(jsonb_build_object('role', m.role, 'content', m.content, 'at', m.created_at) order by m.created_at)
                              from horsegpt_lockbox.messages m where m.conversation_id = c.id)))
               from horsegpt_lockbox.conversations c where c.link_id = v_link), '[]'),
    'messages_sent', coalesce((select jsonb_agg(jsonb_build_object('thread', d.thread_id, 'body', d.body, 'at', d.created_at))
               from horsegpt_lockbox.dm_messages d where d.sender_link = v_link
                and not exists (select 1 from horsegpt_lockbox.msg_extras e where e.message_id = d.id and e.deleted_at is not null)), '[]'),
    'children', coalesce((select jsonb_agg(to_jsonb(ch)) from horsegpt.my_children() ch), '[]'))
  -- What Cash, My Horses, Results and the feed keep. On a shared horse: what I wrote. On my own horse: everything on it, but not what an earlier owner wrote on its tag, cards and alerts or was sent about it.
  || jsonb_build_object(
    'money_requests', coalesce((select jsonb_agg(to_jsonb(q) - 'idempotency_key' || jsonb_build_object('asked_by', horsegpt.display_name(q.asker_id), 'asked', horsegpt.display_name(q.payer_id))) from horsegpt.cash_requests q where v_me in (q.asker_id, q.payer_id)), '[]'),
    'bills_split', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.cash_splits x where x.owner_id = v_me), '[]'),
    'money_sent_and_received', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'from', horsegpt.display_name(c.from_owner_id), 'to', horsegpt.display_name(c.to_owner_id), 'kind', c.kind, 'amount_cents', c.amount_cents, 'note', c.note, 'status', c.status, 'at', c.created_at)) from horsegpt.cash_transfers c where v_me in (c.from_owner_id, c.to_owner_id)), '[]'),
    'horse_milestones', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_milestones x where (x.created_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_life', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_life x where (x.updated_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_tags', coalesce((select jsonb_agg(case when horsegpt.horse_held_by(x.animal_id, x.saved_by, 3) then to_jsonb(x) else to_jsonb(x) - array['note', 'contact_ids', 'vet_ids', 'picks_hidden', 'saved_by'] end) from horsegpt.horse_tags x where exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)), '[]'),
    'horse_tag_notes', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt_lockbox.horse_tag_notes x where x.for_owner = v_me and exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)), '[]'),
    'horse_alerts', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_alerts x where (x.created_by = v_me or (horsegpt.horse_alert_stands(x.id) and exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)))), '[]'),
    'horse_heights', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_heights x where (x.created_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_id_photos', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_id_photos x where (x.updated_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_lists', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' || jsonb_build_object('horses', (select jsonb_agg(i.animal_id) from horsegpt.horse_list_items i where i.list_id = x.id))) from horsegpt.horse_lists x where x.user_id = v_me), '[]'),
    'horse_cards', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_cards x where (x.created_by = v_me or (horsegpt.horse_card_stands(x.id) and exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)))), '[]'),
    'horse_page_visits', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_views x where (exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_people_contacts', coalesce((select jsonb_agg(to_jsonb(x) - 'saved_by') from horsegpt_lockbox.horse_person_contacts x where x.saved_by = v_me), '[]'),
    'horse_dna_tests', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_dna_tests x where (x.created_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_record_answers', coalesce((select jsonb_agg(to_jsonb(x) - 'answered_by') from horsegpt.horse_record_answers x where x.answered_by = v_me), '[]'),
    'horse_result_videos', coalesce((select jsonb_agg(to_jsonb(x) - 'tied_by') from horsegpt.horse_result_videos x where x.tied_by = v_me), '[]'),
    'horse_video_links', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_video_links x where (x.added_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_quiet_reminders', coalesce((select jsonb_agg(to_jsonb(x) - 'stopped_by') from horsegpt.horse_quiet_events x where x.stopped_by = v_me), '[]'),
    'horse_merges', coalesce((select jsonb_agg(to_jsonb(x) - 'merged_by') from horsegpt.horse_merges x where x.merged_by = v_me), '[]'),
    'result_marks', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_marks x where x.user_id = v_me), '[]'),
    'result_votes', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_votes x where x.user_id = v_me), '[]'),
    'result_favorites', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_favorites x where x.user_id = v_me), '[]'),
    'result_follows', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' - 'seen_keys' - 'told_keys') from horsegpt.result_follows x where x.user_id = v_me), '[]'),
    'result_guesses', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_guesses x where x.user_id = v_me), '[]'),
    'result_challenges_started', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.result_challenges x where x.owner_id = v_me), '[]'),
    'result_challenges_joined', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_challenge_entries x where x.user_id = v_me), '[]'),
    'result_videos', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_videos x where x.user_id = v_me), '[]'),
    'contact_shared_with', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.follow_contacts x where x.user_id = v_me), '[]'),
    'feed_settings', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.social_prefs x where x.user_id = v_me), '[]'),
    'comment_likes', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.comment_likes x where x.user_id = v_me), '[]'),
    'post_edits', coalesce((select jsonb_agg(to_jsonb(e)) from horsegpt.post_edits e join horsegpt.posts p on p.id = e.post_id where p.author = v_me), '[]'),
    'groups_joined', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.group_members x where x.user_id = v_me), '[]'))
  -- What Messages keeps: what I wrote, picked, saved and set, and what my pages answer by themselves. Other people's words are not mine to download.
  || jsonb_build_object(
    'group_messages_sent', coalesce((select jsonb_agg(jsonb_build_object('group', d.group_id, 'body', d.body, 'at', d.created_at)) from horsegpt_lockbox.group_messages d where d.sender_link = v_link and not exists (select 1 from horsegpt_lockbox.msg_extras e where e.message_id = d.id and e.deleted_at is not null)), '[]'),
    'barn_messages_sent', coalesce((select jsonb_agg(jsonb_build_object('barn', b.barn_id, 'body', b.body, 'at', b.created_at)) from horsegpt.barn_messages b where b.sender_id = v_me), '[]'),
    'message_files_and_replies', coalesce((select jsonb_agg(to_jsonb(e) - array['sender_link', 'client_id', 'pinned_by', 'deleted_at']) from horsegpt_lockbox.msg_extras e where e.sender_link = v_link and e.deleted_at is null and (exists (select 1 from horsegpt_lockbox.dm_messages d where d.id = e.message_id) or exists (select 1 from horsegpt_lockbox.group_messages d where d.id = e.message_id) or exists (select 1 from horsegpt.barn_messages d where d.id = e.message_id))), '[]'),
    'message_earlier_words', coalesce((select jsonb_agg(to_jsonb(w)) from horsegpt_lockbox.msg_edits w join horsegpt_lockbox.msg_extras e on e.message_id = w.message_id where e.sender_link = v_link and e.deleted_at is null and (exists (select 1 from horsegpt_lockbox.dm_messages d where d.id = e.message_id) or exists (select 1 from horsegpt_lockbox.group_messages d where d.id = e.message_id) or exists (select 1 from horsegpt.barn_messages d where d.id = e.message_id))), '[]'),
    'message_reactions', coalesce((select jsonb_agg(to_jsonb(x) - 'link_id') from horsegpt_lockbox.msg_reactions x where x.link_id = v_link), '[]'),
    'message_poll_votes', coalesce((select jsonb_agg(to_jsonb(x) - 'link_id') from horsegpt_lockbox.msg_votes x where x.link_id = v_link), '[]'),
    'messages_saved', coalesce((select jsonb_agg(to_jsonb(x) - 'link_id') from horsegpt_lockbox.msg_saved x where x.link_id = v_link), '[]'),
    'messages_for_later', coalesce((select jsonb_agg(to_jsonb(x) - 'link_id') from horsegpt_lockbox.msg_later x where x.link_id = v_link), '[]'),
    'chat_choices', coalesce((select jsonb_agg(to_jsonb(x) - array['link_id', 'typing_at']) from horsegpt_lockbox.msg_state x where x.link_id = v_link), '[]'),
    'message_settings', coalesce((select jsonb_agg(to_jsonb(x) - 'link_id') from horsegpt_lockbox.msg_prefs x where x.link_id = v_link), '[]'),
    'message_rules_for_a_child', coalesce((select jsonb_agg(jsonb_build_object('child', horsegpt.display_name(horsegpt.user_of_link(x.minor_link)), 'private_off', x.private_off, 'groups_off', x.groups_off, 'set_at', x.set_at)) from horsegpt_lockbox.minor_message_rules x where v_link in (x.minor_link, x.set_by)), '[]'),
    'page_automatic_replies', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt_lockbox.page_reply_setup x where exists (select 1 from horsegpt.profiles p where p.id = x.page_id and p.owner_id = v_me)), '[]'),
    'page_saved_replies', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt_lockbox.page_replies x where exists (select 1 from horsegpt.profiles p where p.id = x.page_id and p.owner_id = v_me)), '[]'),
    'page_updates_sent', coalesce((select jsonb_agg(to_jsonb(x) - 'author_link') from horsegpt_lockbox.page_message_updates x where x.author_link = v_link or exists (select 1 from horsegpt.profiles p where p.id = x.page_id and p.owner_id = v_me)), '[]'))
  -- What Horse Health keeps: how a record I wrote or own changed, my links and who opened them, asks and fever watches. A record its owner keeps to themselves stays out.
  || jsonb_build_object(
    'health_record_changes', coalesce((select jsonb_agg(to_jsonb(x) - 'changed_by') from horsegpt.care_record_history x where x.written_by = v_me or (not coalesce((x.before ->> 'only_me')::boolean, false) and exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'health_links', coalesce((select jsonb_agg(to_jsonb(x) - 'maker_id' - 'path' || jsonb_build_object(
        'opened', (select jsonb_agg(jsonb_build_object('what', v.what, 'at', v.seen_at)) from horsegpt.health_share_views v where v.share_id = x.id),
        'notes', (select jsonb_agg(to_jsonb(n) - 'share_id') from horsegpt.health_share_notes n where n.share_id = x.id))) from horsegpt.health_shares x where x.maker_id = v_me), '[]'),
    'health_asks', coalesce((select jsonb_agg(to_jsonb(x) - 'asker_id' - 'decided_by' || jsonb_build_object('asked_by', horsegpt.display_name(x.asker_id))) from horsegpt.health_asks x where x.asker_id = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)), '[]'),
    'health_watches', coalesce((select jsonb_agg(to_jsonb(x) - 'created_by') from horsegpt.health_watches x where x.created_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)), '[]'))
  || horsegpt.social_my_data();
end $function$;

-- Is this member of the group in it today? Only a group for paying members asks more than being on its list; its owner and admins always are.
create or replace function horsegpt.group_paid(p_group uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.groups g where g.id = p_group and (not g.members_only or horsegpt.pays_member(g.owner_id, p_user)
    or exists (select 1 from horsegpt.group_members m where m.group_id = g.id and m.user_id = p_user and m.role in ('owner', 'admin'))));
$$;
revoke all on function horsegpt.group_paid(uuid, uuid) from public, anon, authenticated;

create or replace function horsegpt._msg_kind(p_user uuid, p_chat uuid) returns text language sql stable security definer set search_path = '' as $$
  select case
    when not horsegpt.account_active(p_user) then null
    when d.id is not null then case when d.page_id is null and d.page_link is null then 'direct' else 'page' end
    when exists (select 1 from horsegpt.group_members g where g.group_id = p_chat and g.user_id = p_user and g.status = 'active' and horsegpt.group_paid(p_chat, p_user)) then 'group'
    when horsegpt._barn_access(p_user, p_chat, 'team') then 'barn' end
  from (select 1) one
  left join lateral (select t.id, t.page_id, t.page_link from horsegpt_lockbox.dm_threads t
     join horsegpt_lockbox.dm_members m on m.thread_id = t.id and m.link_id = horsegpt._msg_link(p_user)
    where t.id = p_chat) d on true;
$$;

create or replace function horsegpt._msg_people(p_chat uuid) returns setof uuid language sql stable security definer set search_path = '' as $$
  select u.id from (
    select l.user_id as id from horsegpt_lockbox.dm_members m join horsegpt_lockbox.links l on l.link_id = m.link_id where m.thread_id = p_chat
    union select g.user_id from horsegpt.group_members g where g.group_id = p_chat and g.status = 'active' and horsegpt.group_paid(p_chat, g.user_id)
    union select b.user_id from horsegpt.barn_members b where b.barn_id = p_chat and horsegpt._barn_access(b.user_id, p_chat, 'team')
    union select p.owner_id from horsegpt.profiles p where p.id = p_chat and p.kind in ('farm', 'business')) u
  where horsegpt.account_active(u.id);
$$;

create or replace function horsegpt._msg_mine() returns table (chat uuid, kind text, title text, other_id uuid, page_id uuid, my_page boolean, state text, link text, photo text, at timestamptz)
language sql stable security definer set search_path = '' as $$
  select t.id, case when t.page_id is null and t.page_link is null then 'direct' else 'page' end,
         coalesce(n.nickname, case when (t.page_id is not null or t.page_link is not null) and t.page_link is distinct from me.link_id then coalesce(p.name, 'Closed page') end, horsegpt.display_name(o.uid), 'Member'),
         o.uid, t.page_id, coalesce(t.page_link = me.link_id and p.owner_id = (select auth.uid()), false), me.state, p.slug,
         case when t.page_id is null and t.page_link is null then (select a.photo_path from horsegpt.accounts a where a.user_id = o.uid and a.status = 'active' and horsegpt.field_visible(o.uid, 'photo'))
              when t.page_link is distinct from me.link_id then p.photo_path end, t.last_message_at
    from horsegpt_lockbox.dm_members me join horsegpt_lockbox.dm_threads t on t.id = me.thread_id
    cross join lateral (select horsegpt.user_of_link(m.link_id) as uid from horsegpt_lockbox.dm_members m where m.thread_id = t.id and m.link_id <> me.link_id limit 1) o
    left join horsegpt.profiles p on p.id = t.page_id
    left join horsegpt_lockbox.msg_state n on n.chat = t.id and n.link_id = me.link_id
   where me.link_id = horsegpt_lockbox.my_link() and horsegpt.is_member() and me.state <> 'declined' and not horsegpt.blocked_by_me(o.uid)
  union all
  select g.id, 'group', g.name, null, null, false, 'accepted', g.slug, null, coalesce(m.joined_at, g.created_at)
    from horsegpt.group_members m join horsegpt.groups g on g.id = m.group_id
   where m.user_id = (select auth.uid()) and m.status = 'active' and horsegpt.group_paid(g.id, m.user_id) and horsegpt.is_member() and horsegpt.group_visible(g.id)
  union all
  select b.id, 'barn', b.name, null, b.id, b.owner_id = (select auth.uid()), 'accepted', b.slug, b.photo_path, b.created_at
    from (select p.* from horsegpt.profiles p where p.owner_id = (select auth.uid()) and p.kind in ('farm', 'business')
          union select p.* from horsegpt.profiles p join horsegpt.barn_members m on m.barn_id = p.id and m.user_id = (select auth.uid())) b
   where horsegpt.is_member() and horsegpt._barn_access((select auth.uid()), b.id, 'team')
     and (exists (select 1 from horsegpt.barn_messages x where x.barn_id = b.id and x.to_user_id is null)
          or exists (select 1 from horsegpt._msg_people(b.id) as w (id) where w.id <> (select auth.uid())));
$$;
