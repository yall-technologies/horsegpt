-- A linked parent sees their teen's travel too: trips shared, check-ins, and the hauling board. Every line that was there stays.
-- AT A JOIN: other apps write this function too. Keep every app's lines.
-- Undo: supabase/undo/UNDO_20261226060500_horsegpt_travel_parents.sql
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
      select case when p_teen = r.asker_id then 'money_request' else 'money_request_received' end, r.created_at, r.id,
             left(horsegpt.safe_name(case when p_teen = r.asker_id then r.payer_id else r.asker_id end) || ': ' || horsegpt.cash_dollars(r.amount_cents) || coalesce(', ' || r.note, ''), 500)
        from horsegpt.cash_requests r where p_teen in (r.asker_id, r.payer_id)
      union all
      select case when p_teen = c.from_owner_id then 'money_sent' else 'money_received' end, c.finished_at, c.id,
             left(horsegpt.safe_name(case when p_teen = c.from_owner_id then c.to_owner_id else c.from_owner_id end) || ': ' || horsegpt.cash_dollars(c.amount_cents) || coalesce(', ' || c.note, ''), 500)
        from horsegpt.cash_transfers c where p_teen in (c.from_owner_id, c.to_owner_id) and c.accepted_at is not null and c.status = 'released'
      union all
      -- Travel: who the teen shares a trip with and who asked them along, check-ins both ways, and the hauling board with its words and places.
      -- Somebody else's check-in shows here as the teen sees it: words and place only from a person the teen may talk to, and no name across a block.
      select case when t.created_by = p_teen then 'trip_share' else 'trip_share_received' end, p.created_at, t.id,
             left(concat_ws(', ', horsegpt.travel_name(case when t.created_by = p_teen then p.user_id else t.created_by end), t.title, t.destination, 'leaving ' || t.leave_on, p.role, p.status), 500)
        from horsegpt.trip_people p join horsegpt.trips t on t.id = p.trip_id where p.user_id is not null and p_teen in (t.created_by, p.user_id)
      union all
      select case when u.user_id = p_teen then 'trip_checkin' else 'trip_checkin_received' end, u.created_at, u.trip_id,
             left(concat_ws(', ', case when u.user_id <> p_teen and not horsegpt._travel_blocked(p_teen, u.user_id) then horsegpt.travel_name(u.user_id) end, t.title, replace(u.kind, '_', ' '),
                  case when s.ok then u.body end, case when s.ok then 'at ' || u.lat || ' ' || u.lng end), 800)
        from horsegpt.trip_updates u join horsegpt.trips t on t.id = u.trip_id cross join lateral (select horsegpt._travel_pair_ok(p_teen, u.user_id) as ok) s
       where u.user_id = p_teen or horsegpt._trip_role_of(u.trip_id, p_teen) is not null
      union all
      select case when r.sent_by = p_teen then 'haul_request' else 'haul_request_received' end, r.updated_at, r.id,
             left(concat_ws(', ', horsegpt.travel_name(case when r.rider = p_teen then r.hauler else r.rider end), r.status, 'pick up: ' || r.pickup_place, 'take to: ' || r.dropoff_place, r.message, horsegpt.cash_dollars(r.quote_cents), r.quote_note), 2500)
        from horsegpt.haul_requests r where p_teen in (r.hauler, r.rider)
      union all
      select 'haul_post', h.created_at, h.id, left(concat_ws(', ', case h.kind when 'need_ride' then 'Needs a ride' else 'Has room' end, concat_ws(' ', h.from_city, h.from_state) || ' to ' || concat_ws(' ', h.to_city, h.to_state), 'leaving ' || h.leave_on, h.notes), 1500)
        from horsegpt.haul_posts h where h.created_by = p_teen
      union all
      select case when v.by_user = p_teen then 'haul_review' else 'haul_review_received' end, v.updated_at, v.request_id,
             left(concat_ws(', ', horsegpt.travel_name(case when v.by_user = p_teen then v.about_user else v.by_user end), v.stars || ' of 5 stars', v.body), 1200) from horsegpt.haul_reviews v where p_teen in (v.by_user, v.about_user)
      union all
      select 'stop_review', v.updated_at, v.stop_id, left(concat_ws(', ', (select s.name from horsegpt.travel_stops s where s.id = v.stop_id), v.stars || ' of 5 stars', v.body), 1200) from horsegpt.stop_reviews v where v.user_id = p_teen
     ) x) y where y.nth <= v_n order by y.at desc;
end $function$;
