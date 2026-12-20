-- Priority 2: SECURITY DEFINER hardening, care_records batch indexes, directory load indexes.
-- Idempotent. Safe to re-run. Does not create tables.
-- Undo: supabase/undo/UNDO_20261220090000_horsegpt_security_load_hardening.sql

-- 1) Every SECURITY DEFINER function in the app schemas gets a locked search_path and loses PUBLIC execute.
do $$
declare
  r record;
  ident text;
  is_trigger boolean;
  keep_anon boolean;
  anon_ok text[] := array[
    'invite_email_hint', 'invite_email_ok', 'invite_open', 'invite_phone_hint', 'invite_phone_ok',
    'invite_phone_resume_ok', 'invite_preview', 'invite_status', 'share_open', 'submit_legal_request',
    'oauth_invite_claim', 'public_owner_ok', 'horse_place'
  ];
begin
  for r in
    select n.nspname, p.proname, p.oid, pg_get_function_identity_arguments(p.oid) as args, p.prorettype
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where p.prosecdef
      and n.nspname in ('horsegpt', 'horsegpt_lockbox', 'horsegpt_read', 'public', 'yalls_id', 'mail', 'fleet_ops')
  loop
    ident := format('%I.%I(%s)', r.nspname, r.proname, r.args);
    execute format('alter function %s set search_path to %L', ident, '');
    execute format('revoke all on function %s from public', ident);
    is_trigger := r.prorettype = 'trigger'::regtype;
    keep_anon := r.proname = any (anon_ok);
    if is_trigger then
      execute format('revoke all on function %s from anon, authenticated', ident);
    elsif not keep_anon then
      execute format('revoke all on function %s from anon', ident);
    end if;
  end loop;
end $$;

-- 2) User-callable helpers that only need a signed-in member.
create or replace function horsegpt.calendar_stamp() returns bigint
language sql stable security definer set search_path = '' as $$
  select case
    when (select auth.uid()) is null then 0
    else (select case when is_called then last_value else 0 end from horsegpt.calendar_change_seq)
  end;
$$;
revoke all on function horsegpt.calendar_stamp() from public, anon;
grant execute on function horsegpt.calendar_stamp() to authenticated, service_role;

create or replace function horsegpt.data_stamp() returns bigint
language sql stable security definer set search_path = '' as $$
  select case
    when (select auth.uid()) is null then 0
    else (select case when is_called then last_value else 0 end from horsegpt.data_change_seq)
  end;
$$;
revoke all on function horsegpt.data_stamp() from public, anon;
grant execute on function horsegpt.data_stamp() to authenticated, service_role;

create or replace function horsegpt.sport_result_counts()
returns table(discipline_id text, reviewed bigint, waiting bigint)
language sql stable security definer set search_path = '' as $$
  select u.discipline_id,
         count(*) filter (where u.status = 'approved'),
         count(*) filter (where u.status in ('pending', 'disputed'))
  from horsegpt.sport_result_uploads u
  where (select auth.uid()) is not null
  group by u.discipline_id;
$$;
revoke all on function horsegpt.sport_result_counts() from public, anon;
grant execute on function horsegpt.sport_result_counts() to authenticated, service_role;

-- 3) care_records: one index for batched horse+kind reads (emergency card, papers, doses).
create index if not exists care_records_animal_kind_on_idx
  on horsegpt.care_records (animal_id, kind, occurred_on desc);

create index if not exists care_records_kind_on_idx
  on horsegpt.care_records (kind, occurred_on desc);

-- 4) Directory tables live on the records database. Create the load indexes only when that schema is present.
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'horsegpt_read' and table_name = 'businesses')
     and exists (select 1 from pg_opclass where opcname = 'gin_trgm_ops') then
    execute 'create index if not exists businesses_group_idx on horsegpt_read.businesses (listing_group) where not hidden';
    execute 'create index if not exists businesses_closed_idx on horsegpt_read.businesses (closed, listing_group, name) where not hidden';
    execute 'create index if not exists businesses_city_trgm_idx on horsegpt_read.businesses using gin (lower(coalesce(city, '''')) gin_trgm_ops) where not hidden';
  end if;
end $$;
