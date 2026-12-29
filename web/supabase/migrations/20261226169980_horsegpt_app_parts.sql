-- The download and the horse merge read each app's part from a small list. An app adds its own functions and rows here and never rewrites the four shared functions.
-- Undo: web/supabase/undo/UNDO_20261226169980_horsegpt_app_parts.sql. Same names, answers and rights as before. Changes no saved row and drops nothing.
--
-- How an app adds its part, in its own database file:
--   1. Write horsegpt.<app>_my_data(), <app>_horse_lines(uuid), <app>_horse_move(text, uuid, uuid, uuid) or <app>_horse_busy(uuid), whichever it needs,
--      then: revoke all on function ... from public, anon, authenticated;
--   2. insert into horsegpt_lockbox.app_parts (kind, app, fn, place, last_place, homes) values (...) on conflict (kind, app) do update set
--      fn = excluded.fn, place = excluded.place, last_place = excluded.last_place, homes = excluded.homes;
--      Add the horse_move row before the horse_lines row.
--   3. Its undo deletes its own rows first, then drops its own functions.
-- scripts/app_parts_guard.py fails a later file that rewrites one of the four, and names what would be lost.

-- These functions run with raised rights, so the list lives in the locked schema. Only a database file can write it: no member, no visitor and not the server's own key.
create table if not exists horsegpt_lockbox.app_parts (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('export', 'horse_lines', 'horse_move', 'horse_busy')),
  app text not null check (app ~ '^[a-z][a-z0-9_]*$'),
  fn text not null check (fn ~ '^[a-z][a-z0-9_]*$'),   -- always a function in horsegpt
  place int not null check (place >= 0),               -- the order the parts run in; for horse_lines also its first line number
  last_place int check (last_place >= place),          -- horse_lines only: its last line number
  homes text[] not null default '{}',                  -- horse_move only: the homes this part can move
  added_at timestamptz not null default now(),
  unique (kind, app),
  unique (kind, place),
  unique (fn),
  constraint app_parts_shape check ((kind = 'horse_lines') = (last_place is not null) and (kind = 'horse_move') = (cardinality(homes) > 0)),
  constraint app_parts_lines_apart exclude using gist (int4range(place, last_place, '[]') with &&) where (kind = 'horse_lines')
);
alter table horsegpt_lockbox.app_parts enable row level security;
alter table horsegpt_lockbox.app_parts force row level security;
revoke all on horsegpt_lockbox.app_parts from public, anon, authenticated, service_role;

-- A row may only name a function that fits: the right shape, the same owner as this list, a fixed search path, read-only unless it moves lines, and closed to members.
create or replace function horsegpt_lockbox.app_part_fits()
returns trigger language plpgsql set search_path = '' as $$
declare f pg_catalog.pg_proc%rowtype; v_args text; v_back text; v_taken text;
begin
  select case new.kind when 'export' then '' when 'horse_move' then 'text, uuid, uuid, uuid' else 'uuid' end,
         case new.kind when 'export' then 'jsonb' when 'horse_lines' then 'TABLE(place integer, home text, line uuid)' when 'horse_move' then 'boolean' else 'text' end into v_args, v_back;
  select * into f from pg_catalog.pg_proc p where p.oid = pg_catalog.to_regprocedure(format('horsegpt.%I(%s)', new.fn, v_args));
  if f.oid is null or f.prokind <> 'f' then raise exception 'HG_PART: there is no function horsegpt.%(%)', new.fn, v_args; end if;
  if pg_catalog.pg_get_function_result(f.oid) <> v_back then raise exception 'HG_PART: horsegpt.% has to return %', new.fn, v_back; end if;
  if f.proowner <> (select c.relowner from pg_catalog.pg_class c where c.oid = tg_relid) then raise exception 'HG_PART: horsegpt.% belongs to another owner', new.fn; end if;
  if not coalesce(f.proconfig && array['search_path=""', 'search_path='], false) then raise exception 'HG_PART: horsegpt.% needs set search_path = ''''', new.fn; end if;
  if (new.kind = 'horse_move') <> (f.provolatile = 'v') then raise exception 'HG_PART: horsegpt.% has to be %', new.fn, case new.kind when 'horse_move' then 'volatile' else 'stable' end; end if;
  if pg_catalog.has_function_privilege('anon', f.oid, 'execute') or pg_catalog.has_function_privilege('authenticated', f.oid, 'execute') then
    raise exception 'HG_PART: members can call horsegpt.%, revoke that first', new.fn;
  end if;
  if new.kind = 'horse_move' then
    select x.home || ' (' || p.app || ')' into v_taken from horsegpt_lockbox.app_parts p, unnest(p.homes) x(home) where p.kind = 'horse_move' and p.app <> new.app and x.home = any (new.homes) limit 1;
    if v_taken is not null then raise exception 'HG_PART: another app already moves %', v_taken; end if;
  end if;
  return new;
end $$;
revoke all on function horsegpt_lockbox.app_part_fits() from public, anon, authenticated, service_role;
create or replace trigger app_part_fits before insert or update on horsegpt_lockbox.app_parts for each row execute function horsegpt_lockbox.app_part_fits();

-- Download my data. What Cash, My Horses, Results and the feed keep. On a shared horse: what I wrote. On my own horse: everything on it, but not what an earlier owner
-- wrote on its tag, cards and alerts or was sent about it. Every line below is word for word the one my_data_export had in 20261226169900.
create or replace function horsegpt.shared_my_data() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_link uuid := horsegpt_lockbox.my_link();
begin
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
    'groups_joined', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.group_members x where x.user_id = v_me), '[]'));
end $$;

create or replace function horsegpt.messages_my_data() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_link uuid := horsegpt_lockbox.my_link();
begin
  return jsonb_build_object(
    'messages_sent', coalesce((select jsonb_agg(jsonb_build_object('thread', d.thread_id, 'body', d.body, 'at', d.created_at))
               from horsegpt_lockbox.dm_messages d where d.sender_link = v_link), '[]'));
end $$;

-- Horse Health: older words of records, links, asks and fever watches.
create or replace function horsegpt.horse_health_my_data() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  return jsonb_build_object(
    'health_record_changes', coalesce((select jsonb_agg(to_jsonb(x) - 'changed_by') from horsegpt.care_record_history x where x.written_by = v_me or (not coalesce((x.before ->> 'only_me')::boolean, false) and exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'health_links', coalesce((select jsonb_agg(to_jsonb(x) - 'maker_id' - 'path' || jsonb_build_object(
        'opened', (select jsonb_agg(jsonb_build_object('what', v.what, 'at', v.seen_at)) from horsegpt.health_share_views v where v.share_id = x.id),
        'notes', (select jsonb_agg(to_jsonb(n) - 'share_id') from horsegpt.health_share_notes n where n.share_id = x.id))) from horsegpt.health_shares x where x.maker_id = v_me), '[]'),
    'health_asks', coalesce((select jsonb_agg(to_jsonb(x) - 'asker_id' - 'decided_by' || jsonb_build_object('asked_by', horsegpt.display_name(x.asker_id))) from horsegpt.health_asks x where x.asker_id = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)), '[]'),
    'health_watches', coalesce((select jsonb_agg(to_jsonb(x) - 'created_by') from horsegpt.health_watches x where x.created_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)), '[]'));
end $$;

-- Two copies of one horse: what moves, line by line. A move part has no "else": a home it was given and doesn't know is a fault and stops the merge.
create or replace function horsegpt.shared_horse_lines(p_animal uuid)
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
  union all select 35, 'result_marks', x.id from horsegpt.result_marks x where x.animal_id = p_animal;
$$;

create or replace function horsegpt.horse_health_horse_lines(p_animal uuid)
returns table (place int, home text, line uuid) language sql stable security definer set search_path = '' as $$
  select 36, 'care_record_history', x.id from horsegpt.care_record_history x where x.animal_id = p_animal
  union all select 37, 'health_shares', x.id from horsegpt.health_shares x where x.animal_id = p_animal
  union all select 38, 'health_asks', x.id from horsegpt.health_asks x where x.animal_id = p_animal
  union all select 39, 'health_watches', x.id from horsegpt.health_watches x where x.animal_id = p_animal;
$$;

create or replace function horsegpt.shared_horse_move(p_home text, p_row uuid, p_from uuid, p_to uuid)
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
  end case;
  return coalesce(v_now = p_to, false);
end $$;

create or replace function horsegpt.horse_health_horse_move(p_home text, p_row uuid, p_from uuid, p_to uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_now uuid;
begin
  case p_home
    when 'care_record_history' then update horsegpt.care_record_history x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'health_shares' then update horsegpt.health_shares x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'health_asks' then update horsegpt.health_asks x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
    when 'health_watches' then update horsegpt.health_watches x set animal_id = p_to where x.id = p_row and x.animal_id = p_from returning x.animal_id into v_now;
  end case;
  return coalesce(v_now = p_to, false);
end $$;

-- What stops a merge.
create or replace function horsegpt.shared_horse_busy(p_animal uuid)
returns text language sql stable security definer set search_path = '' as $$
  select b.home from (
  select 'animal_disputes' where exists (select 1 from horsegpt.animal_disputes x where x.animal_id = p_animal)
  union all select 'animal_leases' where exists (select 1 from horsegpt.animal_leases x where x.animal_id = p_animal)
  union all select 'animal_liens' where exists (select 1 from horsegpt.animal_liens x where x.animal_id = p_animal)
  union all select 'animal_transfers' where exists (select 1 from horsegpt.animal_transfers x where x.animal_id = p_animal)
  union all select 'barn_cameras' where exists (select 1 from horsegpt.barn_cameras x where x.animal_id = p_animal)
  union all select 'barn_horses' where exists (select 1 from horsegpt.barn_horses x where x.animal_id = p_animal)
  union all select 'board_plans' where exists (select 1 from horsegpt.board_plans x where x.animal_id = p_animal)
  union all select 'bookings' where exists (select 1 from horsegpt.bookings x where x.animal_id = p_animal)
  union all select 'breedings' where exists (select 1 from horsegpt.breedings x where x.foal_animal_id = p_animal)
  union all select 'breedings' where exists (select 1 from horsegpt.breedings x where x.mare_animal_id = p_animal)
  union all select 'breedings' where exists (select 1 from horsegpt.breedings x where x.recipient_animal_id = p_animal)
  union all select 'breedings' where exists (select 1 from horsegpt.breedings x where x.stallion_animal_id = p_animal)
  union all select 'care_helper_asks' where exists (select 1 from horsegpt.care_helper_asks x where x.animal_id = p_animal)
  union all select 'care_invites' where exists (select 1 from horsegpt.care_invites x where x.animal_id = p_animal)
  union all select 'client_contracts' where exists (select 1 from horsegpt.client_contracts x where x.animal_id = p_animal)
  union all select 'entries' where exists (select 1 from horsegpt.entries x where x.animal_id = p_animal)
  union all select 'groups' where exists (select 1 from horsegpt.groups x where x.animal_id = p_animal)
  union all select 'horse_links' where exists (select 1 from horsegpt.horse_links x where x.animal_id = p_animal)
  union all select 'horse_shares' where exists (select 1 from horsegpt.horse_shares x where x.animal_id = p_animal)
  union all select 'invoice_lines' where exists (select 1 from horsegpt.invoice_lines x where x.animal_id = p_animal)
  union all select 'listings' where exists (select 1 from horsegpt.listings x where x.animal_id = p_animal)
  union all select 'ownership_changes' where exists (select 1 from horsegpt.ownership_changes x where x.animal_id = p_animal)
  union all select 'planned_crosses' where exists (select 1 from horsegpt.planned_crosses x where x.mare_animal_id = p_animal)
  union all select 'planned_crosses' where exists (select 1 from horsegpt.planned_crosses x where x.stallion_animal_id = p_animal)
  union all select 'provider_horses' where exists (select 1 from horsegpt.provider_horses x where x.animal_id = p_animal)
  union all select 'race_entries' where exists (select 1 from horsegpt.race_entries x where x.animal_id = p_animal)
  union all select 'racing_partnerships' where exists (select 1 from horsegpt.racing_partnerships x where x.animal_id = p_animal)
  union all select 'sale_results' where exists (select 1 from horsegpt.sale_results x where x.animal_id = p_animal)
  union all select 'sales_leads' where exists (select 1 from horsegpt.sales_leads x where x.animal_id = p_animal)
  union all select 'stall_bookings' where exists (select 1 from horsegpt.stall_bookings x where x.animal_id = p_animal)
  union all select 'stallion_details' where exists (select 1 from horsegpt.stallion_details x where x.animal_id = p_animal)
  union all select 'stallion_semen_log' where exists (select 1 from horsegpt.stallion_semen_log x where x.animal_id = p_animal)
  union all select 'safety_checkins' where exists (select 1 from horsegpt_lockbox.safety_checkins x where x.animal_id = p_animal)) b(home) limit 1;
$$;

revoke all on function horsegpt.shared_my_data(), horsegpt.messages_my_data(), horsegpt.horse_health_my_data(),
  horsegpt.shared_horse_lines(uuid), horsegpt.horse_health_horse_lines(uuid), horsegpt.shared_horse_busy(uuid),
  horsegpt.shared_horse_move(text, uuid, uuid, uuid), horsegpt.horse_health_horse_move(text, uuid, uuid, uuid) from public, anon, authenticated;

insert into horsegpt_lockbox.app_parts (kind, app, fn, place, last_place, homes) values
  ('export', 'shared', 'shared_my_data', 0, null, '{}'),
  ('export', 'messages', 'messages_my_data', 1, null, '{}'),
  ('export', 'horse_health', 'horse_health_my_data', 2, null, '{}'),
  ('export', 'race_picks', 'racing_my_data', 3, null, '{}'),
  ('horse_move', 'shared', 'shared_horse_move', 0, null, array['animal_photos', 'animal_parentage', 'animal_parentage.parent_animal_id', 'calendar_event_animals', 'calendar_events', 'care_records', 'equipment', 'expense_splits', 'expenses', 'feed_plans', 'goals', 'horse_dna_tests', 'horse_heights', 'horse_id_photos', 'horse_life', 'horse_list_items', 'horse_milestones', 'horse_quiet_events', 'horse_result_videos', 'horse_video_links', 'known_facts', 'medication_plans', 'pedigree_notes', 'place_assignments', 'program_enrollments', 'results', 'rider_goals', 'show_day_plans', 'standings', 'training_logs', 'training_plans', 'uploads', 'watches', 'animal_identifiers', 'chat_documents', 'result_marks']),
  ('horse_move', 'horse_health', 'horse_health_horse_move', 36, null, array['care_record_history', 'health_shares', 'health_asks', 'health_watches']),
  ('horse_lines', 'shared', 'shared_horse_lines', 0, 35, '{}'),
  ('horse_lines', 'horse_health', 'horse_health_horse_lines', 36, 39, '{}'),
  ('horse_busy', 'shared', 'shared_horse_busy', 0, null, '{}')
on conflict (kind, app) do update set fn = excluded.fn, place = excluded.place, last_place = excluded.last_place, homes = excluded.homes;

-- The four shared functions. None of them names an app. An empty list, a part that gives nothing or a part that breaks is an error, never a quiet half answer.
create or replace function horsegpt.my_data_export()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r record; v_part jsonb; v_all jsonb := '{}'; v_twice text;
begin
  if horsegpt_lockbox.my_link() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  for r in select p.app, p.fn from horsegpt_lockbox.app_parts p where p.kind = 'export' order by p.place loop
    execute format('select horsegpt.%I()', r.fn) into v_part;
    if v_part is null or jsonb_typeof(v_part) <> 'object' then raise exception 'HG_PART: % gave the download nothing', r.app; end if;
    select k into v_twice from jsonb_object_keys(v_part) k where v_all ? k limit 1;
    if v_twice is not null then raise exception 'HG_PART: % is in the download twice, the second time from %', v_twice, r.app; end if;
    v_all := v_all || v_part;
  end loop;
  if v_all = '{}'::jsonb then raise exception 'HG_PART: the download has no parts'; end if;
  return v_all;
end $$;

create or replace function horsegpt.horse_merge_lines(p_animal uuid)
returns table (place int, home text, line uuid) language plpgsql stable security definer set search_path = '' as $$
declare r record; v_homes text[];
begin
  select array_agg(x.h) into v_homes from horsegpt_lockbox.app_parts p, unnest(p.homes) x(h) where p.kind = 'horse_move';
  for r in select p.app, p.fn, p.place as first, p.last_place as last from horsegpt_lockbox.app_parts p where p.kind = 'horse_lines' order by p.place loop
    for place, home, line in execute format('select x.place, x.home, x.line from horsegpt.%I($1) x order by x.place', r.fn) using p_animal loop
      if place is null or place < r.first or place > r.last then raise exception 'HG_PART: % gave line number %, outside its own % to %', r.app, place, r.first, r.last; end if;
      if line is null or home is null or not home = any (coalesce(v_homes, '{}')) then raise exception 'HG_PART: % gave %, which no part can move', r.app, home; end if;
      return next;
    end loop;
  end loop;
  if not found then raise exception 'HG_PART: the horse merge has no lines'; end if;
end $$;

create or replace function horsegpt.horse_merge_move(p_home text, p_row uuid, p_from uuid, p_to uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_fn text; v_moved boolean;
begin
  select p.fn into v_fn from horsegpt_lockbox.app_parts p where p.kind = 'horse_move' and p_home = any (p.homes);
  if v_fn is null then return false; end if;
  execute format('select horsegpt.%I($1, $2, $3, $4)', v_fn) into v_moved using p_home, p_row, p_from, p_to;
  if v_moved is null then raise exception 'HG_PART: % gave no answer for %', v_fn, p_home; end if;
  return v_moved;
-- As before: a line the kept horse already has, or that its own rules hold back, stays on the copy. Anything else stops the whole merge.
exception when unique_violation or check_violation or invalid_parameter_value then return false;
end $$;

create or replace function horsegpt.horse_merge_busy(p_animal uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
declare r record; v_busy text;
begin
  for r in select p.fn from horsegpt_lockbox.app_parts p where p.kind = 'horse_busy' order by p.place loop
    execute format('select horsegpt.%I($1)', r.fn) into v_busy using p_animal;
    if v_busy is not null then return v_busy; end if;
  end loop;
  if not found then raise exception 'HG_PART: nothing checks whether the horse is busy'; end if;
  return null;
end $$;
revoke all on function horsegpt.my_data_export(), horsegpt.horse_merge_lines(uuid), horsegpt.horse_merge_busy(uuid), horsegpt.horse_merge_move(text, uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function horsegpt.my_data_export() to authenticated;
