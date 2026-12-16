-- Speed (Dec 16 load test, after 20261217310000): wiki_subjects still spent ~200 ms a call under load running the
-- per-row visibility check (known_fact_visible = is_member + up to 9 suppression lookups per row). When no names are
-- hidden (suppressions has none of the kinds it checks) that check can only say yes, so it is skipped. Same answers.
-- UNDO: re-run the wiki_subjects block of 20261217310000_horsegpt_speed_wiki_entries_calendar.sql.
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
        -- no hidden names at all (the usual case): the per-row visibility check can only say yes, so skip it
        v_supp boolean := exists (select 1 from horsegpt.suppressions s
                                   where s.target_kind in ('rider_name', 'rider_profile', 'registry_horse', 'horse_name', 'animal', 'event', 'result'));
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
       and (v_admin or not v_supp or horsegpt.known_fact_visible('official', i.kind, i.ref, null, null, null))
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
     where v_admin or not v_supp or horsegpt.known_fact_visible('official', v.kind, v.ref, null, null, null)
     order by (v.sref = horsegpt.wiki_subject_key(v_q)) desc, v.lc desc nulls last, v.ref;
  end if;
end $function$;
