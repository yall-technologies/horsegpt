-- Four promises kept for the land and ranch apps: a linked parent sees what a teen writes there, Download my data holds what these apps keep, and a retired horse goes along when two copies of a horse are put together, and a household or a circle outlives the account that started it.

create function horsegpt.land_my_data(p_me uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'acrebook_parcels', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.acrebook_parcels x where x.owner_id = p_me), '[]'),
    'acrebook_leases', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.acrebook_leases x where x.owner_id = p_me), '[]'),
    'acrebook_rents', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.acrebook_rents x where x.owner_id = p_me), '[]'),
    'acrebook_dates', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.acrebook_dates x where x.owner_id = p_me), '[]'),
    'acrebook_values', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.acrebook_values x where x.owner_id = p_me), '[]'),
    'acrebook_photos', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.acrebook_photos x where x.owner_id = p_me), '[]'),
    'hayfield_fields', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.hayfield_fields x where x.owner_id = p_me), '[]'),
    'hayfield_jobs', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.hayfield_jobs x where x.owner_id = p_me), '[]'),
    'hayfield_lots', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.hayfield_lots x where x.owner_id = p_me), '[]'),
    'hayfield_grazing', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.hayfield_grazing x where x.owner_id = p_me), '[]'),
    'hayfield_waters', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.hayfield_waters x where x.owner_id = p_me), '[]'),
    'hayfield_water_logs', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.hayfield_water_logs x where x.owner_id = p_me), '[]'))
  || jsonb_build_object(
    'homestead_places', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.homestead_places x where x.owner_id = p_me), '[]'),
    'homestead_lists', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.homestead_lists x where x.owner_id = p_me), '[]'),
    'homestead_items', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.homestead_items x where x.owner_id = p_me), '[]'),
    'homestead_meals', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.homestead_meals x where x.owner_id = p_me), '[]'),
    'homestead_chores', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.homestead_chores x where x.owner_id = p_me), '[]'),
    'homestead_allowance', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.homestead_allowance x where x.owner_id = p_me), '[]'),
    'homestead_dates', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.homestead_dates x where x.owner_id = p_me), '[]'),
    'homestead_rides', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.homestead_rides x where x.owner_id = p_me), '[]'),
    'homestead_people', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.homestead_people x where p_me in (x.owner_id, x.user_id)), '[]'),
    'ranchwatch_devices', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id' - 'key_hash') from horsegpt.ranchwatch_devices x where x.owner_id = p_me), '[]'),
    'ranchwatch_readings', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.ranchwatch_readings x where x.owner_id = p_me), '[]'),
    'ranchwatch_alerts', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.ranchwatch_alerts x where x.owner_id = p_me), '[]'))
  || jsonb_build_object(
    'barnpets_animals', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.barnpets_animals x where x.owner_id = p_me), '[]'),
    'barnpets_private', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.barnpets_private x where x.owner_id = p_me), '[]'),
    'barnpets_care', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.barnpets_care x where x.owner_id = p_me), '[]'),
    'pet_sitting', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.barnpets_sits x where p_me in (x.owner_id, x.sitter_id)), '[]'),
    'pet_notes_i_wrote', coalesce((select jsonb_agg(jsonb_build_object('kind', x.kind, 'title', x.title, 'notes', x.notes, 'done_on', x.done_on)) from horsegpt.barnpets_care x where x.logged_by = p_me and x.owner_id <> p_me), '[]'),
    'safehaven_cases', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.safehaven_cases x where x.owner_id = p_me), '[]'),
    'safehaven_notes', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.safehaven_notes x where x.owner_id = p_me), '[]'),
    'safehaven_fosters', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.safehaven_fosters x where x.owner_id = p_me), '[]'),
    'safehaven_retirees', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.safehaven_retirees x where x.owner_id = p_me), '[]'),
    'safehaven_help', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.safehaven_help x where x.owner_id = p_me), '[]'),
    'adoption_agreements', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.safehaven_agreements x where p_me in (x.owner_id, x.adopter_id)), '[]'),
    'open_ag_circles', coalesce((select jsonb_agg(jsonb_build_object('name', c.circle_name, 'status', c.status, 'role', x.role, 'joined_at', x.created_at)) from horsegpt.open_ag_circle_people x join horsegpt.open_ag_circles c on c.id = x.circle_id where x.owner_id = p_me), '[]'),
    'open_ag_circle_items', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.open_ag_circle_items x where x.owner_id = p_me), '[]'),
    'open_ag_key_asks', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id' - 'answered_by') from horsegpt.open_ag_key_asks x where x.owner_id = p_me), '[]'),
    'land_day_counts', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.land_day_counts x where x.owner_id = p_me), '[]'));
$$;
revoke all on function horsegpt.land_my_data(uuid) from public, anon, authenticated;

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
  -- What the seven land and ranch apps keep.
  || horsegpt.land_my_data(v_me);
end $function$;

-- What a teen writes in these apps, whole, and what other people wrote to them, only while the teen may read it. Homestead's lines are asked with the household rule, Open Ag's with the circle rule, pet sitting's with the sitter rule.

create function horsegpt.land_teen_lines(p_teen uuid) returns table (kind text, at timestamptz, ref uuid, detail text) language plpgsql stable security definer set search_path = '' as $$
declare v_mine uuid[] := array(select p.id from horsegpt.homestead_places p where p.owner_id = p_teen);
        v_homes uuid[] := v_mine || array(select h.place_id from horsegpt.homestead_people h where h.user_id = p_teen and h.status = 'in' and horsegpt.home_fits(h.place_id, p_teen));
begin
  return query
    select case when w.who = p_teen then 'group_message' else 'group_message_received' end, w.at, w.ref, left(coalesce(horsegpt.safe_name(w.who), 'A member') || ': ' || w.words, 500) from (
      select l.owner_id as who, l.created_at as at, l.place_id as ref, 'Household list: ' || l.name as words from horsegpt.homestead_lists l where l.owner_id = p_teen or l.place_id = any (v_homes)
      union all
      -- Anyone in the household may change an item's words, so it counts from its last change.
      select i.owner_id, i.updated_at, i.place_id, 'Household item: ' || concat_ws(' ', i.body, i.amount, i.aisle) from horsegpt.homestead_items i where i.owner_id = p_teen or i.place_id = any (v_homes)
      union all
      select m.owner_id, m.created_at, m.place_id, 'Household meal: ' || concat_ws(', ', m.dish, m.cook, m.needs) from horsegpt.homestead_meals m where m.owner_id = p_teen or m.place_id = any (v_homes)
      union all
      select c.owner_id, c.created_at, c.place_id, 'Household chore: ' || c.title from horsegpt.homestead_chores c where c.owner_id = p_teen or c.place_id = any (v_homes)
      union all
      -- Bills stay with the adults, so a teen reads them only in a household of their own.
      select d.owner_id, d.created_at, d.place_id, 'Household date: ' || d.title from horsegpt.homestead_dates d where d.owner_id = p_teen or d.place_id = any (v_mine) or (d.place_id = any (v_homes) and d.kind <> 'bill')
      union all
      select r.owner_id, r.created_at, r.place_id, 'Household ride: ' || concat_ws(', ', r.title, r.pick_up_time, r.pick_up_place, r.drop_off_place, r.notes) from horsegpt.homestead_rides r
       where r.owner_id = p_teen or (r.place_id = any (v_homes) and exists (select 1 from horsegpt.homestead_people h where h.id = r.rider_id and h.user_id = p_teen))
      union all
      select i.owner_id, i.created_at, i.circle_id, concat_ws(' ', i.title, i.body, i.url) from horsegpt.open_ag_circle_items i
       where i.owner_id = p_teen or (exists (select 1 from horsegpt.open_ag_circle_people k where k.circle_id = i.circle_id and k.owner_id = p_teen) and horsegpt.ag_circle_fits(i.circle_id, p_teen) and not horsegpt.land_blocked(p_teen, i.owner_id))
    ) w
    union all
    -- A lost pet's notice, which every member can read.
    select 'post', a.lost_at, a.id, left('Lost pet: ' || concat_ws(', ', a.name, a.lost_place, a.lost_state, a.lost_note), 500)
      from horsegpt.barnpets_animals a where a.owner_id = p_teen and a.lost_at is not null
    union all
    -- Pet sitting: what the owner tells the sitter, from the first day to the last, and what the sitter writes back.
    select case when s.owner_id = p_teen then 'direct_message' else 'direct_message_received' end, s.created_at, s.id,
           left(coalesce(horsegpt.safe_name(case when s.owner_id = p_teen then s.sitter_id else s.owner_id end), 'A member') || ': Pet sitting. '
             || case when s.owner_id = p_teen or (now() at time zone s.tz)::date >= s.starts_on then concat_ws(' ', s.house_notes, s.reach_me) else '' end, 500)
      from horsegpt.barnpets_sits s where s.owner_id = p_teen
        or (s.sitter_id = p_teen and s.stopped_at is null and (now() at time zone s.tz)::date <= s.ends_on and not horsegpt.land_blocked(p_teen, s.owner_id))
    union all
    select case when c.logged_by = p_teen then 'direct_message' else 'direct_message_received' end, c.created_at, c.pet_id,
           left(coalesce(horsegpt.safe_name(case when c.logged_by = p_teen then c.owner_id else c.logged_by end), 'A member') || ': ' || concat_ws(' ', c.title, c.notes), 500)
      from horsegpt.barnpets_care c where c.logged_by <> c.owner_id and p_teen in (c.logged_by, c.owner_id);
end;
$$;
revoke all on function horsegpt.land_teen_lines(uuid) from public, anon, authenticated;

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
      -- What a teen writes and reads in the land and ranch apps.
      select l.kind, l.at, l.ref, l.detail from horsegpt.land_teen_lines(p_teen) l
     ) x) y where y.nth <= v_n order by y.at desc;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.horse_merge_lines(p_animal uuid)
 RETURNS TABLE(place integer, home text, line uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  union all select 36, 'safehaven_retirees', x.id from horsegpt.safehaven_retirees x where x.animal_id = p_animal
  order by 1;
$function$;

CREATE OR REPLACE FUNCTION horsegpt.horse_merge_move(p_home text, p_row uuid, p_from uuid, p_to uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    when 'safehaven_retirees' then update horsegpt.safehaven_retirees x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    else return false;
  end case;
  return coalesce(v_now = p_to, false);
exception when unique_violation or check_violation or invalid_parameter_value then return false;
end $function$;

-- When an account is deleted, what other people share with it goes on without it. A household goes to its longest standing other adult, with everything the leaver wrote in it, so nobody loses a list or a child's allowance. With no other adult it goes too. A circle goes to its longest standing other adult, and closes when there is none.

create function horsegpt.land_owner_gone() returns trigger language plpgsql volatile security definer set search_path = '' as $$
declare r record; v_next uuid;
begin
  for r in select p.id, p.place_label from horsegpt.homestead_places p where p.owner_id = old.id loop
    select h.user_id into v_next from horsegpt.homestead_people h where h.place_id = r.id and h.status = 'in' and h.role = 'adult' and h.user_id is not null and h.user_id <> old.id and not horsegpt.is_minor_account(h.user_id)
     order by horsegpt.account_active(h.user_id) desc, h.created_at limit 1;
    if v_next is null then delete from horsegpt.homestead_places where id = r.id; continue; end if;
    perform set_config('horsegpt.land_hand_on', 'on', true);
    update horsegpt.homestead_places set owner_id = v_next where id = r.id;
    update horsegpt.homestead_people set owner_id = v_next where place_id = r.id and owner_id = old.id;
    update horsegpt.homestead_lists set owner_id = v_next where place_id = r.id and owner_id = old.id;
    update horsegpt.homestead_items set owner_id = v_next where place_id = r.id and owner_id = old.id;
    update horsegpt.homestead_meals set owner_id = v_next where place_id = r.id and owner_id = old.id;
    update horsegpt.homestead_chores set owner_id = v_next where place_id = r.id and owner_id = old.id;
    update horsegpt.homestead_allowance set owner_id = v_next where place_id = r.id and owner_id = old.id;
    update horsegpt.homestead_dates set owner_id = v_next where place_id = r.id and owner_id = old.id;
    update horsegpt.homestead_rides set owner_id = v_next where place_id = r.id and owner_id = old.id;
    perform set_config('horsegpt.land_hand_on', 'off', true);
    perform horsegpt.notify(v_next, 'calendar', 'household_yours', 'You look after ' || r.place_label || ' now', 'The person who started this household deleted their account, so it is yours. Nothing in it was lost.', '/homestead', null, 'homestead_places', r.id);
  end loop;
  for r in select c.id, c.circle_name, c.status from horsegpt.open_ag_circles c where c.owner_user_id = old.id loop
    select p.owner_id into v_next from horsegpt.open_ag_circle_people p where p.circle_id = r.id and p.owner_id <> old.id and not horsegpt.is_minor_account(p.owner_id)
     order by horsegpt.account_active(p.owner_id) desc, p.created_at limit 1;
    if v_next is null then update horsegpt.open_ag_circles set status = 'closed' where id = r.id; continue; end if;
    update horsegpt.open_ag_circles set owner_user_id = v_next where id = r.id;
    update horsegpt.open_ag_circle_people set role = 'owner' where circle_id = r.id and owner_id = v_next;
    if r.status = 'active' then
      perform horsegpt.notify(v_next, 'account', 'circle_yours', 'You run the circle ' || r.circle_name || ' now', 'The person who made it deleted their account. You can close it, make a new code or take people out.', '/knowledge/open-ag/circles/' || r.id, null, 'open_ag_circles', r.id);
    end if;
  end loop;
  return old;
end;
$$;
revoke all on function horsegpt.land_owner_gone() from public, anon, authenticated;

create trigger horsegpt_land_owner_gone before delete on auth.users for each row execute function horsegpt.land_owner_gone();
