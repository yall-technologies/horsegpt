-- The background upload reader now runs, so its queue must respect what the member already did.
-- A file taken back is never read or brought back, and a saved file stays saved when its read finishes.
-- Adds one admin setting. Changes no uploads.
-- Undo: supabase/undo/UNDO_20261223083000_horsegpt_upload_reader.sql

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('upload_reader_batch', '5'::jsonb, false, false, 'How many waiting files the background reader reads each time it runs. 0 turns it off.', 'integer', 0, 50, null, false, 'Files read per run', 'Uploads', 'files')
on conflict (key) do nothing;

insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'uploads-documents', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key = 'upload_reader_batch'
on conflict (key) do nothing;

CREATE OR REPLACE FUNCTION horsegpt.extraction_claim_next(p_worker text DEFAULT NULL::text)
 RETURNS TABLE(job_id uuid, upload_id uuid, file_path text, mime_type text, size_bytes bigint, kind_hint text, model text, attempt integer, templates jsonb)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_job horsegpt.extraction_jobs%rowtype;
begin
  with stale as (
    update horsegpt.extraction_jobs j
       set status = case when j.attempts >= j.max_attempts then 'failed' else 'queued' end,
           error = 'timed out', finished_at = case when j.attempts >= j.max_attempts then now() end
     where j.status = 'running' and j.started_at < now() - interval '15 minutes'
     returning j.upload_id, j.status)
  update horsegpt.uploads u set status = case when s.status = 'failed' then 'failed' else 'queued' end
    from stale s where u.id = s.upload_id and u.status = 'reading';

  -- a file its owner took back is never read
  update horsegpt.extraction_jobs j set status = 'done', finished_at = now()
    from horsegpt.uploads u where u.id = j.upload_id and u.status = 'undone' and j.status = 'queued';

  select * into v_job from horsegpt.extraction_jobs j
   where j.status = 'queued' and j.run_after <= now()
   order by j.run_after, j.created_at
   for update skip locked limit 1;
  if not found then return; end if;
  update horsegpt.extraction_jobs j
     set status = 'running', attempts = j.attempts + 1, started_at = now(), worker = left(p_worker, 80)
   where j.id = v_job.id;
  update horsegpt.uploads u set status = 'reading' where u.id = v_job.upload_id and u.status not in ('saved', 'undone');
  perform horsegpt.records_log(v_job.upload_id, v_job.id, 'claimed', v_job.model, p_worker, null);
  return query
    select v_job.id, u.id, u.file_path, u.mime_type, u.size_bytes, u.kind_hint, v_job.model, v_job.attempts + 1,
           coalesce((select jsonb_agg(jsonb_build_object('id', fp.id, 'record_type', fp.record_type, 'name', fp.name,
                       'fields', fp.fields, 'instructions', fp.instructions) order by fp.record_type, fp.name)
                     from horsegpt.format_profiles fp where fp.active), '[]'::jsonb)
    from horsegpt.uploads u where u.id = v_job.upload_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.extraction_complete(p_job uuid, p_result jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_job horsegpt.extraction_jobs%rowtype; v_kind text; v_n int; v_retake text; v_template uuid; v_report date;
begin
  select * into v_job from horsegpt.extraction_jobs where id = p_job for update;
  if not found or v_job.status <> 'running' then
    raise exception 'HG_JOB_NOT_RUNNING: that job is not running' using errcode = '22023';
  end if;
  v_kind := p_result ->> 'kind';
  if v_kind is null or not exists (select 1 from horsegpt.record_types t where t.code = v_kind) then v_kind := 'unknown'; end if;
  v_retake := nullif(left(btrim(coalesce(p_result ->> 'retake_tip', '')), 300), '');
  begin v_template := (p_result ->> 'template_id')::uuid; exception when others then v_template := null; end;
  if v_template is not null and not exists (select 1 from horsegpt.format_profiles fp where fp.id = v_template) then
    v_template := null;
  end if;
  if v_template is null then -- the one active template for that kind, if there is one
    select fp.id into v_template from horsegpt.format_profiles fp where fp.record_type = v_kind and fp.active
     order by fp.created_at limit 1;
  end if;
  begin v_report := (p_result ->> 'report_date')::date; exception when others then v_report := null; end;

  -- an earlier read of the same file is replaced by this one (lines already decided stay as they are)
  update horsegpt.upload_fields set decision = 'replaced'
   where upload_id = v_job.upload_id and decision = 'pending';

  insert into horsegpt.upload_fields (upload_id, job_id, seq, grp, field, label, value, value_json, is_unknown,
                                      confidence, page, box, region, quote, candidates)
  select v_job.upload_id, v_job.id, x.ord::int,
         case when x.f ->> 'grp' in ('document', 'horse', 'pedigree', 'people', 'results', 'dates', 'care', 'money',
                                    'membership', 'event', 'other') then x.f ->> 'grp' else 'other' end,
         left(regexp_replace(lower(x.f ->> 'field'), '[^a-z0-9_.\[\]-]', '_', 'g'), 120),
         left(x.f ->> 'label', 120),
         case when coalesce((x.f ->> 'unknown')::boolean, false) then null else left(x.f ->> 'value', 4000) end,
         case when jsonb_typeof(x.f -> 'value_json') in ('object', 'array') then x.f -> 'value_json' end,
         coalesce((x.f ->> 'unknown')::boolean, false) or (x.f ->> 'value' is null and x.f -> 'value_json' is null),
         case when jsonb_typeof(x.f -> 'confidence') = 'number' then least(greatest((x.f ->> 'confidence')::numeric, 0), 1) end,
         case when jsonb_typeof(x.f -> 'page') = 'number' and (x.f ->> 'page')::numeric between 1 and 10000
              then (x.f ->> 'page')::numeric::int end,
         case when jsonb_typeof(x.f -> 'box') = 'object' then x.f -> 'box' end,
         left(x.f ->> 'region', 200),
         left(x.f ->> 'quote', 1000),
         case when jsonb_typeof(x.f -> 'candidates') = 'array' then x.f -> 'candidates' else '[]'::jsonb end
  from jsonb_array_elements(case when jsonb_typeof(p_result -> 'fields') = 'array' then p_result -> 'fields' else '[]'::jsonb end)
       with ordinality as x(f, ord)
  where nullif(x.f ->> 'field', '') is not null and x.ord <= 3000;
  get diagnostics v_n = row_count;

  insert into horsegpt.upload_tags (upload_id, target_kind, tag_date, place, label, suggested_by_ai)
  select v_job.upload_id, t ->> 'target_kind',
         case when t ->> 'target_kind' = 'date' and t ->> 'tag_date' ~ '^\d{4}-\d{2}-\d{2}$' then (t ->> 'tag_date')::date end,
         left(t ->> 'place', 120), left(t ->> 'label', 120), true
  from jsonb_array_elements(case when jsonb_typeof(p_result -> 'tags') = 'array' then p_result -> 'tags' else '[]'::jsonb end) t
  where (t ->> 'target_kind' = 'date' and t ->> 'tag_date' ~ '^\d{4}-\d{2}-\d{2}$')
     or (t ->> 'target_kind' = 'place' and nullif(t ->> 'place', '') is not null);

  update horsegpt.uploads
     set kind_detected = v_kind,
         kind_confidence = case when jsonb_typeof(p_result -> 'kind_confidence') = 'number'
                                then least(greatest((p_result ->> 'kind_confidence')::numeric, 0), 1) end,
         template_id = v_template, report_date = v_report, retake_tip = v_retake,
         checks = case when jsonb_typeof(p_result -> 'checks') = 'object' then p_result -> 'checks' else '{}'::jsonb end,
         status = case when status in ('saved', 'undone') then status -- the member already decided
                       when v_retake is not null then 'needs_retake' else 'needs_review' end
   where id = v_job.upload_id;
  update horsegpt.extraction_jobs
     set status = case when v_n > 0 then 'needs_review' else 'done' end, finished_at = now(), error = null,
         model = coalesce(left(p_result ->> 'model', 80), model)
   where id = p_job;
  perform horsegpt.records_log(v_job.upload_id, p_job, 'extracted', p_result ->> 'model',
                               v_kind || ': ' || v_n || ' fields' || case when v_retake is not null then ', retake' else '' end,
                               case when jsonb_typeof(p_result -> 'ms') = 'number' then (p_result ->> 'ms')::numeric::int end);
  return v_n;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.extraction_fail(p_job uuid, p_error text, p_retry boolean DEFAULT true)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_job horsegpt.extraction_jobs%rowtype; v_status text;
begin
  select * into v_job from horsegpt.extraction_jobs where id = p_job for update;
  if not found or v_job.status <> 'running' then
    raise exception 'HG_JOB_NOT_RUNNING: that job is not running' using errcode = '22023';
  end if;
  v_status := case when coalesce(p_retry, true) and v_job.attempts < v_job.max_attempts then 'queued' else 'failed' end;
  update horsegpt.extraction_jobs
     set status = v_status, error = left(p_error, 2000),
         run_after = case when v_status = 'queued' then now() + make_interval(mins => v_job.attempts * v_job.attempts) else run_after end,
         finished_at = case when v_status = 'failed' then now() end
   where id = p_job;
  update horsegpt.uploads set status = v_status where id = v_job.upload_id and status not in ('saved', 'undone');
  perform horsegpt.records_log(v_job.upload_id, p_job, 'failed', v_job.model, left(p_error, 2000), null);
  return v_status;
end $function$;
