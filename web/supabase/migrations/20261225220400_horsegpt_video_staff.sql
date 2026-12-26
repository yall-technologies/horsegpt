-- What staff does for the video app: reports of runs, which video models may run, the patterns, and event videos with their clips.
-- Every change is written to the audit log. Changes no saved row. Undo: supabase/undo/UNDO_20261225220400_horsegpt_video_staff.sql
create or replace function horsegpt.video_admin_need()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
end $$;

create or replace function horsegpt.admin_video_reports()
returns table (id uuid, log_id uuid, reason text, note text, reporter_name text, owner_name text, horse_name text, hidden boolean, created_at timestamptz, same_run bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform horsegpt.video_admin_need();
  return query
    select x.id, r.log_id, x.reason, x.note, horsegpt.display_name(x.reporter), horsegpt.display_name(r.owner_id), a.name, r.hidden_at is not null, x.created_at,
           count(*) over (partition by x.run_id)
      from horsegpt.video_run_reports x join horsegpt.video_runs r on r.id = x.run_id left join horsegpt.animals a on a.id = r.animal_id
     where x.status = 'open' order by (x.reason in ('minor', 'animal_welfare')) desc, x.created_at limit 200;
end $$;

create or replace function horsegpt.admin_video_report_close(p_report uuid, p_hide boolean, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_run uuid; v_log uuid; v_owner uuid;
begin
  perform horsegpt.video_admin_need();
  if nullif(btrim(coalesce(p_reason, '')), '') is null then raise exception 'HG_REASON_NEEDED' using errcode = '22023'; end if;
  select x.run_id into v_run from horsegpt.video_run_reports x where x.id = p_report and x.status = 'open';
  if v_run is null then raise exception 'HG_NOT_OPEN: this report is already closed' using errcode = '22023'; end if;
  update horsegpt.video_run_reports set status = case when p_hide then 'hidden' else 'left_up' end, closed_by = (select auth.uid()), closed_at = now() where run_id = v_run and status = 'open';
  if p_hide then
    update horsegpt.video_runs set hidden_at = now(), hidden_by = (select auth.uid()) where id = v_run and hidden_at is null returning log_id, owner_id into v_log, v_owner;
    if v_owner is not null then
      perform horsegpt.notify(v_owner, 'safety', 'video_hidden', 'We took one of your runs down', left(p_reason, 300), '/video/' || v_log, null, 'training_log', v_log);
    end if;
  end if;
  perform horsegpt.audit_write('video_report_close', 'video_run', v_run::text, null, jsonb_build_object('hidden', p_hide), p_reason);
end $$;

create or replace function horsegpt.admin_video_runs_hidden()
returns table (log_id uuid, owner_name text, horse_name text, run_on date, hidden_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform horsegpt.video_admin_need();
  return query
    select r.log_id, horsegpt.display_name(r.owner_id), a.name, r.run_on, r.hidden_at
      from horsegpt.video_runs r left join horsegpt.animals a on a.id = r.animal_id where r.hidden_at is not null order by r.hidden_at desc limit 200;
end $$;

create or replace function horsegpt.admin_video_run_unhide(p_log uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_run uuid;
begin
  perform horsegpt.video_admin_need();
  if nullif(btrim(coalesce(p_reason, '')), '') is null then raise exception 'HG_REASON_NEEDED' using errcode = '22023'; end if;
  update horsegpt.video_runs set hidden_at = null, hidden_by = null where log_id = p_log and hidden_at is not null returning id into v_run;
  if v_run is null then raise exception 'HG_NOT_FOUND: that run is not hidden' using errcode = '22023'; end if;
  perform horsegpt.audit_write('video_run_unhide', 'video_run', v_run::text, null, null, p_reason);
end $$;

create or replace function horsegpt.admin_video_models()
returns table (id uuid, key text, name text, used_for text, licence text, licence_url text, proof text, cleared boolean, enabled boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform horsegpt.video_admin_need();
  return query select m.id, m.key, m.name, m.used_for, m.licence, m.licence_url, m.proof, m.cleared, m.enabled from horsegpt.video_models m order by m.name;
end $$;

-- A model runs only with a written proof that its licence allows it. Taking the proof off turns the model off.
create or replace function horsegpt.admin_video_model_set(p_id uuid, p_licence text, p_proof text, p_cleared boolean, p_enabled boolean, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_before jsonb; v_after jsonb;
begin
  perform horsegpt.video_admin_need();
  if nullif(btrim(coalesce(p_reason, '')), '') is null then raise exception 'HG_REASON_NEEDED' using errcode = '22023'; end if;
  if p_cleared and nullif(btrim(coalesce(p_proof, '')), '') is null then raise exception 'HG_PROOF_NEEDED: write down the proof first' using errcode = '22023'; end if;
  if p_enabled and not p_cleared then raise exception 'HG_NOT_CLEARED: the licence is not cleared' using errcode = '22023'; end if;
  select to_jsonb(m) into v_before from horsegpt.video_models m where m.id = p_id;
  if v_before is null then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  update horsegpt.video_models m set licence = btrim(p_licence), proof = nullif(btrim(coalesce(p_proof, '')), ''), cleared = p_cleared, enabled = p_enabled, updated_at = now()
   where m.id = p_id returning to_jsonb(m) into v_after;
  perform horsegpt.audit_write('video_model_set', 'video_model', v_before ->> 'key', v_before, v_after, p_reason);
end $$;

create or replace function horsegpt.admin_video_pattern_save(p_key text, p_name text, p_turn_word text, p_sizes jsonb, p_active boolean, p_sort integer, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_before jsonb; v_after jsonb; z jsonb; t jsonb;
begin
  perform horsegpt.video_admin_need();
  if nullif(btrim(coalesce(p_reason, '')), '') is null then raise exception 'HG_REASON_NEEDED' using errcode = '22023'; end if;
  if jsonb_typeof(p_sizes) is distinct from 'array' or jsonb_array_length(p_sizes) = 0 then raise exception 'HG_BAD_SIZES: add at least one size' using errcode = '22023'; end if;
  for z in select value from jsonb_array_elements(p_sizes) loop
    if coalesce(z ->> 'key', '') !~ '^[a-z0-9_]{2,40}$' or nullif(btrim(coalesce(z ->> 'name', '')), '') is null or jsonb_typeof(z -> 'turns') is distinct from 'array' or jsonb_array_length(z -> 'turns') > 9 then
      raise exception 'HG_BAD_SIZES: each size needs a key, a name and up to 9 turns' using errcode = '22023';
    end if;
    for t in select value from jsonb_array_elements(z -> 'turns') loop
      if jsonb_typeof(t) is distinct from 'array' or jsonb_array_length(t) <> 2 or jsonb_typeof(t -> 0) <> 'number' or jsonb_typeof(t -> 1) <> 'number' then
        raise exception 'HG_BAD_SIZES: a turn is two numbers in feet, across and up' using errcode = '22023';
      end if;
    end loop;
  end loop;
  select to_jsonb(x) into v_before from horsegpt.video_patterns x where x.key = p_key;
  insert into horsegpt.video_patterns as x (key, name, turn_word, sizes, active, sort) values (p_key, btrim(p_name), btrim(p_turn_word), p_sizes, p_active, p_sort)
  on conflict (key) do update set name = excluded.name, turn_word = excluded.turn_word, sizes = excluded.sizes, active = excluded.active, sort = excluded.sort
  returning to_jsonb(x) into v_after;
  perform horsegpt.audit_write('video_pattern_save', 'video_pattern', p_key, v_before, v_after, p_reason);
end $$;

-- Every pattern, the ones that are off too. Members read only the ones in use.
create or replace function horsegpt.admin_video_patterns()
returns table (key text, name text, turn_word text, sizes jsonb, active boolean, sort integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform horsegpt.video_admin_need();
  return query select p.key, p.name, p.turn_word, p.sizes, p.active, p.sort from horsegpt.video_patterns p order by p.sort, p.key;
end $$;

-- An event's own fee and ad parts. Empty means the app's setting is used.
create or replace function horsegpt.admin_video_sources()
returns table (id uuid, event_name text, stream_url text, association text, filming_rule text, permission_proof text, claim_fee_cents integer, ad_fee_percent integer,
  ad_member_percent integer, enabled boolean, clips bigint, waiting bigint, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform horsegpt.video_admin_need();
  return query
    select s.id, s.event_name, s.stream_url, s.association, s.filming_rule, s.permission_proof, s.claim_fee_cents,
           s.ad_fee_percent, s.ad_member_percent, s.enabled,
           (select count(*) from horsegpt.video_clips c where c.source_id = s.id), (select count(*) from horsegpt.video_clips c where c.source_id = s.id and c.claim_state = 'waiting'), s.created_at
      from horsegpt.video_event_sources s order by s.created_at desc limit 200;
end $$;

create or replace function horsegpt.admin_video_source_save(p_id uuid, p jsonb, p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_before jsonb; v_after jsonb; v_on boolean := coalesce((p ->> 'enabled')::boolean, false);
begin
  perform horsegpt.video_admin_need();
  if nullif(btrim(coalesce(p_reason, '')), '') is null then raise exception 'HG_REASON_NEEDED' using errcode = '22023'; end if;
  if v_on and nullif(btrim(coalesce(p ->> 'permission_proof', '')), '') is null then raise exception 'HG_PROOF_NEEDED: write down the event''s permission first' using errcode = '22023'; end if;
  if p_id is null then
    insert into horsegpt.video_event_sources as s (event_name, stream_url, association, filming_rule, permission_proof, claim_fee_cents, ad_fee_percent, ad_member_percent, enabled, created_by)
    values (btrim(p ->> 'event_name'), btrim(p ->> 'stream_url'), nullif(btrim(coalesce(p ->> 'association', '')), ''), nullif(btrim(coalesce(p ->> 'filming_rule', '')), ''),
            nullif(btrim(coalesce(p ->> 'permission_proof', '')), ''), (p ->> 'claim_fee_cents')::integer, (p ->> 'ad_fee_percent')::integer, (p ->> 'ad_member_percent')::integer, v_on, (select auth.uid()))
    returning s.id, to_jsonb(s) into v_id, v_after;
  else
    select to_jsonb(s) into v_before from horsegpt.video_event_sources s where s.id = p_id;
    update horsegpt.video_event_sources s set event_name = btrim(p ->> 'event_name'), stream_url = btrim(p ->> 'stream_url'), association = nullif(btrim(coalesce(p ->> 'association', '')), ''),
           filming_rule = nullif(btrim(coalesce(p ->> 'filming_rule', '')), ''), permission_proof = nullif(btrim(coalesce(p ->> 'permission_proof', '')), ''),
           claim_fee_cents = (p ->> 'claim_fee_cents')::integer, ad_fee_percent = (p ->> 'ad_fee_percent')::integer, ad_member_percent = (p ->> 'ad_member_percent')::integer, enabled = v_on
     where s.id = p_id returning s.id, to_jsonb(s) into v_id, v_after;
    if v_id is null then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  end if;
  perform horsegpt.audit_write('video_source_save', 'video_event_source', v_id::text, v_before, v_after, p_reason);
  return v_id;
end $$;

-- Cuts an event's video by its draw order. Each line has a draw number, a horse, a rider and when the run starts. Clips somebody claimed are never changed.
create or replace function horsegpt.admin_video_clips_cut(p_source uuid, p_rows jsonb, p_reason text)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_n integer; v_len numeric := horsegpt.setting_int('video_clip_seconds', 45);
begin
  perform horsegpt.video_admin_need();
  if nullif(btrim(coalesce(p_reason, '')), '') is null then raise exception 'HG_REASON_NEEDED' using errcode = '22023'; end if;
  if not exists (select 1 from horsegpt.video_event_sources s where s.id = p_source) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 2000 then raise exception 'HG_BAD_LIST: 1 to 2000 lines' using errcode = '22023'; end if;
  insert into horsegpt.video_clips as c (source_id, draw_no, horse_name, rider_name, start_s, end_s)
  select p_source, (x ->> 'draw_no')::integer, nullif(left(btrim(coalesce(x ->> 'horse', '')), 120), ''), nullif(left(btrim(coalesce(x ->> 'rider', '')), 120), ''),
         (x ->> 'start_s')::numeric, coalesce((x ->> 'end_s')::numeric, (x ->> 'start_s')::numeric + v_len)
    from jsonb_array_elements(p_rows) x
  on conflict (source_id, draw_no) do update set horse_name = excluded.horse_name, rider_name = excluded.rider_name, start_s = excluded.start_s, end_s = excluded.end_s where c.claim_state = 'open';
  get diagnostics v_n = row_count;
  perform horsegpt.audit_write('video_clips_cut', 'video_event_source', p_source::text, null, jsonb_build_object('clips', v_n), p_reason);
  return v_n;
end $$;

create or replace function horsegpt.admin_video_claims()
returns table (id uuid, event_name text, draw_no integer, horse_name text, rider_name text, claimer text, claimed_horse text, claimed_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform horsegpt.video_admin_need();
  return query
    select c.id, s.event_name, c.draw_no, c.horse_name, c.rider_name, horsegpt.display_name(c.claimed_by), a.name, c.claimed_at
      from horsegpt.video_clips c join horsegpt.video_event_sources s on s.id = c.source_id left join horsegpt.animals a on a.id = c.animal_id
     where c.claim_state = 'waiting' order by c.claimed_at limit 200;
end $$;

create or replace function horsegpt.admin_video_claim_answer(p_clip uuid, p_yes boolean, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_who uuid; v_event text;
begin
  perform horsegpt.video_admin_need();
  if nullif(btrim(coalesce(p_reason, '')), '') is null then raise exception 'HG_REASON_NEEDED' using errcode = '22023'; end if;
  select c.claimed_by, s.event_name into v_who, v_event from horsegpt.video_clips c join horsegpt.video_event_sources s on s.id = c.source_id where c.id = p_clip and c.claim_state = 'waiting' for update of c;
  if v_event is null then raise exception 'HG_NOT_OPEN: that claim is already answered' using errcode = '22023'; end if;
  if p_yes then update horsegpt.video_clips set claim_state = 'claimed' where id = p_clip;
  else update horsegpt.video_clips set claim_state = 'open', claimed_by = null, animal_id = null, claimed_at = null where id = p_clip; end if;
  perform horsegpt.notify(v_who, 'horses', 'video_clip', case when p_yes then 'Your clip from ' else 'We couldn''t match your claim on a clip from ' end || v_event || case when p_yes then ' is ready' else '' end,
    case when not p_yes then left(p_reason, 300) end, '/video/clips', null, 'video_clip', p_clip);
  perform horsegpt.audit_write('video_claim_answer', 'video_clip', p_clip::text, null, jsonb_build_object('yes', p_yes), p_reason);
end $$;

-- The AI's answer about a run is saved by the app's own server, after the limits were checked there.
create or replace function horsegpt.video_note_save(p_log uuid, p_kind text, p_at_ms integer, p_question text, p_answer jsonb, p_model text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_run uuid; v_id uuid;
begin
  select r.id into v_run from horsegpt.video_runs r where r.log_id = p_log and (r.owner_id = v_me or horsegpt.coach_can(p_log));
  if v_run is null or not horsegpt.is_member() then raise exception 'HG_NOT_FOUND: you cannot ask about this run' using errcode = '42501'; end if;
  if not horsegpt.flag_on(case p_kind when 'notes' then 'video_ai_notes' else 'video_ask_frame' end) then raise exception 'HG_OFF' using errcode = '42501'; end if;
  insert into horsegpt.video_run_notes (run_id, asked_by, kind, at_ms, question, answer, model) values (v_run, v_me, p_kind, p_at_ms, nullif(left(btrim(coalesce(p_question, '')), 500), ''), p_answer, left(p_model, 80))
  returning id into v_id;
  return v_id;
end $$;

revoke all on function horsegpt.video_admin_need(), horsegpt.admin_video_reports(), horsegpt.admin_video_report_close(uuid, boolean, text), horsegpt.admin_video_run_unhide(uuid, text), horsegpt.admin_video_runs_hidden(), horsegpt.admin_video_patterns(),
  horsegpt.admin_video_models(), horsegpt.admin_video_model_set(uuid, text, text, boolean, boolean, text), horsegpt.admin_video_pattern_save(text, text, text, jsonb, boolean, integer, text),
  horsegpt.admin_video_sources(), horsegpt.admin_video_source_save(uuid, jsonb, text), horsegpt.admin_video_clips_cut(uuid, jsonb, text), horsegpt.admin_video_claims(),
  horsegpt.admin_video_claim_answer(uuid, boolean, text), horsegpt.video_note_save(uuid, text, integer, text, jsonb, text) from public, anon, authenticated;
grant execute on function horsegpt.admin_video_reports(), horsegpt.admin_video_report_close(uuid, boolean, text), horsegpt.admin_video_run_unhide(uuid, text), horsegpt.admin_video_runs_hidden(), horsegpt.admin_video_patterns(),
  horsegpt.admin_video_models(), horsegpt.admin_video_model_set(uuid, text, text, boolean, boolean, text), horsegpt.admin_video_pattern_save(text, text, text, jsonb, boolean, integer, text),
  horsegpt.admin_video_sources(), horsegpt.admin_video_source_save(uuid, jsonb, text), horsegpt.admin_video_clips_cut(uuid, jsonb, text), horsegpt.admin_video_claims(),
  horsegpt.admin_video_claim_answer(uuid, boolean, text), horsegpt.video_note_save(uuid, text, integer, text, jsonb, text) to authenticated;
