-- Locked playbooks and proof of process (Kinnon, Dec 19 18:00-18:06: "the playbook is in git and the database tables
-- ... non negotiable locks"; "it needs to prove that the process was followed"; "making a new process has to match
-- process steps and can't be loaded if they don't"). Add-only: new tables, view and functions; nothing existing changes.
--  1. horsegpt.playbooks + playbook_steps: the database copy of .blueprint/playbooks/*.yaml. Rows change ONLY through
--     playbook_load(), called by a generated sync change file (scripts/playbook/lock_tool.py relock). A lock trigger
--     refuses any other insert, update or delete, whoever runs it.
--  2. playbook_problem(): the template check in the database. A playbook that does not match the stored template
--     (id _template) is refused (rule PB-4).
--  3. proof_runs + proof_steps: one run per PR, load, merge, settings or AI rule change; proof_record() writes them
--     (service role and pipeline only). proof_gaps: every required step of every run still without proof.
--  4. change_requests: the edit process for the roadmap and the playbooks (playbook roadmap-change, step RC-1).
-- Admins read all of it (Admin Studio > Process proof). Members see none of it.
-- Undo: supabase/undo/UNDO_20261219180000_horsegpt_playbooks_and_proof.sql
begin;

create table horsegpt.playbooks (
  id text primary key check (id ~ '^(_template|[a-z][a-z0-9-]{1,40})$'),
  version int not null check (version >= 1),
  hash text not null check (hash ~ '^[0-9a-f]{64}$'),
  body jsonb not null,
  approval_ref text not null check (char_length(approval_ref) between 5 and 300),
  sync_no int not null default 1,
  loaded_at timestamptz not null default now()
);

create table horsegpt.playbook_steps (
  playbook_id text not null references horsegpt.playbooks (id) on delete cascade,
  step_id text not null check (step_id ~ '^[A-Z]{2}-[0-9]{1,2}$'),
  position int not null,
  name text not null,
  who text not null check (who in ('builder', 'inspector', 'pipeline', 'database', 'kinnon')),
  when_at text not null check (when_at in ('before_pr', 'in_pr', 'before_merge', 'after_merge', 'runtime')),
  must_leave text[] not null check (cardinality(must_leave) >= 1),
  may_skip text,
  primary key (playbook_id, step_id)
);

create table horsegpt.proof_runs (
  id uuid primary key default gen_random_uuid(),
  playbook_id text not null references horsegpt.playbooks (id),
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
  run_id uuid not null references horsegpt.proof_runs (id) on delete cascade,
  step_id text not null,
  status text not null check (status in ('done', 'na', 'missing', 'unknown')),
  why text check (why is null or char_length(why) <= 500),
  evidence jsonb not null default '[]'::jsonb check (jsonb_typeof(evidence) = 'array'),
  at timestamptz not null default now(),
  primary key (run_id, step_id),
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

-- The lock: only playbook_load()/playbook_unload() (which set horsegpt.playbook_loading for their own transaction)
-- may write the playbook tables.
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

-- Rule PB-4 in the database: a playbook must match the stored template. Returns NULL when it does, else the reason.
create or replace function horsegpt.playbook_problem(p jsonb)
returns text language plpgsql stable set search_path = '' as $$
declare tpl jsonb; f text; s jsonb; k text; kinds text[] := '{}'; ids text[] := '{}';
begin
  if p ->> 'id' = '_template' then
    if p ? 'required_fields' and p ? 'step_fields' and p ? 'evidence_kinds' and p ? 'required_steps' then return null; end if;
    return 'the template needs required_fields, step_fields, evidence_kinds and required_steps';
  end if;
  select body into tpl from horsegpt.playbooks where id = '_template';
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
begin
  if why is not null then raise exception 'Playbook % refused: %', p_body ->> 'id', why; end if;
  perform set_config('horsegpt.playbook_loading', 'on', true);
  if exists (select 1 from horsegpt.playbooks where id = p_body ->> 'id' and hash = p_hash) then
    perform set_config('horsegpt.playbook_loading', 'off', true);
    return;
  end if;
  insert into horsegpt.audit_log (action, target_kind, target_id, before, after, reason)
  select 'playbook.load', 'playbook', p_body ->> 'id', (select to_jsonb(b) - 'body' from horsegpt.playbooks b where b.id = p_body ->> 'id'),
         jsonb_build_object('version', p_body -> 'version', 'hash', p_hash), p_approval;
  delete from horsegpt.playbook_steps where playbook_id = p_body ->> 'id';
  insert into horsegpt.playbooks (id, version, hash, body, approval_ref, sync_no)
  values (p_body ->> 'id', coalesce((p_body ->> 'version')::int, (p_body ->> 'template_version')::int, 1), p_hash, p_body, p_approval, p_sync)
  on conflict (id) do update set version = excluded.version, hash = excluded.hash, body = excluded.body,
    approval_ref = excluded.approval_ref, sync_no = excluded.sync_no, loaded_at = now();
  insert into horsegpt.playbook_steps (playbook_id, step_id, position, name, who, when_at, must_leave, may_skip)
  select p_body ->> 'id', s.v ->> 'id', s.i, s.v ->> 'name', s.v ->> 'who', s.v ->> 'when',
         array(select jsonb_array_elements_text(s.v -> 'must_leave')), nullif(s.v ->> 'may_skip', 'false')
  from jsonb_array_elements(coalesce(p_body -> 'steps', '[]'::jsonb)) with ordinality s(v, i);
  perform set_config('horsegpt.playbook_loading', 'off', true);
end $$;

-- Undo of one sync: forget the playbooks that sync loaded (used only by its undo file).
create or replace function horsegpt.playbook_unload(p_sync int)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('horsegpt.playbook_loading', 'on', true);
  delete from horsegpt.playbooks where sync_no >= p_sync and not exists (
    select 1 from horsegpt.proof_runs r where r.playbook_id = playbooks.id);
  perform set_config('horsegpt.playbook_loading', 'off', true);
end $$;

-- One proof record (from scripts/playbook/proof_sync.py after merge, or from a loader or the database at run time).
-- p: {playbook, playbook_hash, subject: {kind, ref}, roadmap_item, status, steps: {STEP: {status, why, evidence}}}
create or replace function horsegpt.proof_record(p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare rid uuid; s record;
begin
  if not exists (select 1 from horsegpt.playbooks where id = p ->> 'playbook' and hash = p ->> 'playbook_hash') then
    raise exception 'Proof refused: playbook % at hash % is not the locked version', p ->> 'playbook', p ->> 'playbook_hash';
  end if;
  if exists (select 1 from jsonb_object_keys(coalesce(p -> 'steps', '{}'::jsonb)) k(step_id)
             where not exists (select 1 from horsegpt.playbook_steps ps where ps.playbook_id = p ->> 'playbook' and ps.step_id = k.step_id)) then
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
      where horsegpt.proof_steps.status <> 'done';  -- evidence for a done step is never rewritten
  end loop;
  -- A run is complete only when no step is still owed; otherwise it stays open whatever the record says.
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
   or (ps.status = 'na' and st.may_skip is null);  -- n/a only counts where the playbook allows a skip

alter table horsegpt.playbooks enable row level security;
alter table horsegpt.playbook_steps enable row level security;
alter table horsegpt.proof_runs enable row level security;
alter table horsegpt.proof_steps enable row level security;
alter table horsegpt.change_requests enable row level security;
create policy playbooks_admin_read on horsegpt.playbooks for select to authenticated using (horsegpt.is_admin());
create policy playbook_steps_admin_read on horsegpt.playbook_steps for select to authenticated using (horsegpt.is_admin());
create policy proof_runs_admin_read on horsegpt.proof_runs for select to authenticated using (horsegpt.is_admin());
create policy proof_steps_admin_read on horsegpt.proof_steps for select to authenticated using (horsegpt.is_admin());
create policy change_requests_admin_read on horsegpt.change_requests for select to authenticated using (horsegpt.is_admin());
grant select on horsegpt.playbooks, horsegpt.playbook_steps, horsegpt.proof_runs, horsegpt.proof_steps,
  horsegpt.change_requests, horsegpt.proof_gaps to authenticated;
revoke all on function horsegpt.playbook_load(jsonb, text, text, int) from public, anon, authenticated;
revoke all on function horsegpt.playbook_unload(int) from public, anon, authenticated;
revoke all on function horsegpt.proof_record(jsonb) from public, anon, authenticated;
revoke all on function horsegpt.playbook_problem(jsonb) from public, anon;
grant execute on function horsegpt.proof_record(jsonb) to service_role;

commit;
