-- Locked playbooks and proof of process (E-0-03). Add-only.
-- Design: git tag archive/blueprint/playbooks-proof-deadends, adapted to current main
-- (UUID primary keys, forced row security, audit_write, horsegpt.roadmap_items, starter_asks).
-- Undo: supabase/undo/UNDO_20261220140000_horsegpt_playbooks_and_proof.sql

create table horsegpt.playbooks (
  id uuid primary key default gen_random_uuid(),
  playbook_id text not null unique check (playbook_id ~ '^(_template|[a-z][a-z0-9-]{1,40})$'),
  version int not null check (version >= 1),
  hash text not null check (hash ~ '^[0-9a-f]{64}$'),
  body jsonb not null,
  approval_ref text not null check (char_length(approval_ref) between 5 and 500),
  sync_no int not null default 1,
  loaded_at timestamptz not null default now()
);

create table horsegpt.playbook_steps (
  id uuid primary key default gen_random_uuid(),
  playbook_id text not null references horsegpt.playbooks (playbook_id) on delete cascade,
  step_id text not null check (step_id ~ '^[A-Z]{2}-[0-9]{1,2}$'),
  position int not null,
  name text not null,
  who text not null check (who in ('builder', 'inspector', 'pipeline', 'database', 'kinnon')),
  when_at text not null check (when_at in ('before_pr', 'in_pr', 'before_merge', 'after_merge', 'runtime')),
  must_leave text[] not null check (cardinality(must_leave) >= 1),
  may_skip text,
  unique (playbook_id, step_id)
);

create table horsegpt.proof_runs (
  id uuid primary key default gen_random_uuid(),
  playbook_id text not null references horsegpt.playbooks (playbook_id),
  playbook_hash text not null check (playbook_hash ~ '^[0-9a-f]{64}$'),
  subject_kind text not null check (subject_kind in ('pr', 'load_run', 'record_merge', 'settings_change', 'ai_rule_change', 'event_record')),
  subject_ref text not null check (char_length(subject_ref) between 1 and 200),
  roadmap_item text check (roadmap_item is null or char_length(roadmap_item) <= 40),
  status text not null default 'open' check (status in ('open', 'complete', 'backfill')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (playbook_id, subject_kind, subject_ref)
);

create table horsegpt.proof_steps (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references horsegpt.proof_runs (id) on delete cascade,
  step_id text not null,
  status text not null check (status in ('done', 'na', 'missing', 'unknown')),
  why text check (why is null or char_length(why) <= 500),
  evidence jsonb not null default '[]'::jsonb check (jsonb_typeof(evidence) = 'array'),
  at timestamptz not null default now(),
  unique (run_id, step_id),
  check (status <> 'done' or jsonb_array_length(evidence) >= 1),
  check (status <> 'na' or why is not null)
);

create table horsegpt.change_requests (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('roadmap', 'playbook')),
  target_ids text[] not null check (cardinality(target_ids) >= 1),
  what text not null check (char_length(what) between 5 and 2000),
  why text not null check (char_length(why) between 5 and 2000),
  status text not null default 'proposed' check (status in ('proposed', 'accepted', 'rejected')),
  pr int,
  approval_ref text,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  check (status = 'proposed' or (approval_ref is not null and decided_at is not null))
);

create table horsegpt.edit_registry (
  id uuid primary key default gen_random_uuid(),
  edit_id text not null unique check (edit_id ~ '^ED-[0-9]{8}-[0-9]{4}$'),
  feature_id text not null check (char_length(btrim(feature_id)) between 2 and 80),
  reason text not null check (char_length(btrim(reason)) between 5 and 2000),
  message_ref text not null check (char_length(btrim(message_ref)) between 5 and 500),
  roadmap_item text check (roadmap_item is null or char_length(roadmap_item) <= 40),
  created_by uuid,
  created_at timestamptz not null default now()
);

create table horsegpt.builder_runs (
  id uuid primary key default gen_random_uuid(),
  roadmap_item text not null check (char_length(roadmap_item) between 2 and 40),
  playbook_id text not null check (char_length(playbook_id) between 2 and 40),
  branch text not null check (char_length(branch) between 2 and 200),
  status text not null default 'claimed' check (status in ('claimed', 'building', 'blocked', 'done')),
  claimed_at timestamptz not null default now(),
  finished_at timestamptz
);

alter table horsegpt.starter_asks add column if not exists roadmap_item text;
alter table horsegpt.starter_asks add column if not exists pr_url text;
alter table horsegpt.starter_asks add column if not exists proof_run_id uuid references horsegpt.proof_runs (id);
alter table horsegpt.starter_asks add column if not exists feature_id text;
alter table horsegpt.starter_asks add column if not exists message_ref text;

create or replace function horsegpt.playbook_lock()
returns trigger language plpgsql set search_path = '' as $$
begin
  if coalesce(current_setting('horsegpt.playbook_loading', true), '') <> 'on' then
    raise exception 'Playbooks are locked (rule PB-1): change them by PR, Kinnon''s yes and a sync change file';
  end if;
  return coalesce(new, old);
end $$;
create trigger playbooks_locked before insert or update or delete on horsegpt.playbooks
  for each row execute function horsegpt.playbook_lock();
create trigger playbook_steps_locked before insert or update or delete on horsegpt.playbook_steps
  for each row execute function horsegpt.playbook_lock();

create or replace function horsegpt.playbook_problem(p jsonb)
returns text language plpgsql stable set search_path = '' as $$
declare tpl jsonb; f text; s jsonb; k text; kinds text[] := '{}'; ids text[] := '{}';
begin
  if p ->> 'id' = '_template' then
    if p ? 'required_fields' and p ? 'step_fields' and p ? 'evidence_kinds' and p ? 'required_steps' then return null; end if;
    return 'the template needs required_fields, step_fields, evidence_kinds and required_steps';
  end if;
  select body into tpl from horsegpt.playbooks where playbook_id = '_template';
  if tpl is null then return 'load the template (_template) first'; end if;
  for f in select jsonb_object_keys(tpl -> 'required_fields') loop
    if not p ? f then return format('missing field %s', f); end if;
  end loop;
  if p ->> 'owner' <> 'kinnon' then return 'owner must be kinnon'; end if;
  if jsonb_typeof(p -> 'steps') <> 'array' or jsonb_array_length(p -> 'steps') = 0 then return 'steps must be a list'; end if;
  for s in select jsonb_array_elements(p -> 'steps') loop
    for f in select jsonb_object_keys(tpl -> 'step_fields') loop
      if not s ? f then return format('step %s is missing %s', coalesce(s ->> 'id', '?'), f); end if;
    end loop;
    if s ->> 'id' = any (ids) then return format('step id %s is used twice', s ->> 'id'); end if;
    ids := ids || (s ->> 'id');
    if jsonb_typeof(s -> 'must_leave') <> 'array' or jsonb_array_length(s -> 'must_leave') = 0 then
      return format('step %s must leave evidence', s ->> 'id');
    end if;
    for k in select jsonb_array_elements_text(s -> 'must_leave') loop
      if not (tpl -> 'evidence_kinds') ? k then return format('step %s: unknown evidence kind %s', s ->> 'id', k); end if;
      kinds := kinds || k;
    end loop;
  end loop;
  for k in select jsonb_array_elements_text(tpl -> 'required_steps') loop
    if not k = any (kinds) then return format('no step leaves %s (required in every playbook)', k); end if;
  end loop;
  return null;
end $$;

create or replace function horsegpt.playbook_load(p_body jsonb, p_hash text, p_approval text, p_sync int)
returns void language plpgsql security definer set search_path = '' as $$
declare why text := horsegpt.playbook_problem(p_body);
        pid text := p_body ->> 'id';
begin
  if why is not null then raise exception 'Playbook % refused: %', pid, why; end if;
  perform set_config('horsegpt.playbook_loading', 'on', true);
  if exists (select 1 from horsegpt.playbooks where playbook_id = pid and hash = p_hash) then
    perform set_config('horsegpt.playbook_loading', 'off', true);
    return;
  end if;
  perform horsegpt.audit_write('playbook.load', 'playbook', pid,
    (select to_jsonb(b) - 'body' from horsegpt.playbooks b where b.playbook_id = pid),
    jsonb_build_object('version', p_body -> 'version', 'hash', p_hash), p_approval);
  delete from horsegpt.playbook_steps where playbook_id = pid;
  insert into horsegpt.playbooks (playbook_id, version, hash, body, approval_ref, sync_no)
  values (pid, coalesce((p_body ->> 'version')::int, (p_body ->> 'template_version')::int, 1), p_hash, p_body, p_approval, p_sync)
  on conflict (playbook_id) do update set version = excluded.version, hash = excluded.hash, body = excluded.body,
    approval_ref = excluded.approval_ref, sync_no = excluded.sync_no, loaded_at = now();
  insert into horsegpt.playbook_steps (playbook_id, step_id, position, name, who, when_at, must_leave, may_skip)
  select pid, s.v ->> 'id', s.i, s.v ->> 'name', s.v ->> 'who', s.v ->> 'when',
         array(select jsonb_array_elements_text(s.v -> 'must_leave')), nullif(s.v ->> 'may_skip', 'false')
  from jsonb_array_elements(coalesce(p_body -> 'steps', '[]'::jsonb)) with ordinality s(v, i);
  perform set_config('horsegpt.playbook_loading', 'off', true);
end $$;

create or replace function horsegpt.playbook_unload(p_sync int)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('horsegpt.playbook_loading', 'on', true);
  delete from horsegpt.playbooks where sync_no >= p_sync and not exists (
    select 1 from horsegpt.proof_runs r where r.playbook_id = playbooks.playbook_id);
  perform set_config('horsegpt.playbook_loading', 'off', true);
end $$;

create or replace function horsegpt.proof_record(p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare rid uuid; s record;
begin
  if not exists (select 1 from horsegpt.playbooks where playbook_id = p ->> 'playbook' and hash = p ->> 'playbook_hash') then
    raise exception 'Proof refused: playbook % at hash % is not the locked version', p ->> 'playbook', p ->> 'playbook_hash';
  end if;
  if exists (select 1 from jsonb_object_keys(coalesce(p -> 'steps', '{}'::jsonb)) k(step_id)
             where not exists (select 1 from horsegpt.playbook_steps ps
                               where ps.playbook_id = p ->> 'playbook' and ps.step_id = k.step_id)) then
    raise exception 'Proof refused: a step id is not in playbook %', p ->> 'playbook';
  end if;
  insert into horsegpt.proof_runs (playbook_id, playbook_hash, subject_kind, subject_ref, roadmap_item, status, finished_at)
  values (p ->> 'playbook', p ->> 'playbook_hash', p -> 'subject' ->> 'kind', p -> 'subject' ->> 'ref', p ->> 'roadmap_item',
          coalesce(p ->> 'status', 'open'), case when p ->> 'status' = 'complete' then now() end)
  on conflict (playbook_id, subject_kind, subject_ref) do update set playbook_hash = excluded.playbook_hash,
    roadmap_item = excluded.roadmap_item, status = excluded.status, finished_at = excluded.finished_at
  returning id into rid;
  for s in select key, value from jsonb_each(coalesce(p -> 'steps', '{}'::jsonb)) loop
    insert into horsegpt.proof_steps (run_id, step_id, status, why, evidence)
    values (rid, s.key, s.value ->> 'status', s.value ->> 'why', coalesce(s.value -> 'evidence', '[]'::jsonb))
    on conflict (run_id, step_id) do update set status = excluded.status, why = excluded.why,
      evidence = excluded.evidence, at = now()
      where horsegpt.proof_steps.status <> 'done';
  end loop;
  update horsegpt.proof_runs set status = 'open', finished_at = null
   where id = rid and status = 'complete' and exists (select 1 from horsegpt.proof_gaps g where g.run_id = rid);
  return rid;
end $$;

create view horsegpt.proof_gaps with (security_invoker = true) as
select r.id run_id, r.playbook_id, r.subject_kind, r.subject_ref, r.roadmap_item, st.step_id, st.name step_name,
       st.when_at, coalesce(ps.status, 'missing') status, ps.why
from horsegpt.proof_runs r
join horsegpt.playbook_steps st on st.playbook_id = r.playbook_id
left join horsegpt.proof_steps ps on ps.run_id = r.id and ps.step_id = st.step_id
where coalesce(ps.status, 'missing') in ('missing', 'unknown')
   or (ps.status = 'na' and st.may_skip is null);

create or replace function horsegpt.studio_link_ask(
  p_id uuid, p_roadmap text, p_pr text, p_proof uuid, p_feature text, p_message text, p_reason text
) returns horsegpt.starter_asks language plpgsql volatile security definer set search_path = '' as $$
declare v_row horsegpt.starter_asks;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can link an ask' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < horsegpt.audit_reason_min() then
    raise exception 'HG_BAD_VALUE: reason' using errcode = '22023';
  end if;
  update horsegpt.starter_asks
     set roadmap_item = nullif(btrim(coalesce(p_roadmap, '')), ''),
         pr_url = nullif(btrim(coalesce(p_pr, '')), ''),
         proof_run_id = p_proof,
         feature_id = nullif(btrim(coalesce(p_feature, '')), ''),
         message_ref = nullif(btrim(coalesce(p_message, '')), '')
   where id = p_id
   returning * into v_row;
  if not found then raise exception 'HG_NOT_FOUND: ask' using errcode = '22023'; end if;
  perform horsegpt.audit_write('ask.link_proof', 'ask', v_row.ask_no, null,
    jsonb_build_object('roadmap_item', v_row.roadmap_item, 'pr_url', v_row.pr_url, 'proof_run_id', v_row.proof_run_id),
    btrim(p_reason));
  return v_row;
end $$;

create or replace function horsegpt.studio_save_edit(
  p_feature text, p_reason text, p_message text, p_roadmap text default null
) returns horsegpt.edit_registry language plpgsql volatile security definer set search_path = '' as $$
declare v_day text := to_char(timezone('utc', now()), 'YYYYMMDD');
        v_n int; v_row horsegpt.edit_registry;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can save an edit id' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < horsegpt.audit_reason_min() then
    raise exception 'HG_BAD_VALUE: reason' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_feature, ''))) < 2 then raise exception 'HG_BAD_VALUE: feature id' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_message, ''))) < 5 then raise exception 'HG_BAD_VALUE: message link' using errcode = '22023'; end if;
  select count(*) + 1 into v_n from horsegpt.edit_registry e where e.edit_id like 'ED-' || v_day || '-%';
  insert into horsegpt.edit_registry (edit_id, feature_id, reason, message_ref, roadmap_item, created_by)
  values ('ED-' || v_day || '-' || lpad(v_n::text, 4, '0'), btrim(p_feature), btrim(p_reason), btrim(p_message),
          nullif(btrim(coalesce(p_roadmap, '')), ''), (select auth.uid()))
  returning * into v_row;
  perform horsegpt.audit_write('edit.save', 'edit', v_row.edit_id, null,
    jsonb_build_object('feature_id', v_row.feature_id, 'message_ref', v_row.message_ref), btrim(p_reason));
  return v_row;
end $$;

create or replace function horsegpt.builder_next_item()
returns horsegpt.roadmap_items language plpgsql stable security definer set search_path = '' as $$
declare v_row horsegpt.roadmap_items;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can read the next build' using errcode = '42501'; end if;
  select * into v_row from horsegpt.roadmap_items
   where kind = 'story' and status = 'ACTIVE_BRANCH'
   order by sequence_order, item_id limit 1;
  if found then return v_row; end if;
  select * into v_row from horsegpt.roadmap_items
   where kind = 'story' and status = 'APPROVED_FOR_BUILD'
   order by sequence_order, item_id limit 1;
  return v_row;
end $$;

create or replace function horsegpt.builder_claim_next(p_reason text)
returns horsegpt.builder_runs language plpgsql volatile security definer set search_path = '' as $$
declare v_item horsegpt.roadmap_items; v_book text; v_run horsegpt.builder_runs;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can claim the next build' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < horsegpt.audit_reason_min() then
    raise exception 'HG_BAD_VALUE: reason' using errcode = '22023';
  end if;
  if exists (select 1 from horsegpt.roadmap_items where status = 'ACTIVE_BRANCH') then
    raise exception 'HG_GATE_LOCKED: one build at a time' using errcode = '22023';
  end if;
  v_item := horsegpt.builder_next_item();
  if v_item.id is null then raise exception 'HG_NOT_FOUND: no approved story waiting' using errcode = '22023'; end if;
  v_book := coalesce(substring(v_item.spec from 'playbook=([a-z0-9-]+)'), 'mini-app');
  update horsegpt.roadmap_items set status = 'ACTIVE_BRANCH' where id = v_item.id;
  insert into horsegpt.builder_runs (roadmap_item, playbook_id, branch, status)
  values (v_item.item_id, v_book, 'feat/' || lower(replace(v_item.item_id, '_', '-')), 'claimed')
  returning * into v_run;
  perform horsegpt.audit_write('builder.claim', 'roadmap_item', v_item.item_id, null,
    jsonb_build_object('playbook', v_book, 'branch', v_run.branch), btrim(p_reason));
  return v_run;
end $$;

alter table horsegpt.playbooks enable row level security;
alter table horsegpt.playbook_steps enable row level security;
alter table horsegpt.proof_runs enable row level security;
alter table horsegpt.proof_steps enable row level security;
alter table horsegpt.change_requests enable row level security;
alter table horsegpt.edit_registry enable row level security;
alter table horsegpt.builder_runs enable row level security;
alter table horsegpt.playbooks force row level security;
alter table horsegpt.playbook_steps force row level security;
alter table horsegpt.proof_runs force row level security;
alter table horsegpt.proof_steps force row level security;
alter table horsegpt.change_requests force row level security;
alter table horsegpt.edit_registry force row level security;
alter table horsegpt.builder_runs force row level security;
create policy playbooks_admin_read on horsegpt.playbooks for select to authenticated using (horsegpt.is_admin());
create policy playbook_steps_admin_read on horsegpt.playbook_steps for select to authenticated using (horsegpt.is_admin());
create policy proof_runs_admin_read on horsegpt.proof_runs for select to authenticated using (horsegpt.is_admin());
create policy proof_steps_admin_read on horsegpt.proof_steps for select to authenticated using (horsegpt.is_admin());
create policy change_requests_admin_read on horsegpt.change_requests for select to authenticated using (horsegpt.is_admin());
create policy edit_registry_admin_read on horsegpt.edit_registry for select to authenticated using (horsegpt.is_admin());
create policy builder_runs_admin_read on horsegpt.builder_runs for select to authenticated using (horsegpt.is_admin());
grant select on horsegpt.playbooks, horsegpt.playbook_steps, horsegpt.proof_runs, horsegpt.proof_steps,
  horsegpt.change_requests, horsegpt.proof_gaps, horsegpt.edit_registry, horsegpt.builder_runs to authenticated;
revoke all on function horsegpt.playbook_load(jsonb, text, text, int) from public, anon, authenticated;
revoke all on function horsegpt.playbook_unload(int) from public, anon, authenticated;
revoke all on function horsegpt.proof_record(jsonb) from public, anon, authenticated;
revoke all on function horsegpt.playbook_problem(jsonb) from public, anon;
grant execute on function horsegpt.proof_record(jsonb) to service_role;
revoke all on function horsegpt.studio_link_ask(uuid, text, text, uuid, text, text, text) from public, anon;
revoke all on function horsegpt.studio_save_edit(text, text, text, text) from public, anon;
revoke all on function horsegpt.builder_next_item() from public, anon;
revoke all on function horsegpt.builder_claim_next(text) from public, anon;
grant execute on function horsegpt.studio_link_ask(uuid, text, text, uuid, text, text, text) to authenticated;
grant execute on function horsegpt.studio_save_edit(text, text, text, text) to authenticated;
grant execute on function horsegpt.builder_next_item() to authenticated;
grant execute on function horsegpt.builder_claim_next(text) to authenticated;
grant execute on function horsegpt.playbook_problem(jsonb) to authenticated;
