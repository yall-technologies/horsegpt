-- The video app together with the apps before it.
-- 1) When an owner puts two copies of a horse together, its filmed runs and event clips go with it, and come back if it is taken apart.
--    In group 6's shared file the merge places here (46, 47) become 65 and 66.
-- 2) "Download my data" holds what the video app keeps about a member (video_my_data).
-- 3) A filmed run is also a line in the training log, so Riding's shared-ride card, list and boards follow who may open the run.
-- 4) Only the rider moves the log of a filmed run to another horse. Putting two copies of a horse together still moves it.
-- 5) A plain ride takes a video from the horse's care files again; a filmed run takes only its rider's own. Video's file addresses follow the plain address rule.
-- The rest of each function is unchanged. Changes no saved row. Undo: web/supabase/undo/UNDO_20261226235900_horsegpt_video_joined.sql
create or replace function horsegpt.horse_merge_lines(p_animal uuid)
returns table (place int, home text, line uuid) language sql stable security definer set search_path = '' as $$
  select 0, 'animal_photos', x.id from horsegpt.animal_photos x where x.animal_id = p_animal
  union all select 1, 'animal_parentage', x.row_uuid from horsegpt.animal_parentage x where x.animal_id = p_animal
  union all select 2, 'animal_parentage.parent_animal_id', x.row_uuid from horsegpt.animal_parentage x where x.parent_animal_id = p_animal
  union all select 3, 'calendar_event_animals', x.row_uuid from horsegpt.calendar_event_animals x where x.animal_id = p_animal
  union all select 4, 'calendar_events', x.id from horsegpt.calendar_events x where x.animal_id = p_animal
  union all select 5, 'care_records', x.id from horsegpt.care_records x where x.animal_id = p_animal
  union all select 6, 'equipment', x.id from horsegpt.equipment x where x.animal_id = p_animal
  union all select 7, 'expense_splits', x.row_uuid from horsegpt.expense_splits x where x.animal_id = p_animal
  union all select 8, 'expenses', x.id from horsegpt.expenses x where x.animal_id = p_animal
  union all select 9, 'feed_plans', x.id from horsegpt.feed_plans x where x.animal_id = p_animal
  union all select 10, 'goals', x.id from horsegpt.goals x where x.animal_id = p_animal
  union all select 11, 'horse_dna_tests', x.id from horsegpt.horse_dna_tests x where x.animal_id = p_animal
  union all select 12, 'horse_heights', x.id from horsegpt.horse_heights x where x.animal_id = p_animal
  union all select 13, 'horse_id_photos', x.id from horsegpt.horse_id_photos x where x.animal_id = p_animal
  union all select 14, 'horse_life', x.id from horsegpt.horse_life x where x.animal_id = p_animal
  union all select 15, 'horse_list_items', x.id from horsegpt.horse_list_items x where x.animal_id = p_animal
  union all select 16, 'horse_milestones', x.id from horsegpt.horse_milestones x where x.animal_id = p_animal
  union all select 17, 'horse_quiet_events', x.id from horsegpt.horse_quiet_events x where x.animal_id = p_animal
  union all select 18, 'horse_result_videos', x.id from horsegpt.horse_result_videos x where x.animal_id = p_animal
  union all select 19, 'known_facts', x.id from horsegpt.known_facts x where x.animal_id = p_animal
  union all select 20, 'medication_plans', x.id from horsegpt.medication_plans x where x.animal_id = p_animal
  union all select 21, 'pedigree_notes', x.id from horsegpt.pedigree_notes x where x.animal_id = p_animal
  union all select 22, 'place_assignments', x.id from horsegpt.place_assignments x where x.animal_id = p_animal
  union all select 23, 'program_enrollments', x.id from horsegpt.program_enrollments x where x.animal_id = p_animal
  union all select 24, 'results', x.id from horsegpt.results x where x.animal_id = p_animal
  union all select 25, 'rider_goals', x.id from horsegpt.rider_goals x where x.animal_id = p_animal
  union all select 26, 'show_day_plans', x.id from horsegpt.show_day_plans x where x.animal_id = p_animal
  union all select 27, 'standings', x.id from horsegpt.standings x where x.animal_id = p_animal
  union all select 28, 'training_logs', x.id from horsegpt.training_logs x where x.animal_id = p_animal
  union all select 29, 'training_plans', x.id from horsegpt.training_plans x where x.animal_id = p_animal
  union all select 30, 'uploads', x.id from horsegpt.uploads x where x.animal_id = p_animal
  union all select 31, 'watches', x.id from horsegpt.watches x where x.animal_id = p_animal
  union all select 32, 'animal_identifiers', x.id from horsegpt_lockbox.animal_identifiers x where x.animal_id = p_animal
  union all select 33, 'chat_documents', x.id from horsegpt_lockbox.chat_documents x where x.animal_id = p_animal
  union all select 34, 'horse_video_links', x.id from horsegpt.horse_video_links x where x.animal_id = p_animal
  union all select 35, 'result_marks', x.id from horsegpt.result_marks x where x.animal_id = p_animal
  union all select 36, 'care_record_history', x.id from horsegpt.care_record_history x where x.animal_id = p_animal
  union all select 37, 'health_shares', x.id from horsegpt.health_shares x where x.animal_id = p_animal
  union all select 38, 'health_asks', x.id from horsegpt.health_asks x where x.animal_id = p_animal
  union all select 39, 'health_watches', x.id from horsegpt.health_watches x where x.animal_id = p_animal
  union all select 40, 'outside_entries', x.id from horsegpt.outside_entries x where x.animal_id = p_animal
  union all select 41, 'entry_requests', x.id from horsegpt.entry_requests x where x.to_animal = p_animal
  union all select 42, 'stall_cards', x.id from horsegpt.stall_cards x where x.animal_id = p_animal
  union all select 43, 'ride_tracks', x.id from horsegpt.ride_tracks x where x.animal_id = p_animal
  union all select 44, 'ride_devices', x.id from horsegpt.ride_devices x where x.animal_id = p_animal
  union all select 45, 'ride_live_links', x.id from horsegpt.ride_live_links x where x.animal_id = p_animal
  union all select 46, 'video_runs', x.id from horsegpt.video_runs x where x.animal_id = p_animal
  union all select 47, 'video_clips', x.id from horsegpt.video_clips x where x.animal_id = p_animal
  order by 1;
$$;

create or replace function horsegpt.horse_merge_move(p_home text, p_row uuid, p_from uuid, p_to uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_now uuid;
begin
  case p_home
    when 'animal_photos' then update horsegpt.animal_photos x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'animal_parentage' then update horsegpt.animal_parentage x set animal_id = p_to where x.row_uuid = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'animal_parentage.parent_animal_id' then update horsegpt.animal_parentage x set parent_animal_id = p_to where x.row_uuid = p_row and x.parent_animal_id = p_from returning x.parent_animal_id into v_now;
    when 'calendar_event_animals' then update horsegpt.calendar_event_animals x set animal_id = p_to where x.row_uuid = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'calendar_events' then update horsegpt.calendar_events x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'care_records' then update horsegpt.care_records x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'equipment' then update horsegpt.equipment x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'expense_splits' then update horsegpt.expense_splits x set animal_id = p_to where x.row_uuid = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'expenses' then update horsegpt.expenses x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'feed_plans' then update horsegpt.feed_plans x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'goals' then update horsegpt.goals x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'horse_dna_tests' then update horsegpt.horse_dna_tests x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'horse_heights' then update horsegpt.horse_heights x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'horse_id_photos' then update horsegpt.horse_id_photos x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'horse_life' then update horsegpt.horse_life x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'horse_list_items' then update horsegpt.horse_list_items x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'horse_milestones' then update horsegpt.horse_milestones x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'horse_quiet_events' then update horsegpt.horse_quiet_events x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'horse_result_videos' then update horsegpt.horse_result_videos x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'horse_video_links' then update horsegpt.horse_video_links x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'known_facts' then update horsegpt.known_facts x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'medication_plans' then update horsegpt.medication_plans x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'pedigree_notes' then update horsegpt.pedigree_notes x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'place_assignments' then update horsegpt.place_assignments x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'program_enrollments' then update horsegpt.program_enrollments x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'results' then update horsegpt.results x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'rider_goals' then update horsegpt.rider_goals x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'show_day_plans' then update horsegpt.show_day_plans x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'standings' then update horsegpt.standings x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'training_logs' then update horsegpt.training_logs x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'training_plans' then update horsegpt.training_plans x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'uploads' then update horsegpt.uploads x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'watches' then update horsegpt.watches x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'animal_identifiers' then update horsegpt_lockbox.animal_identifiers x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'chat_documents' then update horsegpt_lockbox.chat_documents x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'result_marks' then update horsegpt.result_marks x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'care_record_history' then update horsegpt.care_record_history x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'health_shares' then update horsegpt.health_shares x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'health_asks' then update horsegpt.health_asks x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'health_watches' then update horsegpt.health_watches x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'outside_entries' then update horsegpt.outside_entries x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'entry_requests' then update horsegpt.entry_requests x set to_animal = p_to where x.id = p_row and x.to_animal = p_from returning x.to_animal into v_now;
    when 'stall_cards' then update horsegpt.stall_cards x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'ride_tracks' then update horsegpt.ride_tracks x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'ride_devices' then update horsegpt.ride_devices x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'ride_live_links' then update horsegpt.ride_live_links x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'video_runs' then update horsegpt.video_runs x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'video_clips' then update horsegpt.video_clips x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    else return false;
  end case;
  return coalesce(v_now = p_to, false);
exception when unique_violation or check_violation or invalid_parameter_value then return false;
end $$;
revoke all on function horsegpt.horse_merge_lines(uuid), horsegpt.horse_merge_move(text, uuid, uuid, uuid) from public, anon, authenticated;

-- What the video app keeps about the signed-in member. Other people's words on their runs are not theirs to download; who moved a crossing is said only as "by me".
create or replace function horsegpt.video_my_data() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if v_me is null then return '{}'; end if;
  return jsonb_build_object(
    'filmed_runs', coalesce((select jsonb_agg(to_jsonb(x) - array['owner_id', 'audience_by', 'hidden_by'] || jsonb_build_object('crossings',
        (select jsonb_agg(to_jsonb(k) - array['id', 'run_id', 'edited_by'] order by k.at_ms) from horsegpt.video_run_marks k where k.run_id = x.id))) from horsegpt.video_runs x where x.owner_id = v_me), '[]'),
    'filmed_run_changes', coalesce((select jsonb_agg(to_jsonb(x) - 'by_user' || jsonb_build_object('by_me', x.by_user is not distinct from v_me)) from horsegpt.video_mark_edits x
        where x.by_user = v_me or exists (select 1 from horsegpt.video_runs r where r.id = x.run_id and r.owner_id = v_me)), '[]'),
    'filmed_run_ai_notes', coalesce((select jsonb_agg(to_jsonb(x) - 'asked_by') from horsegpt.video_run_notes x where x.asked_by = v_me), '[]'),
    'filmed_run_reports', coalesce((select jsonb_agg(to_jsonb(x) - array['reporter', 'closed_by']) from horsegpt.video_run_reports x where x.reporter = v_me), '[]'),
    'video_comments', coalesce((select jsonb_agg(to_jsonb(x) - 'author_id') from horsegpt.video_comments x where x.author_id = v_me), '[]'),
    'video_coaches', coalesce((select jsonb_agg(to_jsonb(x) - array['owner_id', 'coach_id'] || jsonb_build_object('coach', horsegpt.display_name(x.coach_id))) from horsegpt.video_shares x where x.owner_id = v_me), '[]'),
    'video_clips_claimed', coalesce((select jsonb_agg(to_jsonb(x) - 'claimed_by') from horsegpt.video_clips x where x.claimed_by = v_me), '[]'),
    'photo_and_video_looks', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.ai_reviews x where x.user_id = v_me), '[]'));
end $$;
revoke all on function horsegpt.video_my_data() from public, anon, authenticated;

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
  -- What Events and Entries keeps: what the member asked, sent, entered, paid, follows and set, and a timer's readings of their own runs.
  || horsegpt.events_my_data()
  -- What the Producer Office keeps: prize money they were handed, their series, sponsor asks, claims, notes, awards, scores and the notices they sent.
  || horsegpt.producer_my_data()
  -- What the Tools app keeps: stall card choices, arena and course layouts, and emergency contacts.
  || horsegpt.tools_my_data()
  -- What the riding app keeps: rides and saved runs, goals, plans, places, straps, sharing, and the member's choice of units.
  || horsegpt.riding_my_data()
  -- What the video app keeps: filmed runs, crossings moved, AI notes and looks, comments and voice notes, coaches, reports and event clips.
  || horsegpt.video_my_data();
end $function$;

-- A filmed run its rider keeps to themselves, or that staff took down, never counts on a board.
create or replace function horsegpt.video_log_private(p_log uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.video_runs r where r.log_id = p_log and (r.audience = 'only_me' or r.hidden_at is not null));
$$;
revoke all on function horsegpt.video_log_private(uuid) from public, anon, authenticated;

-- Which of these training logs are filmed runs I may open, for the ride log and the saved runs list. Their rows are the rider's own.
create or replace function horsegpt.video_logs_filmed(p_logs uuid[])
returns setof uuid language sql stable security definer set search_path = '' as $$
  select r.log_id from horsegpt.video_runs r where r.log_id = any(p_logs[1:500]) and horsegpt.video_run_open(r.id);
$$;
revoke all on function horsegpt.video_logs_filmed(uuid[]) from public, anon, authenticated;
grant execute on function horsegpt.video_logs_filmed(uuid[]) to authenticated;

-- Riding's own four, each with one more condition.
create or replace function horsegpt.ride_open(p_log uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and exists (
    select 1 from horsegpt.training_logs l where l.id = p_log and not horsegpt.video_log_locked(l.id) and (
      l.rider_id = (select auth.uid())
      or horsegpt.guardian_teen_link(l.rider_id) is not null
      or (l.visibility is distinct from 'private' and l.animal_id is not null and horsegpt.can_see_horse(l.animal_id, 'training'))
      or (l.visibility in ('public', 'members') and horsegpt.account_active(l.rider_id) and not horsegpt.blocked_either(l.rider_id))));
$$;

create or replace function horsegpt.ride_feed(p_following boolean default false, p_limit integer default 30)
returns table (id uuid, rider_name text, horse_name text, kind text, day_type text, on_date date, minutes integer, distance_m numeric, kudos integer, i_gave boolean, comments integer, mine boolean)
language sql stable security definer set search_path = '' as $$
  select l.id, horsegpt.safe_name(l.rider_id), case when horsegpt._ride_horse_open(l.animal_id, l.rider_id) then coalesce(a.barn_name, a.name) end, l.kind, l.day_type, l.on_date, l.minutes, l.distance_m,
         (select count(*)::int from horsegpt.ride_kudos k where k.log_id = l.id),
         exists (select 1 from horsegpt.ride_kudos k where k.log_id = l.id and k.user_id = (select auth.uid())),
         (select count(*)::int from horsegpt.ride_comments c where c.log_id = l.id), l.rider_id = (select auth.uid())
  from horsegpt.training_logs l left join horsegpt.animals a on a.id = l.animal_id
  where horsegpt.is_member() and l.visibility in ('public', 'members') and l.kind <> 'rest' and not horsegpt.video_log_locked(l.id)
    and horsegpt.account_active(l.rider_id) and not horsegpt.blocked_either(l.rider_id)
    and (not coalesce(p_following, false) or l.rider_id = (select auth.uid()) or horsegpt.follows_member((select auth.uid()), l.rider_id))
  order by l.on_date desc, l.created_at desc limit least(greatest(coalesce(p_limit, 30), 1), 100);
$$;

create or replace function horsegpt.ride_challenge_board(p_challenge uuid)
returns table (place integer, rider_name text, have numeric, rides integer, check_it boolean, me boolean)
language sql stable security definer set search_path = '' as $$
  with c as (select * from horsegpt.ride_challenges x where x.id = p_challenge and horsegpt.is_member()
               and (x.user_id = (select auth.uid()) or horsegpt.in_ride_challenge(x.id) or (x.visibility in ('public', 'members') and not horsegpt.blocked_either(x.user_id)))),
  t as (
    select p.user_id, count(l.id)::int as rides,
           case (select c.measure from c) when 'rides' then count(l.id)::numeric when 'miles' then round(coalesce(sum(l.distance_m), 0) / 1609.344, 1)
             when 'hours' then round(coalesce(sum(l.minutes), 0) / 60.0, 1) else count(distinct l.on_date)::numeric end as have,
           coalesce(bool_or(l.max_speed_mps * 2.236936 > horsegpt.setting_int('ride_outlier_mph', 45)), false) as check_it
    from c join horsegpt.ride_challenge_people p on p.challenge_id = c.id
    left join horsegpt.training_logs l on l.rider_id = p.user_id and l.kind not in ('rest', 'fitness') and l.visibility is distinct from 'private' and not horsegpt.video_log_private(l.id) and l.on_date between c.starts_on and c.ends_on
    where horsegpt.account_active(p.user_id) and not horsegpt.blocked_either(p.user_id)
    group by p.user_id)
  select (rank() over (order by t.have desc))::int, horsegpt.safe_name(t.user_id), t.have, t.rides, t.check_it, t.user_id = (select auth.uid())
  from t order by t.have desc, 2 limit 200;
$$;

create or replace function horsegpt.ride_route_board(p_route uuid)
returns table (place integer, rider_name text, rides integer, best_minutes integer, check_it boolean, me boolean)
language sql stable security definer set search_path = '' as $$
  with t as (
    select l.rider_id, count(*)::int as rides, min(l.minutes) as best, coalesce(bool_or(l.max_speed_mps * 2.236936 > horsegpt.setting_int('ride_outlier_mph', 45)), false) as check_it
    from horsegpt.training_logs l
    where l.route_id = p_route and not horsegpt.video_log_locked(l.id) and horsegpt.is_member() and l.on_date > current_date - horsegpt.setting_int('ride_legend_days', 90)
      and (l.visibility in ('public', 'members') or l.rider_id = (select auth.uid())) and horsegpt.account_active(l.rider_id) and not horsegpt.blocked_either(l.rider_id)
      and exists (select 1 from horsegpt.ride_routes r where r.id = p_route and (r.user_id = (select auth.uid()) or horsegpt.ride_route_open(r.user_id, r.visibility)))
    group by l.rider_id)
  select (rank() over (order by t.rides desc))::int, horsegpt.safe_name(t.rider_id), t.rides, t.best, t.check_it, t.rider_id = (select auth.uid()) from t order by t.rides desc, t.best limit 20;
$$;

-- The log of a filmed run stays on the horse its rider chose.
-- Runs as the caller on purpose: the app's own functions (putting two copies of a horse together, changing a run) are not held to this.
create or replace function horsegpt.guard_run_horse()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') and old.rider_id is distinct from (select auth.uid()) and horsegpt.video_log_is_run(old.id) then
    raise exception 'HG_NOT_YOURS: only its rider moves a filmed run to another horse' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function horsegpt.guard_run_horse() from public, anon, authenticated;
create trigger training_logs_run_horse before update of animal_id on horsegpt.training_logs for each row
  when (new.animal_id is distinct from old.animal_id) execute function horsegpt.guard_run_horse();

-- The ride log's own rule (training_logs_video_attach) already refuses another member's file on any ride, and lets a horse's care files in.
-- So Video's stricter rule, only the rider's own file, is kept for filmed runs alone.
create or replace function horsegpt.guard_training_video()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.video_path is not null and new.video_path is distinct from old.video_path and horsegpt.video_log_is_run(old.id)
     and new.video_path not like new.rider_id::text || '/%' and new.video_path not like 'user/' || new.rider_id::text || '/%' then
    raise exception 'HG_NOT_YOUR_VIDEO: add a video you sent yourself' using errcode = '42501';
  end if;
  return new;
end $$;

-- The same plain address rule every other saved file has: no step up a folder.
alter table horsegpt.video_runs add constraint video_runs_plain_path check (horsegpt.plain_path(poster_path));
alter table horsegpt.video_comments add constraint video_comments_plain_path check (horsegpt.plain_path(voice_path));
