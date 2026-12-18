-- Horse wiki at scale (Dec 16): known_facts went from ~540 to ~1M rows (bulk fill from our results database,
-- scripts MacBook ~/equine_load/wiki_fill). The /wiki list and counts grouped every fact on each page view and ran
-- known_fact_visible() per fact: 30 s at 150k facts. Now:
--   * horsegpt.wiki_subject_index = one row per wiki subject (refreshed every 10 min by pg_cron + on demand),
--   * horsegpt.wiki_stats_cache  = the /wiki counts,
--   * wiki_subjects() reads the index and runs the visibility check only on the subjects it returns,
--   * value search uses a trigram index on known_facts.value.
-- Same function signatures, so the app code does not change. Trust rules unchanged (facts themselves untouched).
-- Counts on /wiki may lag new facts by up to 10 minutes; a subject page (wiki_subject) is always live.
-- UNDO: select cron.unschedule('horsegpt-wiki-index-refresh'); drop table horsegpt.wiki_subject_index, horsegpt.wiki_stats_cache;
--       drop function horsegpt.wiki_index_refresh(); drop index horsegpt.known_facts_value_trgm;
--       then re-create wiki_subjects / wiki_stats from 20261217100000_horsegpt_horse_wiki_browse.sql.

create extension if not exists pg_trgm with schema extensions;

create table if not exists horsegpt.wiki_subject_index (
  sk text not null,               -- horse | person | event | other kinds (wiki_kind_group)
  sref text not null,             -- wiki_subject_key(subject_ref)
  ref text not null,              -- display name (min subject_ref)
  kind text not null,             -- one real subject_kind for the visibility check
  n int not null, nf int not null, nd int not null,
  lc timestamptz, sf text[],
  primary key (sk, sref)
);
alter table horsegpt.wiki_subject_index enable row level security;
alter table horsegpt.wiki_subject_index force row level security;
revoke all on horsegpt.wiki_subject_index from anon, authenticated;
create index if not exists wiki_subject_index_order on horsegpt.wiki_subject_index (lc desc nulls last, ref);
create index if not exists wiki_subject_index_sk_order on horsegpt.wiki_subject_index (sk, lc desc nulls last, ref);
create index if not exists wiki_subject_index_ref_trgm on horsegpt.wiki_subject_index using gin (ref extensions.gin_trgm_ops);
create index if not exists known_facts_value_trgm on horsegpt.known_facts using gin (value extensions.gin_trgm_ops) where status <> 'retired';

create table if not exists horsegpt.wiki_stats_cache (
  id int primary key default 1 check (id = 1),
  facts bigint not null default 0, horses bigint not null default 0, people bigint not null default 0,
  events bigint not null default 0, from_our_data bigint not null default 0, refreshed_at timestamptz
);
alter table horsegpt.wiki_stats_cache enable row level security;
alter table horsegpt.wiki_stats_cache force row level security;
revoke all on horsegpt.wiki_stats_cache from anon, authenticated;

create or replace function horsegpt.wiki_index_refresh()
returns void language plpgsql security definer set search_path to '' as $$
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
end $$;
revoke all on function horsegpt.wiki_index_refresh() from public, anon, authenticated;

create or replace function horsegpt.wiki_stats()
returns table(facts bigint, horses bigint, people bigint, events bigint, from_our_data bigint, open_reviews bigint)
language plpgsql stable security definer set search_path to '' as $$
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  return query
  select c.facts, c.horses, c.people, c.events, c.from_our_data,
         (select count(*) from horsegpt.fact_disputes d where d.status = 'open')
    from horsegpt.wiki_stats_cache c where c.id = 1;
end $$;

create or replace function horsegpt.wiki_subjects(p_kind text default null, p_q text default null, p_limit integer default 40, p_offset integer default 0)
returns table(subject_kind text, subject_ref text, facts integer, fields integer, disputed integer, last_checked timestamptz, sample_fields text[], total bigint)
language plpgsql stable security definer set search_path to '' as $$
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
end $$;

revoke all on function horsegpt.wiki_stats() from public, anon;
revoke all on function horsegpt.wiki_subjects(text, text, integer, integer) from public, anon;
grant execute on function horsegpt.wiki_stats() to authenticated;
grant execute on function horsegpt.wiki_subjects(text, text, integer, integer) to authenticated;

select horsegpt.wiki_index_refresh();
-- Guarded like the other cron jobs: the CI test database has no pg_cron.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('horsegpt-wiki-index-refresh', '*/10 * * * *', 'select horsegpt.wiki_index_refresh()');
  end if;
end $$;
