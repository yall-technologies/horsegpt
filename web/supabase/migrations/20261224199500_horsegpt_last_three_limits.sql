-- The last three member limits that were fixed in the code become Admin settings, at the same numbers. Changes no saved row.
-- Undo: web/supabase/undo/UNDO_20261224199500_horsegpt_last_three_limits.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('uploads_per_day', '200'::jsonb, false, true, 'How many files one member can add in 24 hours.', 'integer', 1, 10000, null, false, 'Files added a day', 'Uploads', 'files'),
  ('chat_project_people_max', '25'::jsonb, false, true, 'How many people one chat project can be shared with.', 'integer', 1, 1000, null, false, 'People on a chat project', 'Limits', 'people'),
  ('fantasy_picks_max', '5'::jsonb, false, true, 'How many horse and rider pairs one member can pick for an event.', 'integer', 1, 100, null, false, 'Fantasy picks an event', 'Limits', 'picks')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, a.app_id, s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s
  join (values ('uploads_per_day', 'uploads-documents'), ('chat_project_people_max', 'chat-ai'), ('fantasy_picks_max', 'events-entries')) a (key, app_id) on a.key = s.key
on conflict (key) do nothing;

CREATE OR REPLACE FUNCTION horsegpt.upload_create(p_file_path text, p_mime text, p_size bigint, p_sha256 text, p_file_name text DEFAULT NULL::text, p_kind_hint text DEFAULT NULL::text, p_animal_id uuid DEFAULT NULL::uuid, p_visibility text DEFAULT 'private'::text, p_batch_id uuid DEFAULT NULL::uuid, p_source text DEFAULT 'other'::text)
 RETURNS TABLE(upload_id uuid, duplicate boolean, first_added_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_dup horsegpt.uploads%rowtype; v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into v_dup from horsegpt.uploads u where u.owner_id = v_me and u.file_sha256 = lower(btrim(p_sha256));
  if found and v_dup.status <> 'undone' then
    perform horsegpt.records_log(v_dup.id, null, 'duplicate', null, null, null);
    return query select v_dup.id, true, v_dup.created_at;
    return;
  end if;
  if not horsegpt.is_admin() and (
       select count(*) from horsegpt.uploads u where u.owner_id = v_me and u.created_at > now() - interval '1 day') >= horsegpt.setting_int('uploads_per_day', 200) then
    raise exception 'HG_UPLOAD_LIMIT: % files a day; try again tomorrow', horsegpt.setting_int('uploads_per_day', 200) using errcode = '54000';
  end if;
  if p_kind_hint is not null and not exists (select 1 from horsegpt.record_types t where t.code = p_kind_hint) then
    raise exception 'HG_BAD_KIND: unknown record type' using errcode = '22023';
  end if;
  if found then
    -- an undone upload of the same file: read it again from scratch
    update horsegpt.uploads set status = 'queued', undone_at = null, saved_at = null, file_path = p_file_path,
           animal_id = coalesce(p_animal_id, animal_id), retake_tip = null
     where id = v_dup.id;
    v_id := v_dup.id;
  else
    insert into horsegpt.uploads (owner_id, file_path, file_name, mime_type, size_bytes, file_sha256, kind_hint,
                                  animal_id, visibility, batch_id, source)
    values (v_me, p_file_path, nullif(left(btrim(coalesce(p_file_name, '')), 200), ''), p_mime, p_size,
            lower(btrim(p_sha256)), p_kind_hint, p_animal_id, coalesce(p_visibility, 'private'), p_batch_id,
            coalesce(p_source, 'other'))
    returning id into v_id;
  end if;
  insert into horsegpt.extraction_jobs (upload_id, owner_id) values (v_id, v_me);
  perform horsegpt.records_log(v_id, null, 'created', null, p_mime, null);
  return query select v_id, false, (select u.created_at from horsegpt.uploads u where u.id = v_id);
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.project_share(p_project uuid, p_member_no bigint, p_role text DEFAULT 'viewer'::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_link uuid := horsegpt_lockbox.my_link(); v_user uuid; v_their uuid; v_since timestamptz;
  v_most int := horsegpt.setting_int('chat_project_people_max', 25);
begin
  if not exists (select 1 from horsegpt_lockbox.projects p where p.id = p_project and p.link_id = v_link) then
    raise exception 'Project not found' using errcode = '42501';
  end if;
  if p_role not in ('viewer', 'editor') then raise exception 'HG_BAD_ROLE: viewer or editor' using errcode = '22023'; end if;
  select a.user_id into v_user from horsegpt.accounts a where a.member_no = p_member_no and a.status = 'active';
  if v_user is null then raise exception 'HG_NOT_FOUND: no member with that number' using errcode = '22023'; end if;
  if v_user = (select auth.uid()) then raise exception 'HG_SELF: you already own this project' using errcode = '22023'; end if;
  if exists (select 1 from horsegpt.blocks b where (b.blocker = (select auth.uid()) and b.blocked = v_user)
                                              or (b.blocker = v_user and b.blocked = (select auth.uid()))) then
    raise exception 'HG_BLOCKED: you cannot share with this member' using errcode = '42501';
  end if;
  select l.link_id into v_their from horsegpt_lockbox.links l where l.user_id = v_user;
  if (select count(*) from horsegpt_lockbox.project_members pm where pm.project_id = p_project and pm.member_link <> v_their) >= v_most then
    raise exception 'HG_MEMBER_LIMIT: % people per project', v_most using errcode = '54000';
  end if;
  -- Sharing again with someone changes what they may do and keeps the day they were added.
  delete from horsegpt_lockbox.project_members pm where pm.project_id = p_project and pm.member_link = v_their returning pm.added_at into v_since;
  insert into horsegpt_lockbox.project_members (project_id, member_link, role, added_at) values (p_project, v_their, p_role, coalesce(v_since, now()));
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.fantasy_pick(p_event uuid, p_horse text, p_rider text DEFAULT NULL::text, p_remove boolean DEFAULT false)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); e horsegpt.events%rowtype; v_key text := horsegpt.pick_key(p_horse, p_rider); v_n int;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into e from horsegpt.events where id = p_event;
  if not found or not horsegpt.can_view_event(p_event) then raise exception 'HG_NOT_FOUND: that event is not here' using errcode = '22023'; end if;
  if e.starts_on <= current_date or e.status <> 'published' then
    raise exception 'HG_PICKS_CLOSED: picks close when the event starts' using errcode = '22023';
  end if;
  if p_remove then
    delete from horsegpt.fantasy_picks f where f.user_id = v_me and f.event_id = p_event and f.pick_key = v_key;
  else
    if not exists (select 1 from horsegpt.fantasy_field(p_event) ff where ff.pick_key = v_key) then
      raise exception 'HG_NOT_IN_FIELD: pick a horse and rider entered in this event' using errcode = '22023';
    end if;
    if (select count(*) from horsegpt.fantasy_picks f where f.user_id = v_me and f.event_id = p_event) >= horsegpt.setting_int('fantasy_picks_max', 5)
       and not exists (select 1 from horsegpt.fantasy_picks f where f.user_id = v_me and f.event_id = p_event and f.pick_key = v_key) then
      raise exception 'HG_PICKS_FULL: % picks an event; take one off first', horsegpt.setting_int('fantasy_picks_max', 5) using errcode = '22023';
    end if;
    insert into horsegpt.fantasy_picks (user_id, event_id, horse_name, rider_name, pick_key)
    values (v_me, p_event, btrim(p_horse), nullif(btrim(coalesce(p_rider, '')), ''), v_key)
    on conflict (user_id, event_id, pick_key) do nothing;
  end if;
  select count(*)::int into v_n from horsegpt.fantasy_picks f where f.user_id = v_me and f.event_id = p_event;
  return v_n;
end $function$;
