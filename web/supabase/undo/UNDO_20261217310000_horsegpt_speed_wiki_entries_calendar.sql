-- UNDO for 20261217310000_horsegpt_speed_wiki_entries_calendar (old bodies copied from live HorseGPT APP 2026-12-16T11:22:25Z)
do $$ begin perform cron.unschedule(jobid) from cron.job where jobname in ('horsegpt-wiki-index-refresh','horsegpt-wiki-index-full'); end $$;
drop trigger if exists known_facts_wiki_dirty_ins on horsegpt.known_facts;
drop trigger if exists known_facts_wiki_dirty_upd on horsegpt.known_facts;
drop trigger if exists known_facts_wiki_dirty_del on horsegpt.known_facts;
drop function if exists horsegpt._wiki_mark_dirty();
drop function if exists horsegpt.wiki_index_refresh(boolean);
drop table if exists horsegpt.wiki_dirty, horsegpt.wiki_stats_delta;
drop index if exists horsegpt.known_facts_wiki_key_idx;
drop trigger if exists calendar_events_cal_bump on horsegpt.calendar_events;
drop trigger if exists calendar_occurrences_cal_bump on horsegpt.calendar_occurrences;
drop trigger if exists calendar_event_animals_cal_bump on horsegpt.calendar_event_animals;
drop trigger if exists barn_horses_cal_bump on horsegpt.barn_horses;
drop function if exists horsegpt._calendar_bump(), horsegpt.calendar_stamp();
drop sequence if exists horsegpt.calendar_change_seq;
CREATE OR REPLACE FUNCTION horsegpt.my_entries()
 RETURNS TABLE(entry_id uuid, event_id uuid, event_name text, starts_on date, class_id uuid, class_name text, horse_name text, rider_name text, status text, fee_cents bigint, back_number text, draw_position integer, ride_at timestamp with time zone, entries_close_at timestamp with time zone, payment_link text)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select en.id, e.id, e.name, e.starts_on, c.id, c.name,
         coalesce(en.horse_name, (select a.name from horsegpt.animals a where a.id = en.animal_id)),
         coalesce(en.rider_name, (select p.name from horsegpt.profiles p where p.id = en.rider_profile_id)),
         en.status, en.fee_cents, en.back_number, en.draw_position, en.ride_at, e.entries_close_at, e.payment_link
  from horsegpt.entries en join horsegpt.events e on e.id = en.event_id join horsegpt.classes c on c.id = en.class_id
  where en.entrant_id = (select auth.uid()) or (en.rider_profile_id is not null and horsegpt.owns_profile(en.rider_profile_id))
  order by e.starts_on, c.sort, en.draw_position nulls last;
$function$
;
CREATE OR REPLACE FUNCTION horsegpt.wiki_index_refresh()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if (select auth.uid()) is not null and not horsegpt.is_admin() then raise exception 'Server only' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('horsegpt.wiki_index_refresh'));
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
  insert into horsegpt.wiki_stats_cache as c (id, facts, horses, people, events, from_our_data, refreshed_at)
  select 1, (select coalesce(sum(n), 0) from wsi_new),
         (select count(*) from wsi_new where sk = 'horse'), (select count(*) from wsi_new where sk = 'person'),
         (select count(*) from wsi_new where sk = 'event'),
         (select count(*) from horsegpt.known_facts k where k.status <> 'retired' and k.created_via = 'producer'), now()
  on conflict (id) do update set facts = excluded.facts, horses = excluded.horses, people = excluded.people,
    events = excluded.events, from_our_data = excluded.from_our_data, refreshed_at = excluded.refreshed_at;
end $function$
;
CREATE OR REPLACE FUNCTION horsegpt.wiki_subjects(p_kind text DEFAULT NULL::text, p_q text DEFAULT NULL::text, p_limit integer DEFAULT 40, p_offset integer DEFAULT 0)
 RETURNS TABLE(subject_kind text, subject_ref text, facts integer, fields integer, disputed integer, last_checked timestamp with time zone, sample_fields text[], total bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    select count(*) into v_total from horsegpt.wiki_subject_index i where p_kind is null or i.sk = p_kind;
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
end $function$
;
revoke all on function horsegpt.wiki_index_refresh() from public, anon, authenticated;
revoke all on function horsegpt.my_entries() from public, anon; grant execute on function horsegpt.my_entries() to authenticated, service_role;
select cron.schedule('horsegpt-wiki-index-refresh', '*/10 * * * *', 'select horsegpt.wiki_index_refresh()');
