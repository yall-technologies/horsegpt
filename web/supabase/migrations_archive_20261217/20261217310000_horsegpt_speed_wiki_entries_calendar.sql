-- Speed fixes from the Dec 16 load test (HorseGPT APP DB CPU was the ceiling at ~30 pages/s).
--   1. wiki_subjects: the page total came from count(*) over the whole 500k-row wiki_subject_index on EVERY call
--      (39% of DB time, ~0.8 s a call under load). It now reads the per-kind counts the refresh already keeps
--      in wiki_stats_cache (same numbers: both count every indexed subject).
--   2. wiki_index_refresh: rebuilt the index from all 1.5M known_facts every 10 minutes (~79 s each).
--      Now changed subjects are marked by statement triggers on known_facts (horsegpt.wiki_dirty) and the
--      10-minute job only redoes those (returns at once when nothing changed). A full rebuild still runs nightly
--      (03:40 MT) and with wiki_index_refresh(true).
--   3. my_entries: ran row security on every event/class/entry (can_view_event about 1 ms a row, events table
--      scanned whole). Now starts from the member's own entries (entrant or a profile they own) and checks
--      can_view_event only on those. Same rows as before.
--   4. calendar_stamp(): a number that changes whenever any calendar row changes, so the app can keep a
--      member's calendar answer for a short time and still show a change at once.
-- UNDO: web/supabase/undo/UNDO_20261217310000_horsegpt_speed_wiki_entries_calendar.sql

-- ---------- 2. incremental wiki index ----------
create table if not exists horsegpt.wiki_dirty (
  sk text not null,
  sref text not null,
  primary key (sk, sref)
);
alter table horsegpt.wiki_dirty enable row level security;
alter table horsegpt.wiki_dirty force row level security;
revoke all on horsegpt.wiki_dirty from public, anon, authenticated;

-- "from our data" changes (+1 / -1 per producer fact), summed by the refresh. Insert-only, so two writers never wait on one row.
create table if not exists horsegpt.wiki_stats_delta (
  id bigint generated always as identity primary key,
  from_our_data int not null
);
alter table horsegpt.wiki_stats_delta enable row level security;
alter table horsegpt.wiki_stats_delta force row level security;
revoke all on horsegpt.wiki_stats_delta from public, anon, authenticated;

-- every indexed subject (horses + people + events + the few organization/rule/other ones), for the All tab total
alter table horsegpt.wiki_stats_cache add column if not exists subjects bigint;

create index if not exists known_facts_wiki_key_idx on horsegpt.known_facts
  (horsegpt.wiki_kind_group(subject_kind), horsegpt.wiki_subject_key(subject_ref)) where status <> 'retired';

create or replace function horsegpt._wiki_mark_dirty()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare v_d int := 0;
begin
  if tg_op in ('INSERT', 'UPDATE') then
    insert into horsegpt.wiki_dirty (sk, sref)
      select distinct horsegpt.wiki_kind_group(n.subject_kind), horsegpt.wiki_subject_key(n.subject_ref)
        from wiki_new n where horsegpt.wiki_subject_key(n.subject_ref) <> ''
    on conflict do nothing;
    select v_d + count(*) into v_d from wiki_new n where n.status <> 'retired' and n.created_via = 'producer';
  end if;
  if tg_op in ('DELETE', 'UPDATE') then
    insert into horsegpt.wiki_dirty (sk, sref)
      select distinct horsegpt.wiki_kind_group(o.subject_kind), horsegpt.wiki_subject_key(o.subject_ref)
        from wiki_old o where horsegpt.wiki_subject_key(o.subject_ref) <> ''
    on conflict do nothing;
    select v_d - count(*) into v_d from wiki_old o where o.status <> 'retired' and o.created_via = 'producer';
  end if;
  if v_d <> 0 then insert into horsegpt.wiki_stats_delta (from_our_data) values (v_d); end if;
  return null;
end $function$;
revoke all on function horsegpt._wiki_mark_dirty() from public, anon, authenticated;

drop trigger if exists known_facts_wiki_dirty_ins on horsegpt.known_facts;
drop trigger if exists known_facts_wiki_dirty_upd on horsegpt.known_facts;
drop trigger if exists known_facts_wiki_dirty_del on horsegpt.known_facts;
create trigger known_facts_wiki_dirty_ins after insert on horsegpt.known_facts
  referencing new table as wiki_new for each statement execute function horsegpt._wiki_mark_dirty();
create trigger known_facts_wiki_dirty_upd after update on horsegpt.known_facts
  referencing old table as wiki_old new table as wiki_new for each statement execute function horsegpt._wiki_mark_dirty();
create trigger known_facts_wiki_dirty_del after delete on horsegpt.known_facts
  referencing old table as wiki_old for each statement execute function horsegpt._wiki_mark_dirty();

drop function if exists horsegpt.wiki_index_refresh();
create or replace function horsegpt.wiki_index_refresh(p_full boolean default false)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare v_ours bigint;
begin
  if (select auth.uid()) is not null and not horsegpt.is_admin() then raise exception 'Server only' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('horsegpt.wiki_index_refresh'));
  drop table if exists pg_temp.wsi_new, pg_temp.wd, pg_temp.wo;  -- a second call in one transaction
  if not p_full and not exists (select 1 from horsegpt.wiki_stats_cache where id = 1 and subjects is not null) then p_full := true; end if;

  if p_full then
    -- claim the marks first: anything that changes after this is marked again and picked up next time
    delete from horsegpt.wiki_dirty;
    delete from horsegpt.wiki_stats_delta;
    create temp table wsi_new on commit drop as
      select horsegpt.wiki_kind_group(k.subject_kind) sk, horsegpt.wiki_subject_key(k.subject_ref) sref,
             min(k.subject_ref) ref, min(k.subject_kind) kind, count(*)::int n, count(distinct k.field)::int nf,
             count(*) filter (where k.status = 'disputed')::int nd, max(k.last_confirmed_at) lc,
             (array_agg(distinct k.field))[1:4] sf
        from horsegpt.known_facts k
       where k.status <> 'retired' and horsegpt.wiki_subject_key(k.subject_ref) <> ''
       group by 1, 2;
    delete from horsegpt.wiki_subject_index i where not exists (select 1 from wsi_new w where w.sk = i.sk and w.sref = i.sref);
    insert into horsegpt.wiki_subject_index as i (sk, sref, ref, kind, n, nf, nd, lc, sf)
      select sk, sref, ref, kind, n, nf, nd, lc, sf from wsi_new
    on conflict (sk, sref) do update set ref = excluded.ref, kind = excluded.kind, n = excluded.n, nf = excluded.nf,
      nd = excluded.nd, lc = excluded.lc, sf = excluded.sf
      where (i.ref, i.kind, i.n, i.nf, i.nd, i.lc, i.sf) is distinct from (excluded.ref, excluded.kind, excluded.n, excluded.nf, excluded.nd, excluded.lc, excluded.sf);
    insert into horsegpt.wiki_stats_cache as c (id, facts, horses, people, events, from_our_data, refreshed_at, subjects)
    select 1, (select coalesce(sum(n), 0) from wsi_new),
           (select count(*) from wsi_new where sk = 'horse'), (select count(*) from wsi_new where sk = 'person'),
           (select count(*) from wsi_new where sk = 'event'),
           (select count(*) from horsegpt.known_facts k where k.status <> 'retired' and k.created_via = 'producer'), now(),
           (select count(*) from wsi_new)
    on conflict (id) do update set facts = excluded.facts, horses = excluded.horses, people = excluded.people,
      events = excluded.events, from_our_data = excluded.from_our_data, refreshed_at = excluded.refreshed_at,
      subjects = excluded.subjects;
    return;
  end if;

  -- only the subjects whose facts changed since the last run
  with x as (delete from horsegpt.wiki_stats_delta returning from_our_data) select coalesce(sum(from_our_data), 0) into v_ours from x;
  create temp table wd on commit drop as
    with x as (delete from horsegpt.wiki_dirty returning sk, sref) select distinct sk, sref from x;
  if not exists (select 1 from wd) and v_ours = 0 then return; end if;

  create temp table wo on commit drop as
    select i.sk, i.n from horsegpt.wiki_subject_index i join wd on wd.sk = i.sk and wd.sref = i.sref;
  create temp table wsi_new on commit drop as
    select horsegpt.wiki_kind_group(k.subject_kind) sk, horsegpt.wiki_subject_key(k.subject_ref) sref,
           min(k.subject_ref) ref, min(k.subject_kind) kind, count(*)::int n, count(distinct k.field)::int nf,
           count(*) filter (where k.status = 'disputed')::int nd, max(k.last_confirmed_at) lc,
           (array_agg(distinct k.field))[1:4] sf
      from horsegpt.known_facts k
      join wd on wd.sk = horsegpt.wiki_kind_group(k.subject_kind) and wd.sref = horsegpt.wiki_subject_key(k.subject_ref)
     where k.status <> 'retired'
     group by 1, 2;
  delete from horsegpt.wiki_subject_index i using wd
   where i.sk = wd.sk and i.sref = wd.sref and not exists (select 1 from wsi_new w where w.sk = i.sk and w.sref = i.sref);
  insert into horsegpt.wiki_subject_index as i (sk, sref, ref, kind, n, nf, nd, lc, sf)
    select sk, sref, ref, kind, n, nf, nd, lc, sf from wsi_new
  on conflict (sk, sref) do update set ref = excluded.ref, kind = excluded.kind, n = excluded.n, nf = excluded.nf,
    nd = excluded.nd, lc = excluded.lc, sf = excluded.sf
    where (i.ref, i.kind, i.n, i.nf, i.nd, i.lc, i.sf) is distinct from (excluded.ref, excluded.kind, excluded.n, excluded.nf, excluded.nd, excluded.lc, excluded.sf);
  update horsegpt.wiki_stats_cache c set
    facts = c.facts + (select coalesce(sum(n), 0) from wsi_new) - (select coalesce(sum(n), 0) from wo),
    horses = c.horses + (select count(*) from wsi_new where sk = 'horse') - (select count(*) from wo where sk = 'horse'),
    people = c.people + (select count(*) from wsi_new where sk = 'person') - (select count(*) from wo where sk = 'person'),
    events = c.events + (select count(*) from wsi_new where sk = 'event') - (select count(*) from wo where sk = 'event'),
    subjects = c.subjects + (select count(*) from wsi_new) - (select count(*) from wo),
    from_our_data = c.from_our_data + v_ours,
    refreshed_at = now()
   where c.id = 1;
end $function$;
revoke all on function horsegpt.wiki_index_refresh(boolean) from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.unschedule(jobid) from cron.job where jobname in ('horsegpt-wiki-index-refresh', 'horsegpt-wiki-index-full');
    perform cron.schedule('horsegpt-wiki-index-refresh', '*/10 * * * *', 'select horsegpt.wiki_index_refresh()');
    perform cron.schedule('horsegpt-wiki-index-full', '40 9 * * *', 'select horsegpt.wiki_index_refresh(true)');
  end if;
end $$;

-- ---------- 1. wiki list total from the cache ----------
create or replace function horsegpt.wiki_subjects(p_kind text default null, p_q text default null, p_limit integer default 40, p_offset integer default 0)
returns table(subject_kind text, subject_ref text, facts integer, fields integer, disputed integer, last_checked timestamp with time zone, sample_fields text[], total bigint)
language plpgsql
stable security definer
set search_path to ''
as $function$
#variable_conflict use_column
declare v_q text := nullif(btrim(regexp_replace(coalesce(p_q, ''), '[%_\\]', ' ', 'g')), '');
        v_lim int := least(greatest(coalesce(p_limit, 40), 1), 100);
        v_off int := greatest(coalesce(p_offset, 0), 0);
        v_admin boolean := horsegpt.is_admin();
        v_total bigint;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_kind is not null and p_kind not in ('horse', 'person', 'event') then
    raise exception 'HG_BAD_KIND: horse, person or event' using errcode = '22023';
  end if;
  if v_q is null then
    select case p_kind when 'horse' then c.horses when 'person' then c.people when 'event' then c.events
                       else c.subjects end
      into v_total from horsegpt.wiki_stats_cache c where c.id = 1;
    if v_total is null then
      select count(*) into v_total from horsegpt.wiki_subject_index i where p_kind is null or i.sk = p_kind;
    end if;
    return query
    select i.sk, i.ref, i.n, i.nf, i.nd, i.lc, i.sf, v_total
      from horsegpt.wiki_subject_index i
     where (p_kind is null or i.sk = p_kind)
       and (v_admin or horsegpt.known_fact_visible('official', i.kind, i.ref, null, null, null))
     order by i.lc desc nulls last, i.ref
     limit v_lim offset v_off;
  else
    return query
    with hits as (
      select i.* from horsegpt.wiki_subject_index i
       where (p_kind is null or i.sk = p_kind) and i.ref ilike '%' || v_q || '%'
      union
      select i.* from horsegpt.wiki_subject_index i
       where (p_kind is null or i.sk = p_kind)
         and (i.sk, i.sref) in (select horsegpt.wiki_kind_group(k.subject_kind), horsegpt.wiki_subject_key(k.subject_ref)
                                  from horsegpt.known_facts k
                                 where k.status <> 'retired' and k.value ilike '%' || v_q || '%' limit 5000)
    ), pg as (
      -- order and page first, then the visibility check on the page only (a hidden subject makes a page one shorter)
      select h.*, count(*) over () tot from hits h
       order by (h.sref = horsegpt.wiki_subject_key(v_q)) desc, h.lc desc nulls last, h.ref
       limit v_lim offset v_off
    )
    select v.sk, v.ref, v.n, v.nf, v.nd, v.lc, v.sf, v.tot
      from pg v
     where v_admin or horsegpt.known_fact_visible('official', v.kind, v.ref, null, null, null)
     order by (v.sref = horsegpt.wiki_subject_key(v_q)) desc, v.lc desc nulls last, v.ref;
  end if;
end $function$;

-- ---------- 3. my_entries from the member's own entries ----------
create or replace function horsegpt.my_entries()
returns table(entry_id uuid, event_id uuid, event_name text, starts_on date, class_id uuid, class_name text, horse_name text, rider_name text, status text, fee_cents bigint, back_number text, draw_position integer, ride_at timestamp with time zone, entries_close_at timestamp with time zone, payment_link text)
language sql
stable security definer
set search_path to ''
as $function$
  with me as (select (select auth.uid()) uid),
  mine as (
    select en.* from horsegpt.entries en, me where en.entrant_id = me.uid
    union
    select en.* from horsegpt.entries en, me
     where en.rider_profile_id in (select p.id from horsegpt.profiles p where p.owner_id = me.uid)
  )
  select en.id, e.id, e.name, e.starts_on, c.id, c.name,
         coalesce(en.horse_name, (select a.name from horsegpt.animals a where a.id = en.animal_id)),
         coalesce(en.rider_name, (select p.name from horsegpt.profiles p where p.id = en.rider_profile_id)),
         en.status, en.fee_cents, en.back_number, en.draw_position, en.ride_at, e.entries_close_at, e.payment_link
  from mine en join horsegpt.events e on e.id = en.event_id join horsegpt.classes c on c.id = en.class_id, me
  where me.uid is not null
    and (e.owner_id = me.uid or horsegpt.can_view_event(e.id))   -- what row security on events showed before
    and horsegpt.can_view_event(c.event_id)                       -- and on classes
  order by e.starts_on, c.sort, en.draw_position nulls last;
$function$;
revoke all on function horsegpt.my_entries() from public, anon;
grant execute on function horsegpt.my_entries() to authenticated, service_role;

-- ---------- 4. calendar change stamp ----------
create sequence if not exists horsegpt.calendar_change_seq;
revoke all on sequence horsegpt.calendar_change_seq from public, anon, authenticated;

create or replace function horsegpt._calendar_bump()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  perform nextval('horsegpt.calendar_change_seq');
  return null;
end $function$;
revoke all on function horsegpt._calendar_bump() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['calendar_events', 'calendar_occurrences', 'calendar_event_animals', 'barn_horses'] loop
    if to_regclass('horsegpt.' || t) is not null then
      execute format('drop trigger if exists %I on horsegpt.%I', t || '_cal_bump', t);
      execute format('create trigger %I after insert or update or delete on horsegpt.%I for each statement execute function horsegpt._calendar_bump()', t || '_cal_bump', t);
    end if;
  end loop;
end $$;

create or replace function horsegpt.calendar_stamp()
returns bigint
language sql
stable security definer
set search_path to ''
as $function$
  select case when is_called then last_value else 0 end from horsegpt.calendar_change_seq;  -- the first change moves 0 -> 1
$function$;
revoke all on function horsegpt.calendar_stamp() from public, anon;
grant execute on function horsegpt.calendar_stamp() to authenticated, service_role;
