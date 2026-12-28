-- Saving a filmed run and everything a member does to it: who sees it, tags, the official time, crossings, measurements, comments with replies
-- and voice notes, reports, and claiming an event clip. Changes no saved row.
-- Undo: supabase/undo/UNDO_20261226235300_horsegpt_video_writing.sql

-- A video on a training log is always the rider's own file, so nobody can open another member's video by writing its address on their own ride.
create or replace function horsegpt.guard_training_video()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.video_path is not null and (tg_op = 'INSERT' or new.video_path is distinct from old.video_path)
     and new.video_path not like new.rider_id::text || '/%' and new.video_path not like 'user/' || new.rider_id::text || '/%' then
    raise exception 'HG_NOT_YOUR_VIDEO: add a video you sent yourself' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger training_logs_own_video before insert or update of video_path on horsegpt.training_logs for each row execute function horsegpt.guard_training_video();

-- The log under a filmed run stays with the rider who filmed it.
create or replace function horsegpt.guard_run_log()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.rider_id is distinct from old.rider_id and exists (select 1 from horsegpt.video_runs r where r.log_id = old.id) then
    raise exception 'HG_NOT_YOURS: a filmed run stays with its rider' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger training_logs_run_rider before update of rider_id on horsegpt.training_logs for each row execute function horsegpt.guard_run_log();

create or replace function horsegpt.video_audience_rank(p text)
returns integer language sql immutable set search_path = '' as $$
  select case p when 'only_me' then 0 when 'team' then 1 when 'followers' then 2 when 'everyone' then 3 end;
$$;

create or replace function horsegpt.video_clean_tags(p jsonb)
returns text[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(t order by n), '{}') from (
    select left(btrim(value), 40) as t, min(ordinality) as n from jsonb_array_elements_text(case when jsonb_typeof(p) = 'array' then p else '[]' end) with ordinality
     where btrim(value) <> '' group by 1 order by 2 limit horsegpt.setting_int('video_tags_max', 10)) x;
$$;

-- Saves a run with its video in one go: the training log, the run and its crossings. Sending the same run twice (a phone trying again) saves it once.
create or replace function horsegpt.video_run_save(p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_ref uuid := nullif(p ->> 'client_ref', '')::uuid;
  v_animal uuid := nullif(p ->> 'animal', '')::uuid;
  v_audience text := coalesce(nullif(p ->> 'audience', ''), horsegpt.video_start_audience());
  v_path text := p ->> 'video_path';
  v_pattern text := coalesce(nullif(p ->> 'pattern', ''), 'barrels');
  v_angle uuid; v_log uuid; v_run uuid; v_splits integer[]; m jsonb;
begin
  if v_me is null or not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if v_ref is not null then
    select l.id into v_log from horsegpt.training_logs l where l.client_ref = v_ref and l.rider_id = v_me;
    if v_log is not null then return v_log; end if;
  end if;
  if v_path is null or v_path !~ ('^' || v_me::text || '/video/[0-9a-f-]{36}\.(mp4|mov|webm)$') then
    raise exception 'HG_NO_VIDEO: the video did not arrive' using errcode = '22023';
  end if;
  if nullif(p ->> 'poster_path', '') !~ ('^' || v_me::text || '/video/[0-9a-f-]{36}\.jpg$') then
    raise exception 'HG_NOT_YOUR_VIDEO: that picture is not yours' using errcode = '42501';
  end if;
  if v_animal is not null and not horsegpt.can_see_horse(v_animal, 'training') then raise exception 'HG_NOT_YOUR_HORSE: pick one of your horses' using errcode = '42501'; end if;
  if v_audience not in ('everyone', 'followers', 'team', 'only_me') then raise exception 'HG_BAD_AUDIENCE' using errcode = '22023'; end if;
  if v_audience = 'team' and v_animal is null then v_audience := 'only_me'; end if;
  if v_audience <> 'only_me' and not horsegpt.video_owner_ok(v_me) then raise exception 'HG_PARENT_NEEDED: link a parent before sharing a run' using errcode = '42501'; end if;
  if v_pattern <> 'other' and not exists (select 1 from horsegpt.video_patterns t where t.key = v_pattern) then raise exception 'HG_BAD_PATTERN' using errcode = '22023'; end if;
  if jsonb_typeof(p -> 'splits') = 'array' then select array_agg(value::integer order by ordinality) into v_splits from jsonb_array_elements_text(p -> 'splits') with ordinality; end if;
  if nullif(p ->> 'angle_of', '') is not null then
    select coalesce(r.angle_of, r.id) into v_angle from horsegpt.video_runs r where r.log_id = (p ->> 'angle_of')::uuid and r.owner_id = v_me;
    if v_angle is null then raise exception 'HG_NOT_FOUND: that run is not yours' using errcode = '22023'; end if;
  end if;
  insert into horsegpt.training_logs (rider_id, animal_id, kind, on_date, what, notes, run_time_ms, splits_ms, pattern, video_path, source, event_name, client_ref)
  values (v_me, v_animal, 'run', coalesce(nullif(p ->> 'run_on', '')::date, current_date), 'Run timed from video', nullif(left(btrim(coalesce(p ->> 'notes', '')), 4000), ''),
          (p ->> 'video_ms')::integer, v_splits, v_pattern, v_path, 'video', nullif(left(btrim(coalesce(p ->> 'event_name', '')), 120), ''), v_ref)
  returning id into v_log;
  insert into horsegpt.video_runs (log_id, owner_id, animal_id, audience, run_on, arena, place, event_name, ground, pattern, size, tags, fps, with_mount, start_ms, finish_ms,
                                   video_ms, plus_minus_ms, splits_ms, angle_of, poster_path)
  values (v_log, v_me, v_animal, v_audience, coalesce(nullif(p ->> 'run_on', '')::date, current_date), nullif(left(btrim(coalesce(p ->> 'arena', '')), 120), ''),
          nullif(left(btrim(coalesce(p ->> 'place', '')), 120), ''), nullif(left(btrim(coalesce(p ->> 'event_name', '')), 120), ''), nullif(left(btrim(coalesce(p ->> 'ground', '')), 40), ''),
          v_pattern, nullif(left(coalesce(p ->> 'size', ''), 40), ''), horsegpt.video_clean_tags(p -> 'tags'), nullif(p ->> 'fps', '')::numeric, coalesce((p ->> 'with_mount')::boolean, false),
          (p ->> 'start_ms')::integer, (p ->> 'finish_ms')::integer, (p ->> 'video_ms')::integer, (p ->> 'plus_minus_ms')::integer, v_splits, v_angle, nullif(p ->> 'poster_path', ''))
  returning id into v_run;
  if jsonb_typeof(p -> 'marks') = 'array' then
    for m in select value from jsonb_array_elements(p -> 'marks') limit 60 loop
      insert into horsegpt.video_run_marks (run_id, part, spot, at_ms, plus_minus_ms, x, y, how, edited_by)
      values (v_run, m ->> 'part', m ->> 'spot', (m ->> 'at_ms')::integer, (m ->> 'plus_minus_ms')::integer, (m ->> 'x')::numeric, (m ->> 'y')::numeric,
              coalesce(m ->> 'how', 'found'), case when m ->> 'how' = 'hand' then v_me end)
      on conflict (run_id, part, spot) do nothing;
    end loop;
  end if;
  return v_log;
end $$;

-- Who sees a run. The rider sets it; a linked parent can set it too, and what a parent set can only be loosened by the parent.
create or replace function horsegpt.video_run_audience(p_log uuid, p_audience text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); r horsegpt.video_runs%rowtype; v_parent boolean;
begin
  select * into r from horsegpt.video_runs where log_id = p_log for update;
  v_parent := r.id is not null and v_me is not null and horsegpt.is_linked_parent(v_me, r.owner_id);
  if r.id is null or not horsegpt.is_member() or (r.owner_id <> v_me and not v_parent) then raise exception 'HG_NOT_FOUND: that run is not yours' using errcode = '42501'; end if;
  if horsegpt.video_audience_rank(p_audience) is null then raise exception 'HG_BAD_AUDIENCE' using errcode = '22023'; end if;
  if p_audience = 'team' and r.animal_id is null then raise exception 'HG_NEEDS_HORSE: pick a horse first, its team is who would see it' using errcode = '22023'; end if;
  if p_audience <> 'only_me' and not horsegpt.video_owner_ok(r.owner_id) then raise exception 'HG_PARENT_NEEDED: link a parent before sharing a run' using errcode = '42501'; end if;
  if not v_parent and r.audience_by is not null and r.audience_by <> r.owner_id and horsegpt.is_linked_parent(r.audience_by, r.owner_id)
     and horsegpt.video_audience_rank(p_audience) > horsegpt.video_audience_rank(r.audience) then
    raise exception 'HG_PARENT_SET: a parent chose who sees this run' using errcode = '42501';
  end if;
  update horsegpt.video_runs set audience = p_audience,
         audience_by = case when v_parent or r.audience_by is null or r.audience_by = r.owner_id then v_me else r.audience_by end where id = r.id;
  return p_audience;
end $$;

-- Changes the facts of a run: only what is sent changes, and the training log follows.
create or replace function horsegpt.video_run_edit(p_log uuid, p jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); r horsegpt.video_runs%rowtype; v_animal uuid;
begin
  select * into r from horsegpt.video_runs where log_id = p_log and owner_id = v_me for update;
  if r.id is null or not horsegpt.is_member() then raise exception 'HG_NOT_FOUND: that run is not yours' using errcode = '42501'; end if;
  v_animal := case when p ? 'animal' then nullif(p ->> 'animal', '')::uuid else r.animal_id end;
  if v_animal is distinct from r.animal_id and v_animal is not null and not horsegpt.can_see_horse(v_animal, 'training') then
    raise exception 'HG_NOT_YOUR_HORSE: pick one of your horses' using errcode = '42501';
  end if;
  if p ? 'pattern' and p ->> 'pattern' <> 'other' and not exists (select 1 from horsegpt.video_patterns t where t.key = p ->> 'pattern') then raise exception 'HG_BAD_PATTERN' using errcode = '22023'; end if;
  update horsegpt.video_runs set
    animal_id = v_animal,
    audience = case when v_animal is null and audience = 'team' then 'only_me' else audience end,
    run_on = case when nullif(p ->> 'run_on', '') is not null then (p ->> 'run_on')::date else run_on end,
    arena = case when p ? 'arena' then nullif(left(btrim(coalesce(p ->> 'arena', '')), 120), '') else arena end,
    place = case when p ? 'place' then nullif(left(btrim(coalesce(p ->> 'place', '')), 120), '') else place end,
    event_name = case when p ? 'event_name' then nullif(left(btrim(coalesce(p ->> 'event_name', '')), 120), '') else event_name end,
    ground = case when p ? 'ground' then nullif(left(btrim(coalesce(p ->> 'ground', '')), 40), '') else ground end,
    pattern = case when nullif(p ->> 'pattern', '') is not null then p ->> 'pattern' else pattern end,
    size = case when p ? 'size' then nullif(left(coalesce(p ->> 'size', ''), 40), '') else size end,
    tags = case when p ? 'tags' then horsegpt.video_clean_tags(p -> 'tags') else tags end,
    with_mount = case when p ? 'with_mount' then coalesce((p ->> 'with_mount')::boolean, false) else with_mount end,
    numbers = case when jsonb_typeof(p -> 'numbers') = 'object' then p -> 'numbers' else numbers end
   where id = r.id returning * into r;
  update horsegpt.training_logs set animal_id = r.animal_id, on_date = r.run_on, pattern = r.pattern, event_name = r.event_name,
         notes = case when p ? 'notes' then nullif(left(btrim(coalesce(p ->> 'notes', '')), 4000), '') else notes end where id = p_log;
end $$;

-- The official time always wins over the time from the video. p_ms null takes it off again.
create or replace function horsegpt.video_run_official(p_log uuid, p_from text, p_result uuid default null, p_ms integer default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); r horsegpt.video_runs%rowtype; f record;
begin
  select * into r from horsegpt.video_runs where log_id = p_log and owner_id = v_me for update;
  if r.id is null or not horsegpt.is_member() then raise exception 'HG_NOT_FOUND: that run is not yours' using errcode = '42501'; end if;
  if p_from = 'none' then
    update horsegpt.video_runs set official_ms = null, official_from = null, official_note = null, official_run_id = null where id = r.id;
  elsif p_from = 'typed' then
    if p_ms is null or p_ms <= 0 or p_ms > 3600000 then raise exception 'HG_BAD_TIME: type the time in seconds' using errcode = '22023'; end if;
    update horsegpt.video_runs set official_ms = p_ms, official_from = 'typed', official_note = null, official_run_id = null where id = r.id;
  else
    select * into f from horsegpt.video_official_matches(r.id) x where x.from_kind = p_from and x.result_id = p_result;
    if not found then raise exception 'HG_NOT_FOUND: that result does not fit this run' using errcode = '22023'; end if;
    update horsegpt.video_runs set official_ms = f.official_ms, official_from = p_from, official_note = left(concat_ws(', ', f.event_name, f.class_name), 200),
           official_run_id = case when p_from = 'saved_result' then f.result_id end where id = r.id;
  end if;
  select v.best_ms into r.best_ms from horsegpt.video_runs v where v.id = r.id;
  update horsegpt.training_logs set run_time_ms = r.best_ms where id = p_log;
  return r.best_ms;
end $$;

-- Moves or adds one crossing. The rider and a coach they invited may; every change is kept with who made it. The run time and splits follow.
create or replace function horsegpt.video_mark_set(p_log uuid, p_part text, p_spot text, p_at_ms integer, p_x numeric default null, p_y numeric default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); r horsegpt.video_runs%rowtype; v_old integer; v_s integer; v_f integer; v_turns integer[]; v_n integer; v_want integer; v_points integer[]; v_splits integer[];
begin
  select * into r from horsegpt.video_runs where log_id = p_log and hidden_at is null for update;
  if r.id is null or not horsegpt.is_member() or (r.owner_id <> v_me and not horsegpt.coach_can(p_log)) then raise exception 'HG_NOT_FOUND: you cannot change this run' using errcode = '42501'; end if;
  select m.at_ms into v_old from horsegpt.video_run_marks m where m.run_id = r.id and m.part = p_part and m.spot = p_spot;
  if p_at_ms is null then
    if p_part = 'nose' and p_spot in ('start', 'finish') then raise exception 'HG_NEEDS_MARK: the start and finish can be moved, not taken off' using errcode = '22023'; end if;
    delete from horsegpt.video_run_marks m where m.run_id = r.id and m.part = p_part and m.spot = p_spot;
  else
    insert into horsegpt.video_run_marks (run_id, part, spot, at_ms, x, y, how, edited_by) values (r.id, p_part, p_spot, p_at_ms, p_x, p_y, 'hand', v_me)
    on conflict (run_id, part, spot) do update set at_ms = excluded.at_ms, x = excluded.x, y = excluded.y, how = 'hand', edited_by = v_me, plus_minus_ms = null, updated_at = now();
  end if;
  insert into horsegpt.video_mark_edits (run_id, part, spot, old_ms, new_ms, by_user) values (r.id, p_part, p_spot, v_old, p_at_ms, v_me);
  if p_part <> 'nose' then return; end if;
  select max(m.at_ms) filter (where m.spot = 'start'), max(m.at_ms) filter (where m.spot = 'finish'),
         array_agg(m.at_ms order by m.spot) filter (where m.spot ~ '^b[1-9]$')
    into v_s, v_f, v_turns from horsegpt.video_run_marks m where m.run_id = r.id and m.part = 'nose';
  if v_s is null or v_f is null then return; end if;
  if v_f <= v_s then raise exception 'HG_ORDER: the finish has to come after the start' using errcode = '22023'; end if;
  select coalesce(max(jsonb_array_length(z -> 'turns')), 0) into v_want from horsegpt.video_patterns t, jsonb_array_elements(t.sizes) z where t.key = r.pattern;
  v_n := coalesce(cardinality(v_turns), 0);
  if v_n > 0 and v_n = v_want then
    v_points := array[v_s] || v_turns || array[v_f];
    select array_agg(v_points[i + 1] - v_points[i] order by i) into v_splits from generate_series(1, v_n + 1) i;
    if exists (select 1 from unnest(v_splits) d where d <= 0) then v_splits := null; end if;
  end if;
  update horsegpt.video_runs set start_ms = v_s, finish_ms = v_f, video_ms = v_f - v_s, splits_ms = v_splits,
         plus_minus_ms = case when p_spot in ('start', 'finish') then null else plus_minus_ms end where id = r.id returning * into r;
  update horsegpt.training_logs set run_time_ms = r.best_ms, splits_ms = v_splits where id = p_log;
end $$;

-- Comments: a reply stays under its own video, a voice note is the writer's own file, and one member can't flood a video that isn't theirs.
create or replace function horsegpt.guard_video_comment()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_rider uuid;
begin
  select l.rider_id into v_rider from horsegpt.training_logs l where l.id = new.training_log_id;
  if new.parent_id is not null and not exists (select 1 from horsegpt.video_comments c where c.id = new.parent_id and c.training_log_id = new.training_log_id and c.parent_id is null) then
    raise exception 'HG_BAD_REPLY: that comment is not on this video' using errcode = '22023';
  end if;
  if new.voice_path is not null then
    if not horsegpt.flag_on('video_voice_notes') then raise exception 'HG_OFF: voice notes are off right now' using errcode = '42501'; end if;
    if not horsegpt.video_can_voice(new.training_log_id) then raise exception 'HG_VOICE_YOUNG: write to a young rider instead' using errcode = '42501'; end if;
    if new.voice_path not like new.author_id::text || '/voice/%' then raise exception 'HG_NOT_YOURS: record your own voice note' using errcode = '42501'; end if;
    if coalesce(new.voice_ms, 0) <= 0 or new.voice_ms > horsegpt.setting_int('video_voice_seconds', 120) * 1000 + 2000 then raise exception 'HG_TOO_LONG: that voice note is too long' using errcode = '22023'; end if;
  end if;
  if new.author_id <> v_rider and not horsegpt.coach_can(new.training_log_id)
     and (select count(*) from horsegpt.video_comments c where c.author_id = new.author_id and c.created_at > now() - interval '1 day') >= horsegpt.setting_int('comments_per_day', 100) then
    raise exception 'HG_COMMENT_LIMIT: no more comments today' using errcode = '54000';
  end if;
  return new;
end $$;
create trigger video_comments_guard before insert on horsegpt.video_comments for each row execute function horsegpt.guard_video_comment();

-- Tells the rider, the coaches, and whoever is being answered. A filmed run's notice opens the run; a coached ride opens as before.
create or replace function horsegpt.on_video_comment()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_rider uuid; v_run boolean; v_link text; v_name text; v_asked uuid; r record;
begin
  select l.rider_id into v_rider from horsegpt.training_logs l where l.id = new.training_log_id;
  v_run := exists (select 1 from horsegpt.video_runs x where x.log_id = new.training_log_id);
  v_link := case when v_run then '/video/' else '/coaching/' end || new.training_log_id;
  v_name := case when v_run then coalesce(horsegpt.safe_name(new.author_id), 'A member') else horsegpt.display_name(new.author_id) end;
  select c.author_id into v_asked from horsegpt.video_comments c where c.id = new.parent_id;
  if v_asked is not null and v_asked is distinct from new.author_id and v_asked is distinct from v_rider then
    perform horsegpt.notify(v_asked, 'comments', 'video_comment', v_name || ' answered you on a video', left(new.body, 300), v_link, new.author_id, 'training_log', new.training_log_id);
  end if;
  if v_rider is distinct from new.author_id then
    perform horsegpt.notify(v_rider, 'comments', 'video_comment', v_name || case when v_run then ' commented on your run' else ' commented on your ride video' end,
      left(new.body, 300), v_link, new.author_id, 'training_log', new.training_log_id);
  else
    for r in select s.coach_id from horsegpt.video_shares s where s.training_log_id = new.training_log_id and s.revoked_at is null and s.coach_id is distinct from v_asked loop
      perform horsegpt.notify(r.coach_id, 'comments', 'video_comment', v_name || ' replied on a ride video',
        left(new.body, 300), v_link, new.author_id, 'training_log', new.training_log_id);
    end loop;
  end if;
  return new;
end $$;

create or replace function horsegpt.video_run_report(p_log uuid, p_reason text, p_note text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); r horsegpt.video_runs%rowtype; v_id uuid; a record;
begin
  select * into r from horsegpt.video_runs where log_id = p_log;
  if r.id is null or not horsegpt.video_run_open(r.id) then raise exception 'HG_NOT_FOUND: nothing to report' using errcode = '22023'; end if;
  if r.owner_id = v_me then raise exception 'HG_OWN_ITEM: this run is yours' using errcode = '22023'; end if;
  if p_reason is null or p_reason not in ('spam', 'fake', 'harassment', 'animal_welfare', 'minor', 'inappropriate', 'other') then raise exception 'HG_BAD_REASON: pick a reason' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.video_run_reports x where x.reporter = v_me and x.created_at > now() - interval '1 day') >= horsegpt.setting_int('reports_per_day', 10) then
    raise exception 'HG_REPORT_LIMIT: no more reports today' using errcode = '54000';
  end if;
  insert into horsegpt.video_run_reports (run_id, reporter, reason, note) values (r.id, v_me, p_reason, nullif(left(btrim(coalesce(p_note, '')), 1000), ''))
  on conflict (run_id, reporter) where status = 'open' do nothing returning id into v_id;
  if v_id is not null and p_reason in ('minor', 'animal_welfare') then
    for a in select ad.user_id from horsegpt.admins ad loop
      perform horsegpt.notify(a.user_id, 'safety', 'urgent_report', case p_reason when 'minor' then 'Urgent report: a minor may be at risk' else 'Urgent report: animal welfare' end,
        null, '/admin/video', null, 'report', v_id);
    end loop;
  end if;
  return 'ok';
end $$;

-- Event clips. Members see clips only from events that gave written permission and are switched on.
create or replace function horsegpt.video_clip_list(p_words text default null, p_mine boolean default false)
returns table (id uuid, event_name text, draw_no integer, horse_name text, rider_name text, start_s numeric, end_s numeric, stream_url text, claim_state text, mine boolean, fee_cents integer, animal_id uuid)
language sql stable security definer set search_path = '' as $$
  select c.id, s.event_name, c.draw_no, c.horse_name, c.rider_name, c.start_s, c.end_s, s.stream_url, c.claim_state, coalesce(c.claimed_by = (select auth.uid()), false),
         coalesce(s.claim_fee_cents, horsegpt.setting_int('video_clip_fee_cents', 0)), case when horsegpt.can_view_animal(c.animal_id) then c.animal_id end
    from horsegpt.video_clips c join horsegpt.video_event_sources s on s.id = c.source_id
   where horsegpt.is_member() and horsegpt.flag_on('video_event_clips') and s.enabled
     and (not p_mine or c.claimed_by = (select auth.uid()))
     and (nullif(btrim(coalesce(p_words, '')), '') is null
          or strpos(lower(concat_ws(' ', s.event_name, c.horse_name, c.rider_name)), lower(btrim(p_words))) > 0)
   order by s.created_at desc, c.draw_no limit 200;
$$;

-- A clip is the rider's or the horse owner's. When the names on the draw match, it is theirs at once; otherwise staff checks it.
create or replace function horsegpt.video_clip_claim(p_clip uuid, p_animal uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); c record; a horsegpt.animals%rowtype; v_state text;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.flag_on('video_event_clips') then raise exception 'HG_OFF: event clips are off right now' using errcode = '42501'; end if;
  select k.id, k.horse_name, k.rider_name, k.claim_state, k.claimed_by, coalesce(s.claim_fee_cents, horsegpt.setting_int('video_clip_fee_cents', 0)) as fee into c
    from horsegpt.video_clips k join horsegpt.video_event_sources s on s.id = k.source_id where k.id = p_clip and s.enabled for update of k;
  if c.id is null then raise exception 'HG_NOT_FOUND: that clip is gone' using errcode = '22023'; end if;
  if c.claim_state <> 'open' then raise exception 'HG_TAKEN: somebody already claimed this clip' using errcode = '22023'; end if;
  if c.fee > 0 then raise exception 'HG_PAID_CLIP: clips with a fee are not open yet' using errcode = '22023'; end if;
  select * into a from horsegpt.animals x where x.id = p_animal and x.owner_id = v_me;
  if a.id is null then raise exception 'HG_NOT_YOUR_HORSE: pick one of your horses' using errcode = '42501'; end if;
  v_state := case when lower(btrim(c.horse_name)) in (lower(btrim(a.name)), lower(btrim(coalesce(a.barn_name, '')))) and btrim(coalesce(c.horse_name, '')) <> ''
                       and exists (select 1 from horsegpt.accounts x where x.user_id = v_me and lower(btrim(c.rider_name)) = lower(btrim(x.first_name || ' ' || x.last_name)))
                  then 'claimed' else 'waiting' end;
  update horsegpt.video_clips set claimed_by = v_me, animal_id = a.id, claim_state = v_state, claimed_at = now() where id = c.id;
  return v_state;
end $$;

update storage.buckets set allowed_mime_types = allowed_mime_types || array['video/webm', 'audio/webm', 'audio/mp4', 'audio/ogg']
 where id = 'records' and not allowed_mime_types @> array['video/webm'];

revoke all on function horsegpt.guard_training_video(), horsegpt.guard_run_log(), horsegpt.video_audience_rank(text), horsegpt.video_clean_tags(jsonb), horsegpt.video_run_save(jsonb), horsegpt.video_run_audience(uuid, text),
  horsegpt.video_run_edit(uuid, jsonb), horsegpt.video_run_official(uuid, text, uuid, integer), horsegpt.video_mark_set(uuid, text, text, integer, numeric, numeric), horsegpt.guard_video_comment(),
  horsegpt.video_run_report(uuid, text, text), horsegpt.video_clip_list(text, boolean), horsegpt.video_clip_claim(uuid, uuid) from public, anon, authenticated;
grant execute on function horsegpt.video_run_save(jsonb), horsegpt.video_run_audience(uuid, text), horsegpt.video_run_edit(uuid, jsonb), horsegpt.video_run_official(uuid, text, uuid, integer),
  horsegpt.video_mark_set(uuid, text, text, integer, numeric, numeric), horsegpt.video_run_report(uuid, text, text), horsegpt.video_clip_list(text, boolean), horsegpt.video_clip_claim(uuid, uuid) to authenticated;
