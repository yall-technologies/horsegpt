-- Admin side of the papers apps: put a stuck paper back in line, edit the lines each kind of paper has, and run or stop the import jobs.
-- Every change is written to the audit log with who did it and why. Adds functions only. Changes no saved row.
-- Undo: supabase/undo/UNDO_20261226110300_horsegpt_papers_admin.sql

create function horsegpt.papers_admin_check(p_reason text)
returns uuid language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or not horsegpt.is_admin() then raise exception 'Only an admin can do that' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < horsegpt.setting_int('audit_reason_min', 3) then
    raise exception 'HG_REASON: say why in a few words' using errcode = '22023';
  end if;
  return (select auth.uid());
end $$;
revoke all on function horsegpt.papers_admin_check(text) from public, anon, authenticated;

-- How the reader is doing, in numbers. No names, no file names, nothing a paper says.
create function horsegpt.admin_papers_overview()
returns table (waiting integer, oldest_waiting timestamptz, reading integer, stuck integer, to_check integer, read_7d integer, failed_7d integer, fixed_7d integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can see this' using errcode = '42501'; end if;
  return query select
    (select count(*)::int from horsegpt.extraction_jobs j where j.status = 'queued'),
    (select min(j.created_at) from horsegpt.extraction_jobs j where j.status = 'queued'),
    (select count(*)::int from horsegpt.extraction_jobs j where j.status = 'running'),
    (select count(*)::int from horsegpt.extraction_jobs j where j.status = 'failed'),
    (select count(*)::int from horsegpt.uploads u where u.status in ('needs_review', 'needs_retake')),
    (select count(*)::int from horsegpt.upload_log g where g.step = 'extracted' and g.at > now() - interval '7 days'),
    (select count(*)::int from horsegpt.extraction_jobs j where j.status = 'failed' and j.finished_at > now() - interval '7 days'),
    (select count(*)::int from horsegpt.field_corrections c where c.created_at > now() - interval '7 days');
end $$;

create function horsegpt.admin_paper_read_again(p_job uuid, p_reason text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_me uuid := horsegpt.papers_admin_check(p_reason); v_upload uuid;
begin
  update horsegpt.extraction_jobs j set status = 'queued', attempts = 0, run_after = now(), started_at = null, finished_at = null, error = null, ai_down_since = null
    from horsegpt.uploads u where j.id = p_job and j.status = 'failed' and u.id = j.upload_id and u.status in ('failed', 'queued', 'reading', 'needs_retake')
  returning j.upload_id into v_upload;
  if v_upload is null then return false; end if;
  update horsegpt.uploads set status = 'queued', retake_tip = null where id = v_upload;
  perform horsegpt.records_log(v_upload, p_job, 'admin_reread', null, null, null);
  insert into horsegpt.audit_log (actor, action, target_kind, target_id, reason) values (v_me, 'paper_read_again', 'upload', v_upload::text, left(btrim(p_reason), 500));
  return true;
end $$;

-- One kind of paper and its lines. The reader and the "Type it in" screen both use the list.
create function horsegpt.admin_paper_form_save(p_id uuid, p_kind text, p_name text, p_fields jsonb, p_active boolean, p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := horsegpt.papers_admin_check(p_reason); v_id uuid; v_before jsonb;
begin
  if not exists (select 1 from horsegpt.record_types t where t.code = p_kind) then raise exception 'HG_BAD_KIND: unknown kind of paper' using errcode = '22023'; end if;
  if p_fields is null or jsonb_typeof(p_fields) <> 'array' or jsonb_array_length(p_fields) not between 1 and 80
     or exists (select 1 from jsonb_array_elements(p_fields) f where jsonb_typeof(f) <> 'object' or coalesce(f ->> 'field', '') !~ '^[a-z0-9_.\[\]-]{1,120}$'
                   or coalesce(f ->> 'grp', '') not in ('document', 'horse', 'pedigree', 'people', 'results', 'dates', 'care', 'money', 'membership', 'event', 'other')
                   or char_length(coalesce(f ->> 'label', '')) > 120) then
    raise exception 'HG_BAD_FIELDS: check the list of lines' using errcode = '22023';
  end if;
  if (select count(*) <> count(distinct f ->> 'field') from jsonb_array_elements(p_fields) f) then
    raise exception 'HG_BAD_FIELDS: the same line is in the list twice' using errcode = '22023';
  end if;
  if p_id is null then
    insert into horsegpt.format_profiles (record_type, name, fields, active, updated_by) values (p_kind, btrim(p_name), p_fields, coalesce(p_active, true), v_me) returning id into v_id;
  else
    select to_jsonb(fp) into v_before from horsegpt.format_profiles fp where fp.id = p_id for update;
    if v_before is null then raise exception 'HG_NOT_FOUND: that list was not found' using errcode = '22023'; end if;
    update horsegpt.format_profiles set record_type = p_kind, name = btrim(p_name), fields = p_fields, active = coalesce(p_active, true), version = version + 1, updated_by = v_me
     where id = p_id returning id into v_id;
  end if;
  insert into horsegpt.audit_log (actor, action, target_kind, target_id, before, after, reason)
  select v_me, 'paper_form_saved', 'format_profile', v_id::text, v_before, to_jsonb(fp), left(btrim(p_reason), 500) from horsegpt.format_profiles fp where fp.id = v_id;
  return v_id;
end $$;

create function horsegpt.admin_import_job_set(p_slug text, p_enabled boolean, p_pages integer, p_timeout_ms integer, p_reason text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_me uuid := horsegpt.papers_admin_check(p_reason); v_before jsonb; v_id uuid;
begin
  if p_pages is null or p_pages not between 1 and 150 or p_timeout_ms is null or p_timeout_ms not between 1000 and 30000 then
    raise exception 'HG_BAD_NUMBER: 1 to 150 pages, and 1 to 30 seconds to wait' using errcode = '22023';
  end if;
  select s.id, to_jsonb(s) into v_id, v_before from horsegpt.ingest_scrapers s where s.slug = p_slug for update;
  if v_id is null then return false; end if;
  update horsegpt.ingest_scrapers set enabled = coalesce(p_enabled, enabled), rate_per_minute = p_pages, timeout_ms = p_timeout_ms, updated_at = now() where id = v_id;
  insert into horsegpt.audit_log (actor, action, target_kind, target_id, before, after, reason)
  select v_me, 'import_job_changed', 'ingest_scraper', p_slug, v_before, to_jsonb(s), left(btrim(p_reason), 500) from horsegpt.ingest_scrapers s where s.id = v_id;
  return true;
end $$;

-- Makes every rule-book page due, so the next hourly run looks at them all again. Returns how many.
create function horsegpt.admin_rule_pages_due_now(p_reason text)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_me uuid := horsegpt.papers_admin_check(p_reason); v_n integer;
begin
  update horsegpt.rulebook_watch_pages set next_check = now() where active and next_check > now();
  get diagnostics v_n = row_count;
  insert into horsegpt.audit_log (actor, action, target_kind, target_id, after, reason)
  values (v_me, 'rule_pages_due_now', 'ingest_scraper', 'rulebook_watch', jsonb_build_object('pages', v_n), left(btrim(p_reason), 500));
  return v_n;
end $$;

revoke all on function horsegpt.admin_papers_overview(), horsegpt.admin_paper_read_again(uuid, text), horsegpt.admin_paper_form_save(uuid, text, text, jsonb, boolean, text),
  horsegpt.admin_import_job_set(text, boolean, integer, integer, text), horsegpt.admin_rule_pages_due_now(text) from public, anon;
grant execute on function horsegpt.admin_papers_overview(), horsegpt.admin_paper_read_again(uuid, text), horsegpt.admin_paper_form_save(uuid, text, text, jsonb, boolean, text),
  horsegpt.admin_import_job_set(text, boolean, integer, integer, text), horsegpt.admin_rule_pages_due_now(text) to authenticated, service_role;
