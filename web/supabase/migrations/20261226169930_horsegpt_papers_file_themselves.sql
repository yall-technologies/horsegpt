-- A Coggins paper and an event flyer handed over while no AI can read them are kept in the one reading line and filed when they are read.
-- Before: a Coggins waited in line but its later read made no Coggins record, so the member was asked to type the dates; a flyer wasn't kept at all.
-- Now: the file is marked with what it is to become. When an AI is back, the reader makes the Coggins record or the draft event and tells the member.
-- A date the paper doesn't show is never filled in: the file is sent back with the reason. A result that isn't proven is left off the record.
-- A paper that turns out to be something else is read as any other paper, and its lines wait for the member to check.
-- A paper whose last read ran out of time, or failed any other way, ends with a notice too, once, and the member can have it tried once more.
-- Adds two columns and six functions that only the server may call. Changes no saved row. Takes nothing away. Needs no new setting.
-- NOT APPLIED: waits for the owner's go by name. Undo: supabase/undo/UNDO_20261226169930_horsegpt_papers_file_themselves.sql

alter table horsegpt.uploads
  add column file_as text check (file_as in ('coggins', 'event_flyer')),
  add column file_tz text check (char_length(file_tz) <= 60);
comment on column horsegpt.uploads.file_as is 'What the reader makes from this file once it is read: a Coggins record or a draft event. Empty once that is done.';
comment on column horsegpt.uploads.file_tz is 'The time zone of the member who handed it over, for the reminder on their calendar.';

-- Marks a member's file and makes sure it is in line. True only when it really is, so the app promises only what will happen.
create or replace function horsegpt.paper_to_file(p_owner uuid, p_upload uuid, p_as text, p_tz text default null)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare v_up horsegpt.uploads%rowtype;
begin
  select * into v_up from horsegpt.uploads u where u.id = p_upload and u.owner_id = p_owner and u.status <> 'undone' for update;
  if not found or (p_as = 'coggins' and v_up.animal_id is null) then return false; end if;
  -- A reader that took the file before it was marked would only list its lines, so that turn ends here and a new one begins.
  update horsegpt.extraction_jobs j set status = 'failed', finished_at = now(), error = 'Read again, to be filed'
   where j.upload_id = p_upload and j.status = 'running';
  insert into horsegpt.extraction_jobs (upload_id, owner_id) values (p_upload, p_owner) on conflict do nothing;
  update horsegpt.uploads set file_as = p_as, file_tz = (select z.name from pg_catalog.pg_timezone_names z where z.name = p_tz), kind_hint = p_as,
         status = 'queued', retake_tip = null where id = p_upload;
  perform horsegpt.records_log(p_upload, null, 'to_file', null, p_as, null);
  return true;
end $$;

-- The paper was read: one Coggins record on the horse, as the member who added the paper, who must still be allowed to add one.
create or replace function horsegpt.paper_file_coggins(p_job uuid, p_tested date, p_good_until date, p_details jsonb, p_read jsonb, p_title text, p_body text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_up horsegpt.uploads%rowtype; v_was text := coalesce(current_setting('request.jwt.claims', true), ''); v_rec uuid; v_made boolean := false;
        v_result text := p_details ->> 'result'; v_tz text;
begin
  select u.* into v_up from horsegpt.extraction_jobs j join horsegpt.uploads u on u.id = j.upload_id
   where j.id = p_job and j.status = 'running' and u.file_as = 'coggins' for update;
  if not found then raise exception 'HG_JOB_NOT_RUNNING: that job is not running' using errcode = '22023'; end if;
  v_tz := coalesce(v_up.file_tz, 'UTC');
  if p_tested is null or p_good_until is null or p_tested > (now() at time zone v_tz)::date or p_good_until <= p_tested
     or v_result not in ('negative', 'positive') then
    raise exception 'HG_BAD_VALUE: the dates or the result' using errcode = '22023';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_up.owner_id, 'role', 'authenticated')::text, true);
  if not horsegpt.is_member() or not coalesce(horsegpt.can_edit_horse(v_up.animal_id, 'travel') or horsegpt.can_add_animal_records(v_up.animal_id, 'travel'), false) then
    raise exception 'HG_NOT_ALLOWED: this member can no longer add records to that horse' using errcode = '42501';
  end if;
  -- Saved by hand in the meantime: the same paper, or the same test with nothing new to say. A different result is never dropped.
  select r.id into v_rec from horsegpt.care_records r
   where r.animal_id = v_up.animal_id and r.kind = 'coggins'
     and (r.details ->> 'file_path' = v_up.file_path or (r.occurred_on = p_tested and (v_result is null or lower(r.details ->> 'result') = v_result)))
   order by r.created_at desc limit 1;
  if v_rec is null then
    v_rec := (horsegpt.care_record_add(p_animal => v_up.animal_id, p_area => 'travel', p_kind => 'coggins', p_occurred_on => p_tested,
      p_details => p_details || jsonb_build_object('from', 'coggins_waiting', 'expires_on', p_good_until, 'file_path', v_up.file_path),
      p_title => 'Coggins test', p_next_due_on => p_good_until, p_tz => v_tz) ->> 'record_id')::uuid;
    update horsegpt.care_records set expires_on = p_good_until where id = v_rec;
    v_made := true;
  end if;
  perform set_config('request.jwt.claims', v_was, true);
  perform horsegpt.extraction_complete(p_job, p_read || jsonb_build_object('kind', 'coggins', 'report_date', p_tested));
  update horsegpt.uploads set status = 'saved', saved_at = now(), file_as = null where id = v_up.id;
  insert into horsegpt.upload_links (upload_id, target_kind, target_id, action) values (v_up.id, 'care_record', v_rec, case when v_made then 'created' else 'linked' end)
  on conflict (upload_id, target_kind, target_id) do update set undone_at = null;
  if v_made then
    perform horsegpt.notify(v_up.owner_id, case when v_result = 'positive' then 'safety' else 'reminders' end, 'paper_filed', p_title, p_body,
      case when v_result = 'negative' then '/horses/a-' || v_up.animal_id else '/health/coggins?horse=' || v_up.animal_id end, null, 'care_record', v_rec);
  end if;
  return v_rec;
end $$;

-- The flyer was read: one draft event only the member sees, the same as when the flyer is read right away.
create or replace function horsegpt.paper_file_event(p_job uuid, p_event jsonb, p_classes jsonb, p_extras jsonb, p_read jsonb, p_title text, p_body text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_up horsegpt.uploads%rowtype; v_was text := coalesce(current_setting('request.jwt.claims', true), ''); v_ev uuid;
begin
  select u.* into v_up from horsegpt.extraction_jobs j join horsegpt.uploads u on u.id = j.upload_id
   where j.id = p_job and j.status = 'running' and u.file_as = 'event_flyer' for update;
  if not found then raise exception 'HG_JOB_NOT_RUNNING: that job is not running' using errcode = '22023'; end if;
  -- The same flyer handed over twice keeps its one draft.
  select e.id into v_ev from horsegpt.upload_links l join horsegpt.events e on e.id = l.target_id and e.owner_id = v_up.owner_id
   where l.upload_id = v_up.id and l.target_kind = 'event' and l.undone_at is null limit 1;
  if v_ev is null then
    perform set_config('request.jwt.claims', jsonb_build_object('sub', v_up.owner_id, 'role', 'authenticated')::text, true);
    if not horsegpt.is_member() then raise exception 'HG_NOT_ALLOWED: this account is closed' using errcode = '42501'; end if;
    insert into horsegpt.events (owner_id, name, slug, kind, starts_on, ends_on, venue, city, state, entries_close_at, payment_link, contact, about, flyer_path, status)
    select v_up.owner_id, x.name, x.slug, x.kind, x.starts_on, x.ends_on, x.venue, x.city, x.state, x.entries_close_at, x.payment_link, x.contact, x.about, v_up.file_path, 'draft'
      from jsonb_to_record(p_event) as x(name text, slug text, kind text, starts_on date, ends_on date, venue text, city text, state text,
                                         entries_close_at timestamptz, payment_link text, contact text, about text)
    returning id into v_ev;
    insert into horsegpt.classes (event_id, name, entry_fee_cents, added_money_cents, sort)
    select v_ev, c ->> 'name', (c ->> 'entry_fee_cents')::bigint, (c ->> 'added_money_cents')::bigint, n * 10 from jsonb_array_elements(p_classes) with ordinality as t(c, n);
    insert into horsegpt.event_extras (event_id, kind, label, price_cents, per_night, sort)
    select v_ev, c ->> 'kind', c ->> 'label', (c ->> 'price_cents')::bigint, true, n * 10 from jsonb_array_elements(p_extras) with ordinality as t(c, n);
    perform set_config('request.jwt.claims', v_was, true);
    insert into horsegpt.upload_links (upload_id, target_kind, target_id, action) values (v_up.id, 'event', v_ev, 'created');
    perform horsegpt.notify(v_up.owner_id, 'reminders', 'paper_filed', p_title, p_body, '/events/drafts/' || v_ev || '?new=1', null, 'event', v_ev);
  end if;
  perform horsegpt.extraction_complete(p_job, p_read || '{"kind": "event_flyer"}'::jsonb);
  update horsegpt.uploads set status = 'saved', saved_at = now(), file_as = null where id = v_up.id;
  return v_ev;
end $$;

-- Read, but it can't be filed (no date on it, or not that kind of paper), or every try is used up: nothing is filed and the member is told why.
create or replace function horsegpt.paper_send_back(p_job uuid, p_why text, p_read jsonb, p_title text)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare v_up horsegpt.uploads%rowtype; v_status text;
begin
  select j.status into v_status from horsegpt.extraction_jobs j where j.id = p_job for update;
  -- Told once for each turn. A paper that turned out to be another kind has lost its mark, and is told about too.
  if exists (select 1 from horsegpt.upload_log g where g.job_id = p_job and g.step = 'sent_back') then return false; end if;
  select u.* into v_up from horsegpt.extraction_jobs j join horsegpt.uploads u on u.id = j.upload_id
   where j.id = p_job and (u.file_as is not null or (v_status = 'failed' and exists (select 1 from horsegpt.upload_log g where g.job_id = p_job and g.step = 'other_kind')));
  if not found or v_status not in ('running', 'failed') then return false; end if;
  if v_status = 'running' then
    perform horsegpt.extraction_complete(p_job, p_read || jsonb_build_object('kind', v_up.file_as, 'retake_tip', p_why));
  else
    update horsegpt.uploads set retake_tip = left(p_why, 300) where id = v_up.id and status = 'failed';
    if not found then return false; end if; -- handed over again in the meantime
  end if;
  perform horsegpt.records_log(v_up.id, p_job, 'sent_back', null, v_up.file_as, null);
  perform horsegpt.notify(v_up.owner_id, 'reminders', 'paper_not_filed', p_title, p_why, '/uploads/' || coalesce(v_up.batch_id, v_up.id), null, 'upload', v_up.id);
  return true;
end $$;

-- Papers whose last try is over and whose member hasn't been told: the read ran out of time, or its reader stopped before it could say so.
create or replace function horsegpt.papers_untold()
returns table (job_id uuid, file_as text, timed_out boolean) language sql stable security definer set search_path = '' as $$
  select j.id, u.file_as, coalesce(j.error = 'timed out', false)
    from horsegpt.extraction_jobs j join horsegpt.uploads u on u.id = j.upload_id
   where j.status = 'failed' and j.finished_at > now() - interval '7 days' and u.status = 'failed'
     and (u.file_as is not null or exists (select 1 from horsegpt.upload_log g where g.job_id = j.id and g.step = 'other_kind'))
     and not exists (select 1 from horsegpt.upload_log g where g.job_id = j.id and g.step = 'sent_back')
     and not exists (select 1 from horsegpt.extraction_jobs newer where newer.upload_id = j.upload_id and newer.created_at > j.created_at)
   order by j.finished_at limit 50;
$$;

-- It isn't a Coggins, or isn't a flyer, after all: the mark comes off, so the same turn reads it as any other paper, and the member is told.
create or replace function horsegpt.paper_other_kind(p_job uuid, p_title text, p_body text)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare v_up horsegpt.uploads%rowtype;
begin
  select u.* into v_up from horsegpt.extraction_jobs j join horsegpt.uploads u on u.id = j.upload_id
   where j.id = p_job and j.status = 'running' and u.file_as is not null for update;
  if not found then return false; end if;
  update horsegpt.uploads set file_as = null, kind_hint = 'other', title = null where id = v_up.id;
  perform horsegpt.records_log(v_up.id, p_job, 'other_kind', null, v_up.file_as, null);
  perform horsegpt.notify(v_up.owner_id, 'reminders', 'paper_other_kind', p_title, p_body, '/uploads/' || coalesce(v_up.batch_id, v_up.id), null, 'upload', v_up.id);
  return true;
end $$;

revoke all on function horsegpt.paper_to_file(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function horsegpt.paper_to_file(uuid, uuid, text, text) to service_role;
revoke all on function horsegpt.paper_file_coggins(uuid, date, date, jsonb, jsonb, text, text) from public, anon, authenticated;
grant execute on function horsegpt.paper_file_coggins(uuid, date, date, jsonb, jsonb, text, text) to service_role;
revoke all on function horsegpt.paper_file_event(uuid, jsonb, jsonb, jsonb, jsonb, text, text) from public, anon, authenticated;
grant execute on function horsegpt.paper_file_event(uuid, jsonb, jsonb, jsonb, jsonb, text, text) to service_role;
revoke all on function horsegpt.paper_send_back(uuid, text, jsonb, text) from public, anon, authenticated;
grant execute on function horsegpt.paper_send_back(uuid, text, jsonb, text) to service_role;
revoke all on function horsegpt.papers_untold() from public, anon, authenticated;
grant execute on function horsegpt.papers_untold() to service_role;
revoke all on function horsegpt.paper_other_kind(uuid, text, text) from public, anon, authenticated;
grant execute on function horsegpt.paper_other_kind(uuid, text, text) to service_role;
