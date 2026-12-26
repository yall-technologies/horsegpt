-- Who can open a filmed run, its video and its comments, and every list the video app shows. Changes no saved row.
-- A run set to Only me also stays out of the shared training log, so a horse's team doesn't see it there.
-- Undo: supabase/undo/UNDO_20261225220200_horsegpt_video_reading.sql

-- An under-13's run is seen by others only while a parent is linked.
create or replace function horsegpt.video_owner_ok(p_owner uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select not horsegpt.is_under_13_account(p_owner) or horsegpt.is_linked_parent(null, p_owner);
$$;

-- For me only: may I share runs and use the AI on my videos? An under-13 needs a linked parent first.
create or replace function horsegpt.video_me_ok()
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and horsegpt.video_owner_ok((select auth.uid()));
$$;

-- Where a new run of mine starts when I haven't picked. Riders under 18 have their own Admin setting.
create or replace function horsegpt.video_start_audience()
returns text language sql stable security definer set search_path = '' as $$
  select case when not horsegpt.video_owner_ok((select auth.uid())) then 'only_me'
              else coalesce((select s.value #>> '{}' from horsegpt.system_settings s
                              where s.key = case when horsegpt.is_minor_account((select auth.uid())) then 'video_default_audience_young' else 'video_default_audience' end), 'only_me') end;
$$;

-- An invited coach loses a run that staff took down: the coaching page, the video and the comments. Same rule as before for everything else.
create or replace function horsegpt.coach_can(p_log uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and exists (
    select 1 from horsegpt.video_shares s
    where s.training_log_id = p_log and s.coach_id = (select auth.uid()) and s.revoked_at is null
      and horsegpt.account_active(s.owner_id) and not horsegpt.blocked_either(s.owner_id))
    and not exists (select 1 from horsegpt.video_runs r where r.log_id = p_log and r.hidden_at is not null);
$$;

-- "Everyone" includes the horse's team, also while Admin has the public list switched off.
create or replace function horsegpt.video_run_open(p_run uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and exists (
    select 1 from horsegpt.video_runs r
     where r.id = p_run and (
       r.owner_id = (select auth.uid())
       or horsegpt.is_admin()
       or horsegpt.is_linked_parent((select auth.uid()), r.owner_id)
       or horsegpt.coach_can(r.log_id)
       or (r.hidden_at is null and horsegpt.account_active(r.owner_id) and not horsegpt.blocked_either(r.owner_id)
           and horsegpt.video_owner_ok(r.owner_id)
           and case r.audience
                 when 'everyone' then horsegpt.flag_on('video_runs_public') or (r.animal_id is not null and horsegpt.can_see_horse(r.animal_id, 'training'))
                 when 'followers' then horsegpt.follows_member((select auth.uid()), r.owner_id)
                 when 'team' then r.animal_id is not null and horsegpt.can_see_horse(r.animal_id, 'training')
                 else false end)));
$$;

-- True when this training log is a filmed run I can't open. The log of a run follows the run, whatever the log itself says it is,
-- so somebody who may edit the horse can't open a run by changing its log.
create or replace function horsegpt.video_log_locked(p_log uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.video_runs r where r.log_id = p_log and not coalesce(horsegpt.video_run_open(r.id), false));
$$;
create policy training_logs_video_locked on horsegpt.training_logs as restrictive for all to authenticated
  using (rider_id = (select auth.uid()) or not horsegpt.video_log_locked(id))
  with check (true);

-- Deleting the log takes the run and its comments along, so only the rider may.
create or replace function horsegpt.video_log_is_run(p_log uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.video_runs r where r.log_id = p_log);
$$;
create policy training_logs_run_delete on horsegpt.training_logs as restrictive for delete to authenticated
  using (rider_id = (select auth.uid()) or not horsegpt.video_log_is_run(id));

create or replace function horsegpt.video_log_open(p_log uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and not horsegpt.video_log_locked(p_log) and (
    horsegpt.video_log_is_run(p_log)
    or exists (select 1 from horsegpt.training_logs l where l.id = p_log and (
         l.rider_id = (select auth.uid()) or horsegpt.coach_can(l.id)
         or (l.animal_id is not null and horsegpt.can_see_horse(l.animal_id, 'training')))));
$$;

-- Who may write under a video. On a run that isn't open to everybody, an adult and a young rider need the parent rule, the same as in messages.
-- A coach the rider invited may always write while the run is up.
create or replace function horsegpt.video_can_comment(p_log uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from horsegpt.video_runs r
     where r.log_id = p_log and horsegpt.video_run_open(r.id)
       and (r.owner_id = (select auth.uid()) or r.audience = 'everyone' or horsegpt.coach_can(p_log)
            or horsegpt.youth_message_rule((select auth.uid()), r.owner_id) = 'ok'));
$$;

-- Every new comment on a filmed run goes by that rule, also for the horse's team and coaches. Other ride videos keep their own rules.
create or replace function horsegpt.video_comment_ok(p_log uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.video_can_comment(p_log) or not horsegpt.video_log_is_run(p_log);
$$;

-- A voice note for a rider under 18 from another adult is Admin's switch. A linked parent and an invited coach always may.
create or replace function horsegpt.video_can_voice(p_log uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.flag_on('video_voice_notes') and exists (
    select 1 from horsegpt.training_logs l where l.id = p_log and (
      l.rider_id = (select auth.uid()) or horsegpt.flag_on('video_voice_to_young') or not horsegpt.is_minor_account(l.rider_id)
      or horsegpt.is_minor_account((select auth.uid())) or horsegpt.is_linked_parent((select auth.uid()), l.rider_id) or horsegpt.coach_can(l.id)));
$$;

create or replace function horsegpt.video_file_open(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and p_name is not null and (
    exists (select 1 from horsegpt.training_logs l where l.video_path = p_name and p_name like l.rider_id::text || '/%'
             and (horsegpt.coach_can(l.id)
                  or exists (select 1 from horsegpt.video_runs r where r.log_id = l.id and horsegpt.video_run_open(r.id))))
    or exists (select 1 from horsegpt.video_runs r where r.poster_path = p_name and p_name like r.owner_id::text || '/%' and horsegpt.video_run_open(r.id))
    or exists (select 1 from horsegpt.video_comments c where c.voice_path = p_name and p_name like c.author_id::text || '/%'
                and horsegpt.video_log_open(c.training_log_id) and not horsegpt.blocked_either(c.author_id)));
$$;
create policy horsegpt_records_video_open on storage.objects for select to authenticated
  using (bucket_id = 'records' and horsegpt.video_file_open(name));

-- The rows of a run hold account ids and the horse, so only its rider reads them. Everybody else gets the run through video_run_cards and
-- video_run_get below, which leave out what they may not know.
create policy video_run_marks_mine on horsegpt.video_run_marks for select to authenticated using (
  exists (select 1 from horsegpt.video_runs r where r.id = run_id and r.owner_id = (select auth.uid())));
create policy video_mark_edits_open on horsegpt.video_mark_edits for select to authenticated using (
  exists (select 1 from horsegpt.video_runs r where r.id = run_id and r.owner_id = (select auth.uid())));
create policy video_run_notes_mine on horsegpt.video_run_notes for select to authenticated using (
  asked_by = (select auth.uid()) or exists (select 1 from horsegpt.video_runs r where r.id = run_id and r.owner_id = (select auth.uid())));
grant select on horsegpt.video_run_marks, horsegpt.video_mark_edits, horsegpt.video_run_notes to authenticated;

-- A member reads their own comments here, to take one back; everybody's comments come from video_comment_list.
create policy video_comments_run_select on horsegpt.video_comments for select to authenticated
  using (author_id = (select auth.uid()));
create policy video_comments_run_insert on horsegpt.video_comments for insert to authenticated
  with check (author_id = (select auth.uid()) and horsegpt.video_can_comment(training_log_id));
create policy video_comments_run_rule on horsegpt.video_comments as restrictive for insert to authenticated
  with check (horsegpt.video_comment_ok(training_log_id));

-- Every comment under one video, with names a young rider's privacy allows.
create or replace function horsegpt.video_comment_list(p_log uuid)
returns table (id uuid, parent_id uuid, at_ms integer, body text, drawing jsonb, voice_path text, voice_ms integer, created_at timestamptz,
  author_name text, mine boolean, by_rider boolean, by_coach boolean)
language sql stable security definer set search_path = '' as $$
  select c.id, c.parent_id, c.at_ms, c.body, c.drawing, c.voice_path, c.voice_ms, c.created_at,
         coalesce(horsegpt.safe_name(c.author_id), 'A member'), c.author_id = (select auth.uid()), c.author_id = l.rider_id,
         exists (select 1 from horsegpt.video_shares s where s.training_log_id = l.id and s.coach_id = c.author_id and s.revoked_at is null)
    from horsegpt.video_comments c join horsegpt.training_logs l on l.id = c.training_log_id
   where c.training_log_id = p_log and horsegpt.video_log_open(p_log) and not horsegpt.blocked_either(c.author_id)
   order by c.at_ms, c.created_at limit 1000;
$$;

-- One card per run. Keeps the order it was asked for and leaves out what the member may not open.
create or replace function horsegpt.video_run_cards(p_runs uuid[])
returns table (run_id uuid, log_id uuid, mine boolean, owner_name text, owner_no bigint, animal_id uuid, horse_name text, run_on date, arena text, arena_key text,
  place text, event_name text, ground text, pattern text, size text, tags text[], best_ms integer, video_ms integer, official_ms integer, splits_ms integer[],
  audience text, poster_path text, video_path text, is_best boolean, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id, r.log_id, r.owner_id = (select auth.uid()), coalesce(horsegpt.safe_name(r.owner_id), 'A member'),
         case when not horsegpt.is_minor_account(r.owner_id) then ac.member_no end,
         case when horsegpt.can_view_animal(r.animal_id) then r.animal_id end,
         case when horsegpt.can_view_animal(r.animal_id) or r.owner_id = (select auth.uid()) then coalesce(nullif(btrim(a.barn_name), ''), a.name) end,
         r.run_on, r.arena, r.arena_key, r.place, r.event_name, r.ground, r.pattern, r.size, r.tags, r.best_ms, r.video_ms, r.official_ms, r.splits_ms,
         r.audience, r.poster_path, l.video_path,
         r.animal_id is not null and r.best_ms is not null and not exists (
           select 1 from horsegpt.video_runs b where b.animal_id = r.animal_id and b.pattern = r.pattern and b.size is not distinct from r.size
             and b.best_ms < r.best_ms and b.hidden_at is null and (b.audience = 'everyone' or b.owner_id = (select auth.uid()))),
         r.created_at
    from unnest(p_runs[1:500]) with ordinality as w(id, n)
    join horsegpt.video_runs r on r.id = w.id
    join horsegpt.training_logs l on l.id = r.log_id
    join horsegpt.accounts ac on ac.user_id = r.owner_id
    left join horsegpt.animals a on a.id = r.animal_id
   where horsegpt.video_run_open(r.id)
   order by w.n;
$$;

-- p_scope: mine, following (people and horses I follow), or everyone. p_want narrows it: animal, arena, pattern, size, tag, ground, from, to, words, sort.
create or replace function horsegpt.video_run_list(p_scope text, p_want jsonb default '{}', p_limit integer default null, p_skip integer default 0)
returns setof uuid language plpgsql stable security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_animal uuid := nullif(p_want ->> 'animal', '')::uuid;
  v_words text := '%' || replace(replace(lower(btrim(coalesce(p_want ->> 'words', ''))), '%', ''), '_', ' ') || '%';
  v_n integer := least(greatest(coalesce(p_limit, horsegpt.setting_int('video_browse_shown', 24)), 1), 200);
begin
  if not horsegpt.is_member() then return; end if;
  return query
    select r.id from horsegpt.video_runs r left join horsegpt.animals a on a.id = r.animal_id
     where case p_scope
             when 'mine' then r.owner_id = v_me
             when 'following' then r.owner_id <> v_me and (
                  exists (select 1 from horsegpt.follows f where f.follower = v_me and f.target_kind = 'member' and f.target_id = r.owner_id)
                  or exists (select 1 from horsegpt.follows f where f.follower = v_me and f.target_kind = 'animal' and f.target_id = r.animal_id))
             when 'horse' then v_animal is not null
             else r.audience = 'everyone' and r.hidden_at is null end
       and (v_animal is null or r.animal_id = v_animal)
       and (p_want ->> 'arena' is null or r.arena_key = p_want ->> 'arena')
       and (p_want ->> 'pattern' is null or r.pattern = p_want ->> 'pattern')
       and (p_want ->> 'size' is null or r.size = p_want ->> 'size')
       and (p_want ->> 'tag' is null or p_want ->> 'tag' = any (r.tags))
       and (p_want ->> 'ground' is null or r.ground = p_want ->> 'ground')
       and (p_want ->> 'from' is null or r.run_on >= (p_want ->> 'from')::date)
       and (p_want ->> 'to' is null or r.run_on <= (p_want ->> 'to')::date)
       and (v_words = '%%' or lower(concat_ws(' ', r.arena, r.place, r.event_name, array_to_string(r.tags, ' '))) like v_words
            or ((r.owner_id = v_me or horsegpt.can_view_animal(r.animal_id)) and lower(concat_ws(' ', a.name, a.barn_name, a.sire)) like v_words))
       and horsegpt.video_run_open(r.id)
     order by case when p_want ->> 'sort' = 'fast' then r.best_ms end asc nulls last, r.run_on desc, r.created_at desc
     limit v_n offset greatest(coalesce(p_skip, 0), 0);
end $$;

-- Everything the run's own page needs.
create or replace function horsegpt.video_run_get(p_log uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select to_jsonb(c) || jsonb_build_object(
      'fps', r.fps, 'with_mount', r.with_mount, 'start_ms', r.start_ms, 'finish_ms', r.finish_ms, 'plus_minus_ms', r.plus_minus_ms,
      'official_from', r.official_from, 'official_note', r.official_note, 'numbers', r.numbers, 'hidden', r.hidden_at is not null,
      'notes', case when c.mine then l.notes end,
      'coach', horsegpt.coach_can(r.log_id), 'parent', horsegpt.is_linked_parent((select auth.uid()), r.owner_id),
      'can_comment', horsegpt.video_can_comment(r.log_id),
      'can_voice', horsegpt.video_can_voice(r.log_id),
      'audience_held', r.audience_by is not null and r.audience_by <> r.owner_id and (c.mine or horsegpt.is_linked_parent((select auth.uid()), r.owner_id)),
      'best_log', (select b.log_id from horsegpt.video_runs b
                    where b.animal_id = r.animal_id and b.pattern = r.pattern and b.size is not distinct from r.size and b.id <> r.id and b.best_ms is not null
                      and horsegpt.video_run_open(b.id) order by b.best_ms, b.run_on limit 1),
      'following', r.animal_id is not null and exists (select 1 from horsegpt.follows f where f.follower = (select auth.uid()) and f.target_kind = 'animal' and f.target_id = r.animal_id),
      'marks', coalesce((select jsonb_agg(jsonb_build_object('part', m.part, 'spot', m.spot, 'at_ms', m.at_ms, 'plus_minus_ms', m.plus_minus_ms, 'x', m.x, 'y', m.y, 'how', m.how)
                                          order by m.at_ms, m.part) from horsegpt.video_run_marks m where m.run_id = r.id), '[]'),
      'edits', case when c.mine then (select count(*) from horsegpt.video_mark_edits e where e.run_id = r.id) else 0 end,
      'angles', coalesce((select jsonb_agg(x.log_id order by x.created_at) from horsegpt.video_runs x
                           where x.id <> r.id and (x.angle_of = coalesce(r.angle_of, r.id) or x.id = r.angle_of) and horsegpt.video_run_open(x.id)), '[]'))
    from horsegpt.video_runs r
    join horsegpt.training_logs l on l.id = r.log_id
    cross join lateral horsegpt.video_run_cards(array[r.id]) c
   where r.log_id = p_log;
$$;

-- The fastest filmed run of each horse at an arena. Filmed runs that are open to everybody only; never official results.
create or replace function horsegpt.video_board(p_arena text, p_pattern text, p_size text default null)
returns setof uuid language sql stable security definer set search_path = '' as $$
  select x.id from (
    select distinct on (coalesce(r.animal_id, r.owner_id)) r.id, r.best_ms, r.run_on
      from horsegpt.video_runs r
     where horsegpt.is_member() and horsegpt.flag_on('video_boards') and r.arena_key = p_arena and r.pattern = p_pattern
       and (p_size is null or r.size = p_size) and r.audience = 'everyone' and r.hidden_at is null and r.best_ms is not null
       and horsegpt.video_run_open(r.id)
     order by coalesce(r.animal_id, r.owner_id), r.best_ms, r.run_on) x
   order by x.best_ms, x.run_on limit horsegpt.setting_int('video_board_shown', 25);
$$;

create or replace function horsegpt.video_arenas(p_words text default null, p_limit integer default 100)
returns table (arena_key text, arena text, place text, runs bigint, horses bigint, last_on date, patterns text[])
language sql stable security definer set search_path = '' as $$
  select r.arena_key, (array_agg(r.arena order by r.created_at desc))[1], (array_agg(r.place order by r.created_at desc) filter (where r.place is not null))[1],
         count(*), count(distinct r.animal_id), max(r.run_on), array_agg(distinct r.pattern)
    from horsegpt.video_runs r
   where horsegpt.is_member() and r.arena_key is not null and r.hidden_at is null
     and (r.owner_id = (select auth.uid()) or (r.audience = 'everyone' and horsegpt.flag_on('video_runs_public') and not horsegpt.blocked_either(r.owner_id) and horsegpt.video_owner_ok(r.owner_id)))
     and (nullif(btrim(coalesce(p_words, '')), '') is null
          or strpos(r.arena_key, btrim(regexp_replace(lower(p_words), '[^a-z0-9]+', ' ', 'g'))) > 0 or strpos(lower(coalesce(r.place, '')), lower(btrim(p_words))) > 0)
   group by r.arena_key order by count(*) desc, max(r.run_on) desc limit least(greatest(coalesce(p_limit, 100), 1), 500);
$$;

-- Weeks in a row with a filmed run, counting back from this week or last week.
create or replace function horsegpt.video_streak()
returns integer language sql stable security definer set search_path = '' as $$
  with w as (select distinct date_trunc('week', r.run_on)::date as wk from horsegpt.video_runs r where r.owner_id = (select auth.uid()) and r.run_on <= current_date + 1),
  g as (select wk, wk + (row_number() over (order by wk desc) * 7)::int as grp from w)
  select coalesce((select count(*)::int from g where g.grp = (select x.grp from g x order by x.wk desc limit 1)
                    and (select max(wk) from w) >= date_trunc('week', current_date)::date - 7), 0);
$$;

-- One row per horse I filmed between two days.
create or replace function horsegpt.video_recap(p_from date, p_to date)
returns table (animal_id uuid, horse_name text, pattern text, runs bigint, arenas bigint, best_ms integer, best_log uuid, first_ms integer, last_ms integer, logs uuid[])
language sql stable security definer set search_path = '' as $$
  select r.animal_id, max(coalesce(nullif(btrim(a.barn_name), ''), a.name)), r.pattern, count(*), count(distinct r.arena_key), min(r.best_ms),
         (array_agg(r.log_id order by r.best_ms nulls last, r.run_on))[1],
         (array_agg(r.best_ms order by r.run_on, r.created_at) filter (where r.best_ms is not null))[1],
         (array_agg(r.best_ms order by r.run_on desc, r.created_at desc) filter (where r.best_ms is not null))[1],
         (array_agg(r.log_id order by r.run_on, r.created_at))[1:200]
    from horsegpt.video_runs r left join horsegpt.animals a on a.id = r.animal_id
   where r.owner_id = (select auth.uid()) and r.run_on between p_from and p_to
   group by r.animal_id, r.pattern having count(*) >= horsegpt.setting_int('video_recap_runs_min', 1)
   order by count(*) desc;
$$;

create or replace function horsegpt.video_on_this_day()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select r.id from horsegpt.video_runs r
   where r.owner_id = (select auth.uid()) and r.run_on < current_date
     and extract(month from r.run_on) = extract(month from current_date) and extract(day from r.run_on) = extract(day from current_date)
   order by r.run_on desc limit 5;
$$;

-- Saved and show results near this run, to use as its official time. Only the rider's own, and only for the same horse.
create or replace function horsegpt.video_official_matches(p_run uuid)
returns table (from_kind text, result_id uuid, official_ms integer, run_on date, event_name text, class_name text, place integer)
language sql stable security definer set search_path = '' as $$
  with r as (select v.* from horsegpt.video_runs v where v.id = p_run and v.owner_id = (select auth.uid()) and v.animal_id is not null)
  select x.* from (
    select 'saved_result', s.id, round(s.time_seconds * 1000)::int, s.run_on, s.event_name, s.class_name, s.place
      from horsegpt.app_runs s, r
     where s.owner_id = r.owner_id and s.animal_id = r.animal_id and s.time_seconds > 0 and s.time_seconds <= 3600
       and abs(s.run_on - r.run_on) <= horsegpt.setting_int('video_match_days', 1)
    union all
    select 'show_result', s.id, round(s.time_seconds * 1000)::int, coalesce(e.starts_on, s.as_of), e.name, c.name, s.place
      from horsegpt.results s join horsegpt.events e on e.id = s.event_id left join horsegpt.classes c on c.id = s.class_id, r
     where s.animal_id = r.animal_id and s.status = 'official' and s.time_seconds > 0 and s.time_seconds <= 3600
       and horsegpt.can_view_animal(s.animal_id)
       and r.run_on between e.starts_on - horsegpt.setting_int('video_match_days', 1) and coalesce(e.ends_on, e.starts_on) + horsegpt.setting_int('video_match_days', 1)
  ) x(from_kind, result_id, official_ms, run_on, event_name, class_name, place), r
  order by abs(x.official_ms - coalesce(r.video_ms, x.official_ms)), x.run_on limit 10;
$$;

create or replace function horsegpt.video_model_ok(p_key text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.video_models m where m.key = p_key and m.enabled and m.cleared);
$$;

revoke all on function horsegpt.video_owner_ok(uuid), horsegpt.video_me_ok(), horsegpt.video_start_audience(), horsegpt.video_run_open(uuid), horsegpt.video_log_locked(uuid), horsegpt.video_log_open(uuid), horsegpt.video_log_is_run(uuid), horsegpt.video_can_comment(uuid),
  horsegpt.video_comment_ok(uuid), horsegpt.video_can_voice(uuid),
  horsegpt.video_file_open(text), horsegpt.video_comment_list(uuid), horsegpt.video_run_cards(uuid[]), horsegpt.video_run_list(text, jsonb, integer, integer), horsegpt.video_run_get(uuid),
  horsegpt.video_board(text, text, text), horsegpt.video_arenas(text, integer), horsegpt.video_streak(), horsegpt.video_recap(date, date), horsegpt.video_on_this_day(),
  horsegpt.video_official_matches(uuid), horsegpt.video_model_ok(text) from public, anon, authenticated;
grant execute on function horsegpt.video_me_ok(), horsegpt.video_start_audience(), horsegpt.video_run_open(uuid), horsegpt.video_log_locked(uuid), horsegpt.video_log_open(uuid), horsegpt.video_log_is_run(uuid), horsegpt.video_can_comment(uuid),
  horsegpt.video_comment_ok(uuid), horsegpt.video_can_voice(uuid),
  horsegpt.video_file_open(text), horsegpt.video_comment_list(uuid), horsegpt.video_run_cards(uuid[]), horsegpt.video_run_list(text, jsonb, integer, integer), horsegpt.video_run_get(uuid),
  horsegpt.video_board(text, text, text), horsegpt.video_arenas(text, integer), horsegpt.video_streak(), horsegpt.video_recap(date, date), horsegpt.video_on_this_day(),
  horsegpt.video_official_matches(uuid), horsegpt.video_model_ok(text) to authenticated;
