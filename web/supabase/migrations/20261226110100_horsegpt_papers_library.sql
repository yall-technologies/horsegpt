-- The papers library: find a paper by any word on it, pin it, put it back from the trash, type its lines by hand,
-- see which horses are missing one, and how much room is used.
-- Adds one column, one trigger and new functions, and replaces one trigger function so next year's test never reads as
-- two papers that disagree. Changes no saved row.
-- Undo: supabase/undo/UNDO_20261226110100_horsegpt_papers_library.sql

alter table horsegpt.uploads add column if not exists pinned_at timestamptz;
comment on column horsegpt.uploads.pinned_at is 'Set while the owner keeps this file at the top of their list.';
grant update (pinned_at) on horsegpt.uploads to authenticated;

-- The day a paper runs out, from its checked or waiting lines. Typed text that is not a date is passed over.
create function horsegpt.paper_ends_on(p_upload uuid)
returns date language sql stable security definer set search_path = '' as $$
  select max(v.d) from (
    select case when to_char(to_date(x.t, 'YYYY-MM-DD'), 'YYYY-MM-DD') = x.t then x.t::date end as d
      from (select coalesce(f.fixed_value, f.value) as t from horsegpt.upload_fields f
             where f.upload_id = p_upload and f.decision in ('pending', 'confirmed', 'fixed')
               and f.field in ('care.expires_on', 'membership.expires_on')) x
     where x.t ~ '^(19|20)\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$') v
$$;
revoke all on function horsegpt.paper_ends_on(uuid) from public, anon, authenticated;
grant execute on function horsegpt.paper_ends_on(uuid) to service_role;

-- One page of the member's papers. p_view: all, check (waiting on the member), expiring, trash, or shared (sent to me).
create function horsegpt.papers_find(p_view text default 'all', p_words text default null, p_kind text default null,
                                     p_animal uuid default null, p_limit integer default 30, p_offset integer default 0)
returns table (id uuid, batch_id uuid, name text, file_name text, mime_type text, size_bytes bigint, kind text, kind_label text, status text,
               animal_id uuid, animal_name text, visibility text, ends_on date, pinned boolean, retake_tip text, lines_waiting integer,
               shares integer, mine boolean, owner_name text, created_at timestamptz, undone_at timestamptz)
language sql stable security definer set search_path = '' as $$
  with me as (select (select auth.uid()) as uid where horsegpt.is_member()),
  words as (select w from regexp_split_to_table(lower(left(btrim(coalesce(p_words, '')), 200)), '\s+') w where w <> ''),
  files as (
    select u.*, u.owner_id = me.uid as own, coalesce(u.kind_detected, u.kind_hint, 'unknown') as code,
           coalesce(nullif(btrim(a.barn_name), ''), a.name) as horse
      from me join horsegpt.uploads u on case when p_view = 'shared'
             then exists (select 1 from horsegpt.upload_shares s where s.upload_id = u.id and s.shared_with = me.uid
                             and s.revoked_at is null and s.expires_at > now()) and horsegpt.can_see_upload(u.id)
             else u.owner_id = me.uid end
      left join horsegpt.animals a on a.id = u.animal_id and (a.owner_id = u.owner_id)
     where case when p_view = 'trash' then u.status = 'undone' else u.status <> 'undone' end
       and (p_view <> 'check' or u.status in ('needs_review', 'needs_retake', 'failed'))
       and (p_animal is null or u.animal_id = p_animal)
       and (p_kind is null or coalesce(u.kind_detected, u.kind_hint, 'unknown') = p_kind))
  select f.id, f.batch_id, coalesce(nullif(btrim(f.title), ''), f.file_name, 'File'), f.file_name, f.mime_type, f.size_bytes, f.code, t.label, f.status,
         f.animal_id, f.horse, f.visibility, e.ends, f.pinned_at is not null, f.retake_tip,
         case when f.own then (select count(*)::int from horsegpt.upload_fields x where x.upload_id = f.id and x.decision = 'pending'
            and (x.grp in ('horse', 'pedigree', 'care', 'dates', 'membership') or x.field in ('breeder', 'care.vet_name') or (x.field = 'money.total' and f.code in ('vet_bill', 'receipt_invoice', 'farrier_note')))) else 0 end,
         case when f.own then (select count(*)::int from horsegpt.upload_shares s where s.upload_id = f.id and s.revoked_at is null and s.expires_at > now()) else 0 end,
         f.own, case when f.own then null else (select btrim(ac.first_name || ' ' || ac.last_name) from horsegpt.accounts ac where ac.user_id = f.owner_id) end,
         f.created_at, f.undone_at
    from files f
    left join horsegpt.record_types t on t.code = f.code
    cross join lateral (select horsegpt.paper_ends_on(f.id) as ends) e
   where (p_view <> 'expiring' or e.ends <= (now() + make_interval(days => horsegpt.setting_int('paper_expiring_days', 30)))::date)
     and not exists (select 1 from words where
           position(words.w in lower(concat_ws(' ', f.title, f.file_name, case when f.own then f.note end, t.label, f.horse))) = 0
           and not exists (select 1 from horsegpt.upload_fields x where x.upload_id = f.id and x.decision in ('pending', 'confirmed', 'fixed')
                             and position(words.w in lower(coalesce(x.fixed_value, x.value, x.value_json::text, ''))) > 0))
   order by case when p_view = 'expiring' then e.ends end, (f.pinned_at is not null) desc, f.created_at desc, f.id
   limit greatest(1, least(coalesce(p_limit, 30), 101)) offset greatest(0, coalesce(p_offset, 0))
$$;

-- Each of the member's horses and the papers Admin says every horse needs that it doesn't have (or that ran out).
create function horsegpt.papers_missing()
returns table (animal_id uuid, animal_name text, kind text, kind_label text, ended_on date)
language sql stable security definer set search_path = '' as $$
  with need as (
    select t.code, t.label, t.sort from horsegpt.system_settings s
      cross join lateral regexp_split_to_table(lower(btrim(coalesce(s.value #>> '{}', ''))), '\s*,\s*') k
      join horsegpt.record_types t on t.code = k
     where s.key = 'paper_required_kinds'),
  have as (
    select h.id, coalesce(nullif(btrim(h.barn_name), ''), h.name) as horse, n.code, n.label, n.sort, p.n, p.ends, p.lasting
      from horsegpt.animals h cross join need n
      cross join lateral (
        select count(*) as n, max(x.ends) as ends, bool_or(x.ends is null) as lasting from (
          select horsegpt.paper_ends_on(u.id) as ends from horsegpt.uploads u
           where u.animal_id = h.id and u.owner_id = h.owner_id and u.status <> 'undone' and coalesce(u.kind_detected, u.kind_hint) = n.code
          union all
          select coalesce(r.expires_on, r.next_due_on) from horsegpt.care_records r where r.animal_id = h.id and r.kind = n.code) x) p
     where horsegpt.is_member() and h.owner_id = (select auth.uid()) and h.hidden_at is null)
  select have.id, have.horse, have.code, have.label, case when have.n > 0 then have.ends end
    from have where have.n = 0 or (not have.lasting and have.ends < current_date)
   order by have.horse, have.sort limit 1000
$$;

create function horsegpt.papers_room()
returns table (used_bytes bigint, files integer, limit_gb integer)
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(u.size_bytes), 0)::bigint, count(u.id)::int,
         (select substring(s.value #>> '{}' from '(?:^|,)\s*' || b.plan_slug || '\s+(\d{1,7})')::int
            from horsegpt.system_settings s, horsegpt.billing_plan_of((select auth.uid())) b where s.key = 'paper_storage_gb')
    from horsegpt.uploads u where u.owner_id = (select auth.uid()) and horsegpt.is_member()
$$;

-- Room is checked where the file is written down, so no other way in goes past it.
create function horsegpt.uploads_room_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_gb integer; v_used numeric;
begin
  select substring(s.value #>> '{}' from '(?:^|,)\s*' || b.plan_slug || '\s+(\d{1,7})')::int into v_gb
    from horsegpt.system_settings s, horsegpt.billing_plan_of(new.owner_id) b where s.key = 'paper_storage_gb';
  if v_gb is null then return new; end if;
  select coalesce(sum(u.size_bytes), 0) into v_used from horsegpt.uploads u where u.owner_id = new.owner_id;
  if v_used + new.size_bytes > v_gb * 1024::numeric ^ 3 then
    raise exception 'HG_NO_ROOM: your plan holds % GB of files', v_gb using errcode = '54000';
  end if;
  return new;
end $$;
revoke all on function horsegpt.uploads_room_guard() from public, anon, authenticated;
create trigger uploads_room before insert on horsegpt.uploads for each row execute function horsegpt.uploads_room_guard();

-- Two papers disagree about a color or a sire. A test, a shot or a certificate is new every time, so those never do.
create or replace function horsegpt.records_fact_disputes()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.field ~ '^(care|membership|money)\.' then return null; end if;
  if exists (select 1 from horsegpt.facts f
             where f.subject_kind = new.subject_kind and f.subject_id = new.subject_id and f.field = new.field
               and f.id <> new.id and f.status in ('current', 'disputed')
               and lower(btrim(f.value)) <> lower(btrim(new.value))) then
    update horsegpt.facts f set status = 'disputed'
     where f.subject_kind = new.subject_kind and f.subject_id = new.subject_id and f.field = new.field
       and f.status in ('current', 'disputed');
  end if;
  return null;
end $$;

-- Takes a paper out of the trash. Lines read before wait for a check again, because the undo took them off the horse.
create function horsegpt.upload_restore(p_upload uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_lines integer; v_status text;
begin
  if not horsegpt.is_member() or not exists (select 1 from horsegpt.uploads u where u.id = p_upload and u.owner_id = v_me and u.status = 'undone' for update) then
    raise exception 'HG_NOT_FOUND: that file is not in your trash' using errcode = '22023';
  end if;
  update horsegpt.upload_fields set decision = 'pending', fixed_value = null, decided_by = null, decided_at = null,
         value = coalesce(fixed_value, value), is_unknown = is_unknown and fixed_value is null, target_kind = null, target_id = null, match_confidence = null
   where upload_id = p_upload and decision in ('pending', 'confirmed', 'fixed');
  get diagnostics v_lines = row_count;
  v_status := case when v_lines > 0 then 'needs_review' else 'queued' end;
  update horsegpt.uploads set status = v_status, undone_at = null, saved_at = null, member_status = null, member_status_at = null where id = p_upload;
  if v_lines = 0 then insert into horsegpt.extraction_jobs (upload_id, owner_id) values (p_upload, v_me); end if;
  perform horsegpt.records_log(p_upload, null, 'restored', null, v_status, null);
  return v_status;
end $$;

-- "Type it in": puts the lines this kind of paper has on the check screen, blank, for when nothing could read it.
create function horsegpt.upload_type_lines(p_upload uuid, p_kind text)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_status text; v_n integer; v_form uuid;
begin
  select u.status into v_status from horsegpt.uploads u where u.id = p_upload and u.owner_id = v_me and horsegpt.is_member() for update;
  if v_status is null or v_status in ('undone', 'saved') then
    raise exception 'HG_NOT_READY: this file is not waiting for its lines' using errcode = '22023';
  end if;
  select fp.id into v_form from horsegpt.format_profiles fp where fp.record_type = p_kind and fp.active order by fp.created_at, fp.id limit 1;
  if v_form is null then raise exception 'HG_BAD_KIND: that kind of paper has no list of lines' using errcode = '22023'; end if;
  if exists (select 1 from horsegpt.extraction_jobs j where j.upload_id = p_upload and j.status = 'running' and j.started_at > now() - interval '15 minutes') then
    raise exception 'HG_BUSY: this file is being read right now' using errcode = '22023';
  end if;
  insert into horsegpt.upload_fields (upload_id, seq, grp, field, label, is_unknown)
  select p_upload, x.ord::int, x.f ->> 'grp', x.f ->> 'field', left(x.f ->> 'label', 120), true
    from horsegpt.format_profiles fp cross join lateral jsonb_array_elements(fp.fields) with ordinality as x(f, ord)
   where fp.id = v_form and x.f ->> 'grp' in ('horse', 'pedigree', 'care', 'dates', 'membership', 'money', 'people')
     and (x.f ->> 'grp' <> 'people' or x.f ->> 'field' in ('breeder', 'care.vet_name', 'membership.member_name'))
     and not exists (select 1 from horsegpt.upload_fields o where o.upload_id = p_upload and o.field = x.f ->> 'field' and o.decision <> 'replaced');
  get diagnostics v_n = row_count;
  update horsegpt.uploads set status = 'needs_review', kind_detected = p_kind, kind_confidence = 1, template_id = v_form, retake_tip = null where id = p_upload;
  update horsegpt.extraction_jobs set status = 'done', finished_at = now() where upload_id = p_upload and status in ('queued', 'failed');
  perform horsegpt.records_log(p_upload, null, 'typed_by_hand', null, p_kind, null);
  return v_n;
end $$;

-- A paper that isn't about a horse (a membership card, a receipt): saves its checked lines without asking for one.
create function horsegpt.upload_lines_save_own(p_upload uuid, p_answers jsonb default '[]'::jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare a jsonb; v_line uuid;
begin
  if not horsegpt.is_member() or not exists (select 1 from horsegpt.uploads u where u.id = p_upload and u.owner_id = (select auth.uid())) then
    raise exception 'HG_NOT_OWNER: only the person who added the file saves it' using errcode = '42501';
  end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'array' then raise exception 'HG_BAD_ANSWERS: send a list' using errcode = '22023'; end if;
  for a in select value from jsonb_array_elements(p_answers) loop
    select f.id into v_line from horsegpt.upload_fields f where f.id = (a ->> 'id')::uuid and f.upload_id = p_upload;
    if v_line is null then raise exception 'HG_NOT_FOUND: that line was not found' using errcode = '22023'; end if;
    perform horsegpt.upload_field_decide(v_line, case when coalesce((a ->> 'skip')::boolean, false) then 'skipped' else 'fixed' end, a ->> 'value');
  end loop;
  return horsegpt.upload_save(p_upload, true);
end $$;

revoke all on function horsegpt.papers_find(text, text, text, uuid, integer, integer), horsegpt.papers_missing(), horsegpt.papers_room(),
  horsegpt.upload_restore(uuid), horsegpt.upload_type_lines(uuid, text), horsegpt.upload_lines_save_own(uuid, jsonb) from public, anon;
grant execute on function horsegpt.papers_find(text, text, text, uuid, integer, integer), horsegpt.papers_missing(), horsegpt.papers_room(),
  horsegpt.upload_restore(uuid), horsegpt.upload_type_lines(uuid, text), horsegpt.upload_lines_save_own(uuid, jsonb) to authenticated, service_role;
