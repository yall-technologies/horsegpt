-- My data: what the riding app keeps about a member goes in the download too. Replaces my_data_export with every line it had. Additive.
-- Undo: supabase/undo/UNDO_20261226020600_horsegpt_riding_my_data.sql
-- A long line with about 200 of its points, first to last. Read and counted once: one all-day track can hold thousands of points.
create or replace function horsegpt._line_short(p_line jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  with pts as materialized (
    select c.v, c.i from jsonb_array_elements(case when jsonb_typeof(p_line -> 'coordinates') = 'array' then p_line -> 'coordinates' else '[]'::jsonb end) with ordinality c(v, i)),
  size as materialized (select count(*) n from pts)
  select jsonb_build_object('type', 'LineString', 'points', (select n from size), 'coordinates', coalesce((
    select jsonb_agg(pts.v order by pts.i) from pts, size
    where pts.i = size.n or (pts.i - 1) % greatest(ceil(size.n / 200.0)::int, 1) = 0), '[]'::jsonb));
$$;
revoke all on function horsegpt._line_short(jsonb) from public, anon, authenticated;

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
               from horsegpt_lockbox.dm_messages d where d.sender_link = v_link), '[]'),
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
  -- Riding. Lines are left out or shortened: one ride can hold thousands of points, and the whole download has to fit in one answer.
  || jsonb_build_object(
    'rides', coalesce((select jsonb_agg(to_jsonb(x) - 'rider_id' - 'route' || jsonb_build_object('has_line', x.route is not null)) from horsegpt.training_logs x where x.rider_id = v_me), '[]'),
    'riding_goals', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.rider_goals x where x.user_id = v_me), '[]'),
    'training_plans', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.training_plans x where x.user_id = v_me), '[]'),
    'training_plan_days', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.plan_checkins x where x.user_id = v_me), '[]'),
    'ride_heart', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' - 'samples') from horsegpt.ride_heart x where x.user_id = v_me), '[]'),
    'arena_runs', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' - 'path') from horsegpt.ride_runs x where x.user_id = v_me), '[]'),
    'day_tracks', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' || jsonb_build_object('route', horsegpt._line_short(x.route))) from horsegpt.ride_tracks x where x.user_id = v_me), '[]'),
    'ride_routes', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' || jsonb_build_object('line', horsegpt._line_short(x.line))) from horsegpt.ride_routes x where x.user_id = v_me), '[]'),
    'trail_reports', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.trail_reports x where x.user_id = v_me), '[]'),
    'ride_places', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.ride_places x where x.user_id = v_me), '[]'),
    'ride_markers', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.ride_markers x where x.user_id = v_me), '[]'),
    'ride_devices', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.ride_devices x where x.user_id = v_me), '[]'),
    'ride_lists', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.ride_lists x where x.user_id = v_me), '[]'),
    'ride_settings', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.ride_prefs x where x.user_id = v_me), '[]'),
    'ride_badges', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.ride_awards x where x.user_id = v_me), '[]'),
    'ride_kudos_given', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.ride_kudos x where x.user_id = v_me), '[]'),
    'ride_comments', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.ride_comments x where x.user_id = v_me), '[]'),
    'ride_challenges_started', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.ride_challenges x where x.user_id = v_me), '[]'),
    'ride_challenges_joined', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.ride_challenge_people x where x.user_id = v_me), '[]'),
    'live_links', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' - 'token') from horsegpt.ride_live_links x where x.user_id = v_me), '[]'),
    'rides_note', 'The full line and heart rate of a ride are in its own file: open the ride and tap Download. Long tracks and saved routes have a shortened line here.');
end $function$;
