-- StatBook public by default: Phase 3 Track C, change files RS-C1 (app_runs audience), RS-17 public event pages,
-- RS-20 initials choice and visitor reads of results (Section 6.1). Kinnon, Dec 19: results, horses and people are public
-- by default, each with the owner's own setting and an Admin default that starts Public. Entry fees are Only me.
-- Additive: a new audience column on app_runs (the old visibility column and its check stay; a trigger keeps them in
-- step, so old code keeps working), new tables, new functions, new read rules. Nothing is dropped or replaced.
-- Undo: undo/UNDO_20261219073100_horsegpt_statbook_public_runs.sql. Touches only horsegpt.

create temp table _rs_c1_before as select (select count(*) from horsegpt.app_runs) runs, (select count(*) from horsegpt.results) results;

-- 1. app_runs.audience (public, members, team, owner), starting from the Admin default for a run (starts Public).
alter table horsegpt.app_runs add column audience text not null default horsegpt.result_audience_default('run')
  constraint app_runs_audience_check check (audience in ('public', 'members', 'team', 'owner'));
select set_config('horsegpt.change_reason', 'RS-C1: run audience added, kept in step with visibility', true);
update horsegpt.app_runs set audience = case visibility when 'team' then 'team' when 'private' then 'owner' else 'public' end;

-- The old column's starting value follows the same Admin default (Public and Members both show as members there),
-- so a run old code adds without naming a visibility is public by default, not private.
create function horsegpt.run_visibility_default() returns text
  language sql stable security definer set search_path = '' as $$
  select horsegpt.audience_to_visibility(horsegpt.result_audience_default('run'));
$$;
alter function horsegpt.run_visibility_default() owner to postgres;
alter table horsegpt.app_runs alter column visibility set default horsegpt.run_visibility_default();

-- Audience wins when written; a visibility old code writes on purpose sets the audience; members keeps Public or Members.
create function horsegpt.app_runs_sync_audience() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    -- An audience picked on purpose (not the Admin default) wins; otherwise a visibility old code picked sets it.
    if new.audience is distinct from horsegpt.result_audience_default('run') then
      null;
    elsif new.visibility is distinct from horsegpt.audience_to_visibility(new.audience) then
      new.audience := case new.visibility when 'team' then 'team' when 'private' then 'owner' else 'public' end;
    end if;
  elsif new.audience is distinct from old.audience then
    null;
  elsif new.visibility is distinct from old.visibility then
    new.audience := case new.visibility when 'team' then 'team' when 'private' then 'owner'
                      else case when old.audience in ('public', 'members') then old.audience else 'public' end end;
  end if;
  new.visibility := horsegpt.audience_to_visibility(new.audience);
  return new;
end $$;
alter function horsegpt.app_runs_sync_audience() owner to postgres;
revoke all on function horsegpt.app_runs_sync_audience() from public, anon, authenticated;
create trigger app_runs_audience_sync before insert or update of audience, visibility on horsegpt.app_runs
  for each row execute function horsegpt.app_runs_sync_audience();

-- Entry fees are the member's own money data (Only me, Section 3.2): members read every run column but the fee; the
-- owner reads their own fees through my_run_fees(). (The proof file itself stays behind the owner-folder storage rule.)
revoke select on horsegpt.app_runs from authenticated;
grant select (id, owner_id, animal_id, horse_name, rider_profile_id, rider_name, event_id, event_name, class_name, discipline,
  division, run_on, time_seconds, time_text, score, place, money_cents, points, source, report_date, upload_id, source_url,
  matched_result_id, verification, verified_by, verified_at, visibility, notes, created_at, updated_at, audience, proof_path)
  on horsegpt.app_runs to authenticated;
-- The owner picks the run's audience (Public, Members, Team, Only me); row rules still decide which runs they can write.
grant insert (audience), update (audience) on horsegpt.app_runs to authenticated;
create function horsegpt.my_run_fees() returns table (run_id uuid, entry_fee_cents bigint, proof_path text)
  language sql stable security definer set search_path = '' as $$
  select r.id, r.entry_fee_cents, r.proof_path from horsegpt.app_runs r where r.owner_id = (select auth.uid());
$$;
alter function horsegpt.my_run_fees() owner to postgres;
revoke all on function horsegpt.my_run_fees() from public, anon;
grant execute on function horsegpt.my_run_fees() to authenticated, service_role;

-- Money lines (an existing reader) took the fee straight from app_runs; it now takes the run fee through my_run_fees(),
-- so a fee shows only to the member who paid it. Same columns, same order; undo puts the old body back.
create or replace function "horsegpt"."money_lines"("p_animal" "uuid" DEFAULT NULL::"uuid", "p_rider_profile" "uuid" DEFAULT NULL::"uuid", "p_year" integer DEFAULT NULL::integer) RETURNS TABLE("kind" "text", "on_date" "date", "label" "text", "amount_cents" bigint, "source" "text")
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  with en as (
    select en.*, ev.starts_on, ev.name ev_name, c.name class_name from horsegpt.entries en
    join horsegpt.events ev on ev.id = en.event_id join horsegpt.classes c on c.id = en.class_id
    where en.status in ('entered', 'paid', 'checked_in')
      and ((p_animal is not null and en.animal_id = p_animal) or (p_rider_profile is not null and en.rider_profile_id = p_rider_profile))
      and (p_year is null or extract(year from ev.starts_on) = p_year))
  select 'fee', en.starts_on, en.ev_name || ' - ' || en.class_name, -en.fee_cents, 'entry' from en where en.fee_cents > 0
  union all
  select 'fee', en.starts_on, en.ev_name || ' - extra', -(x.qty * x.price_cents), 'entry_extra'
  from en join horsegpt.entry_extras x on x.entry_id = en.id
  union all
  select 'fee', ar.run_on, coalesce(ar.event_name, 'Run') || coalesce(' - ' || ar.class_name, ''), -f.entry_fee_cents, 'added_by_rider'
  from horsegpt.app_runs ar join horsegpt.my_run_fees() f on f.run_id = ar.id
  where f.entry_fee_cents > 0 and (p_year is null or extract(year from ar.run_on) = p_year)
    and ((p_animal is not null and ar.animal_id = p_animal) or (p_rider_profile is not null and ar.rider_profile_id = p_rider_profile))
  union all
  select 'winning', e.starts_on, e.name || ' - ' || c.name, r.money_cents, coalesce(d.name, 'HorseGPT data')
  from horsegpt.results r join horsegpt.events e on e.id = r.event_id join horsegpt.classes c on c.id = r.class_id
  left join horsegpt.data_sources d on d.id = r.data_source_id
  where r.status in ('official', 'corrected') and r.money_cents > 0 and (p_year is null or extract(year from e.starts_on) = p_year)
    and ((p_animal is not null and r.animal_id = p_animal) or (p_rider_profile is not null and r.rider_profile_id = p_rider_profile))
  union all
  select 'winning', ar.run_on, coalesce(ar.event_name, 'Run') || coalesce(' - ' || ar.class_name, ''), ar.money_cents, 'added_by_rider'
  from horsegpt.app_runs ar
  where ar.money_cents > 0 and ar.matched_result_id is null and (p_year is null or extract(year from ar.run_on) = p_year)
    and ((p_animal is not null and ar.animal_id = p_animal) or (p_rider_profile is not null and ar.rider_profile_id = p_rider_profile))
  order by 2, 1;
$$;



-- Members-only runs: the old policy already lets members read visibility 'members' rows; an Only me or Team run is
-- narrowed by the old column too. This restrictive rule stops a Members run from reaching anyone but members, and
-- an Only me run from reaching anyone but the owner, whatever the old column says.
create policy app_runs_audience_guard on horsegpt.app_runs as restrictive for select to authenticated using (
  owner_id = (select auth.uid()) or horsegpt.is_admin()
  or (rider_profile_id is not null and horsegpt.owns_profile(rider_profile_id))
  or audience in ('public', 'members')
  or (audience = 'team' and animal_id is not null and horsegpt.has_animal_tie(animal_id))
  or (verification = 'pending' and event_id is not null and horsegpt.can_run_event(event_id)));

-- 2. Visitors (not signed in) read Public runs while the visitors_results switch is on. Never the fee, the proof file
--    or notes; never a run on a hidden or non-public horse, or by a rider whose page is not public.
create function horsegpt.run_public_ok(p_owner uuid, p_animal uuid, p_rider uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select horsegpt.results_switch_on('visitors_results') and horsegpt.account_active(p_owner)
    and (p_animal is null or exists (select 1 from horsegpt.animals a where a.id = p_animal and a.audience = 'public' and a.hidden_at is null))
    and (p_rider is null or exists (select 1 from horsegpt.profiles p where p.id = p_rider and p.audience = 'public' and p.hidden_at is null))
    and not horsegpt.is_suppressed('animal', p_animal::text)
    and not horsegpt.is_suppressed('rider_profile', p_rider::text);
$$;
alter function horsegpt.run_public_ok(uuid, uuid, uuid) owner to postgres;
revoke all on function horsegpt.run_public_ok(uuid, uuid, uuid) from public;
grant execute on function horsegpt.run_public_ok(uuid, uuid, uuid) to anon, authenticated, service_role;
-- Visitors don't get the typed rider name column: a rider may have chosen initials (RS-20); visitor screens show the
-- name through horsegpt.rider_shown(rider_profile_id, rider_name), which honors that choice.
grant select (id, animal_id, horse_name, rider_profile_id, event_id, event_name, class_name, discipline, division,
  run_on, time_seconds, time_text, score, place, money_cents, points, source, source_url, verification, created_at, audience)
  on horsegpt.app_runs to anon;
-- The rider's name choice (RS-20), made here so visitor reads below can honor it: a rider page's own choice, else the
-- Admin default results_rider_initials_default. Visitors see initials when it is on; members' own screens are separate.
create table horsegpt.result_rider_prefs (
  rider_profile_id uuid primary key references horsegpt.profiles (id) on delete cascade,
  show_initials boolean not null,
  updated_by uuid default auth.uid(),
  updated_at timestamptz not null default now()
);
alter table horsegpt.result_rider_prefs owner to postgres;
alter table horsegpt.result_rider_prefs enable row level security;
alter table horsegpt.result_rider_prefs force row level security;
revoke all on horsegpt.result_rider_prefs from public, anon, authenticated;
grant select on horsegpt.result_rider_prefs to anon, authenticated;
grant all on horsegpt.result_rider_prefs to service_role;
create policy result_rider_prefs_read on horsegpt.result_rider_prefs for select to anon, authenticated using (true);
create function horsegpt.rider_wants_initials(p_rider uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select coalesce((select rp.show_initials from horsegpt.result_rider_prefs rp where rp.rider_profile_id = p_rider),
                  (select (s.value #>> '{}')::boolean from horsegpt.system_settings s where s.key = 'results_rider_initials_default'),
                  false);
$$;
alter function horsegpt.rider_wants_initials(uuid) owner to postgres;
revoke all on function horsegpt.rider_wants_initials(uuid) from public;
grant execute on function horsegpt.rider_wants_initials(uuid) to anon, authenticated, service_role;
create function horsegpt.rider_shown(p_rider uuid, p_name text) returns text
  language sql stable security definer set search_path = '' as $$
  select case when p_name is null or not horsegpt.rider_wants_initials(p_rider) then p_name
              else horsegpt.initials(split_part(btrim(p_name), ' ', 1),
                                     nullif(regexp_replace(btrim(p_name), '^\S+\s*', ''), '')) end;
$$;
alter function horsegpt.rider_shown(uuid, text) owner to postgres;
revoke all on function horsegpt.rider_shown(uuid, text) from public;
grant execute on function horsegpt.rider_shown(uuid, text) to anon, authenticated, service_role;

create policy app_runs_public_read on horsegpt.app_runs for select to anon
  using (audience = 'public' and horsegpt.run_public_ok(owner_id, animal_id, rider_profile_id));

-- 3. Public event results pages (RS-17): one row per event that has a page, with a share slug. Public by default
--    (Admin default 'event_page'); the event's producer can pause it. Read by anyone while it is public.
create table horsegpt.result_event_pages (
  event_id uuid primary key references horsegpt.events (id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9-]{4,80}$'),
  audience text not null default horsegpt.result_audience_default('event_page')
    check (audience in ('public', 'members', 'team', 'owner')),
  paused boolean not null default false,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table horsegpt.result_event_pages owner to postgres;
alter table horsegpt.result_event_pages enable row level security;
alter table horsegpt.result_event_pages force row level security;
revoke all on horsegpt.result_event_pages from public, anon, authenticated;
grant select on horsegpt.result_event_pages to anon, authenticated;
grant all on horsegpt.result_event_pages to service_role;
create policy result_event_pages_read on horsegpt.result_event_pages for select to anon, authenticated
  using (audience = 'public' or horsegpt.can_run_event(event_id) or horsegpt.is_admin()
         or (audience = 'members' and horsegpt.is_member()));

-- The producer (or an admin) opens or pauses the page; logged.
create function horsegpt.set_result_event_page(p_event uuid, p_slug text, p_audience text, p_paused boolean) returns text
  language plpgsql security definer set search_path = '' as $$
declare v_before jsonb; v_slug text;
begin
  if not (horsegpt.can_run_event(p_event) or horsegpt.is_admin()) then
    raise exception 'Only the event''s producer can change its results page' using errcode = '42501';
  end if;
  select to_jsonb(p) into v_before from horsegpt.result_event_pages p where p.event_id = p_event for update;
  insert into horsegpt.result_event_pages as p (event_id, slug, audience, paused)
  values (p_event, p_slug, coalesce(p_audience, horsegpt.result_audience_default('event_page')), coalesce(p_paused, false))
  on conflict (event_id) do update
    set audience = coalesce(p_audience, p.audience), paused = coalesce(p_paused, p.paused), updated_at = now()
  returning slug into v_slug;
  perform horsegpt.audit_write('results.event_page', 'event', p_event::text, v_before,
    (select to_jsonb(p) from horsegpt.result_event_pages p where p.event_id = p_event), null);
  return v_slug;
end $$;
alter function horsegpt.set_result_event_page(uuid, text, text, boolean) owner to postgres;
revoke all on function horsegpt.set_result_event_page(uuid, text, text, boolean) from public, anon;
grant execute on function horsegpt.set_result_event_page(uuid, text, text, boolean) to authenticated, service_role;

-- Placings for a public event page (visitors too, while visitors_results is on). Same rules as members' reads of
-- results, without the member check: event not draft or hidden, terms cover publishing or the rider opted in, class
-- shown, source released and not switched off, nothing suppressed; a horse shows by name, linked only if public.
create function horsegpt.results_public_view(p_slug text)
returns table (event_id uuid, event_name text, starts_on date, city text, producer text, paused boolean, class_name text,
               division text, go_round int, place int, tie_count int, time_text text, score numeric, money_cents bigint,
               no_time_code text, horse_name text, animal_id uuid, rider_name text, rider_profile_id uuid, status text, as_of date)
  language sql stable security definer set search_path = '' as $$
  select e.id, e.name, e.starts_on, e.city, pr.name, pg.paused, c.name, r.division, r.go_round, r.place, r.tie_count, r.time_text,
         r.score, r.money_cents, r.no_time_code, r.horse_name,
         case when a.audience = 'public' and a.hidden_at is null then r.animal_id end,
         horsegpt.rider_shown(r.rider_profile_id, r.rider_name), case when rp.audience = 'public' and rp.hidden_at is null then r.rider_profile_id end, r.status, r.as_of
    from horsegpt.result_event_pages pg
    join horsegpt.events e on e.id = pg.event_id
    left join horsegpt.profiles pr on pr.id = e.producer_profile_id
    join horsegpt.results r on r.event_id = e.id and r.status in ('unofficial', 'official', 'corrected')
    join horsegpt.classes c on c.id = r.class_id and c.show_on_horsegpt and c.revoked_at is null
    left join horsegpt.animals a on a.id = r.animal_id
    left join horsegpt.profiles rp on rp.id = r.rider_profile_id
   where pg.slug = p_slug and not pg.paused and pg.audience = 'public'
     and ((select auth.uid()) is not null or horsegpt.results_switch_on('visitors_results'))
     and horsegpt.results_switch_on('results_public_event_pages')
     and e.status <> 'draft' and e.hidden_at is null and (e.terms_cover_publishing or r.rider_opt_in)
     and (r.data_source_id is null or exists (select 1 from horsegpt.data_sources d where d.id = r.data_source_id and d.released and not d.killed))
     and not horsegpt.is_suppressed('result', r.id::text) and not horsegpt.is_suppressed('event', e.id::text)
     and not horsegpt.is_suppressed('rider_name', r.rider_name) and not horsegpt.is_suppressed('horse_name', r.horse_name)
   order by c.name, r.go_round, r.place nulls last;
$$;
alter function horsegpt.results_public_view(text) owner to postgres;
revoke all on function horsegpt.results_public_view(text) from public;
grant execute on function horsegpt.results_public_view(text) to anon, authenticated, service_role;

-- 4. Who can see my results (RS-20): the rider's own choice of full name or initials, per rider page. Starts from the
--    Admin setting results_rider_initials_default (starts off = full name). A linked parent chooses for an under-13.
--    No automatic restriction by age (catalog 522 is Kinnon's open pick).
-- (the result_rider_prefs table is created in section 2, before the reads that use it)

-- A linked parent or guardian of the account (approved, not ended), for choices made on a minor's behalf.
create function horsegpt.results_parent_of(p_user uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is not null and exists (
    select 1 from horsegpt_lockbox.guardian_links g
      join horsegpt_lockbox.links l on l.link_id = g.minor_link
     where g.guardian_link = horsegpt_lockbox.my_link() and g.approved_at is not null and g.ended_at is null
       and l.user_id = p_user);
$$;
alter function horsegpt.results_parent_of(uuid) owner to postgres;
revoke all on function horsegpt.results_parent_of(uuid) from public, anon;
grant execute on function horsegpt.results_parent_of(uuid) to authenticated, service_role;

create function horsegpt.set_rider_name_choice(p_rider uuid, p_initials boolean) returns void
  language plpgsql security definer set search_path = '' as $$
begin
  if not (horsegpt.owns_profile(p_rider) or horsegpt.is_admin()
          or exists (select 1 from horsegpt.profiles p where p.id = p_rider and p.owner_id is not null
                     and p.owner_id <> (select auth.uid()) and horsegpt.results_parent_of(p.owner_id))) then
    raise exception 'Only the rider or their linked parent can choose this' using errcode = '42501';
  end if;
  insert into horsegpt.result_rider_prefs (rider_profile_id, show_initials) values (p_rider, coalesce(p_initials, false))
  on conflict (rider_profile_id) do update set show_initials = excluded.show_initials, updated_by = (select auth.uid()), updated_at = now();
  perform horsegpt.audit_write('results.rider_name', 'profile', p_rider::text, null, jsonb_build_object('initials', p_initials), null);
end $$;
alter function horsegpt.set_rider_name_choice(uuid, boolean) owner to postgres;
revoke all on function horsegpt.set_rider_name_choice(uuid, boolean) from public, anon;
grant execute on function horsegpt.set_rider_name_choice(uuid, boolean) to authenticated, service_role;

-- Built-in checks: no run or result was added or lost.
do $$
declare b record;
begin
  select * into b from _rs_c1_before;
  if (select count(*) from horsegpt.app_runs) <> b.runs then raise exception 'RS-C1 changed the number of runs'; end if;
  if (select count(*) from horsegpt.results) <> b.results then raise exception 'RS-C1 changed the number of results'; end if;
  if exists (select 1 from horsegpt.app_runs where visibility <> horsegpt.audience_to_visibility(audience)) then
    raise exception 'RS-C1: audience and visibility out of step';
  end if;
end $$;
