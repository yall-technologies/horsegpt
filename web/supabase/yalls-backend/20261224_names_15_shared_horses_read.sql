-- The site's lookups read each horse of a shared name (file 14) as its own page. Changed in place on the live text; each edit stops
-- if its line isn't found exactly once. Same names, arguments and columns as before, so the live site needs no new release.
-- A page that was only a shared name keeps its address and lists the riders, whose own pages lead to the right horse; it can't be claimed or searched.

set local statement_timeout = 0;  -- the split and the board rebuild at the end take several minutes on the live size

create or replace view horsegpt_read.ent_horse_link as
  select l.horse_slug, l.person_slug, l.role, l.n, l.first_date, l.last_date from horsegpt_read.ent_horse_person l
  where not (l.role = 'rider' and exists (select 1 from horsegpt_read.ent_horse_shared s
      join horsegpt_read.ent_horse_part x on x.horse_key = s.horse_key and horsegpt_read.names_main(x.person_slug) = horsegpt_read.names_main(l.person_slug)
      where s.hub_slug = l.horse_slug and s.is_on))
  union all
  select x.main_slug, x.person_slug, 'rider', x.runs, x.first_date, x.last_date from horsegpt_read.ent_horse_part x where x.person_slug is not null;
revoke all on horsegpt_read.ent_horse_link from public, anon, authenticated;

-- keeps the text each function had before, so the undo puts back exactly that
create table if not exists horsegpt_read.ent_fn_edit (fn text primary key, before text not null, after_md5 text not null, row_uuid uuid not null default gen_random_uuid() unique);
alter table horsegpt_read.ent_fn_edit enable row level security;
revoke all on horsegpt_read.ent_fn_edit from public, anon, authenticated;
create or replace function horsegpt_read.names_edit(p_fn text, p_old text, p_new text) returns void language plpgsql set search_path to '' as $f$
declare d text := pg_get_functiondef(p_fn::regprocedure);
begin
  if position(p_new in d) > 0 then return; end if;
  if length(d) - length(replace(d, p_old, '')) <> length(p_old) then raise exception '% changed; edit this line by hand: %', p_fn, p_old; end if;
  execute replace(d, p_old, p_new);
  insert into horsegpt_read.ent_fn_edit as x (fn, before, after_md5) values (p_fn, d, md5(pg_get_functiondef(p_fn::regprocedure)))
  on conflict (fn) do update set after_md5 = excluded.after_md5;
end $f$;
revoke all on function horsegpt_read.names_edit(text, text, text) from public, anon, authenticated;

do $do$
declare e text[]; res text := 'public.horsegpt_results_for(text,text,text,text,integer,integer)'; ev text := 'public.horsegpt_event_results(text,text,text)';
  fnd text := 'public.horsegpt_results_find(text,text)'; sea text := 'public.horsegpt_entity_search(text,text,text,integer,integer)';
  clm text := 'public.horsegpt_entity_claim_check(text,text,text,text,text,text[])';
  live text := 'horsegpt_read.refresh_summaries_live()'; sire text := 'public.horsegpt_sire_progeny(text,text)'; ext text := 'public.horsegpt_event_extra(text,text,text)';
  part text := 'left join horsegpt_read.ent_horse_part hp on hp.horse_key = r.horse_key and hp.rider_key = r.rider_key';
begin
  foreach e slice 1 in array array[
    -- a horse's page: any rider's address of that horse opens it
    ['public.horsegpt_entity_horse(text,text)', 'where h.slug = p_slug and', 'where h.slug = horsegpt_read.names_horse_main(p_slug) and'],
    ['public.horsegpt_entity_horse_people(text,text)', 'from horsegpt_read.ent_horse_person l left join',
     'from (select v.* from horsegpt_read.ent_horse_link v where v.horse_slug = horsegpt_read.names_horse_main(p_slug)' || E'\n    union select o.horse_slug, o.person_slug, o.role, o.n, o.first_date, o.last_date from horsegpt_read.ent_horse_person o'
       || E'\n      where o.horse_slug = p_slug and exists (select 1 from horsegpt_read.ent_horse_shared s where s.hub_slug = p_slug and s.only_name)) l left join'],
    ['public.horsegpt_entity_horse_people(text,text)', 'where l.horse_slug = p_slug group by', 'where true group by'],
    ['public.horsegpt_entity_person_horses(text,text,integer)', 'from horsegpt_read.ent_horse_person l', 'from horsegpt_read.ent_horse_link l'],
    -- claims: proof is read for that one horse, and a bare shared name can't be claimed
    [clm, 'where h.slug = p_slug;', E'where h.slug = horsegpt_read.names_horse_main(p_slug)\n      and not exists (select 1 from horsegpt_read.ent_horse_shared s where s.hub_slug = h.slug and s.only_name);'],
    [clm, 'select l.role into v_role from horsegpt_read.ent_horse_person l' || E'\n     where l.horse_slug = p_slug', 'select l.role into v_role from horsegpt_read.ent_horse_link l' || E'\n     where l.horse_slug = horsegpt_read.names_horse_main(p_slug)'],
    -- search: says who rides each one
    [sea, 'and h.slug = any (x.slugs)) %s %s', 'and h.slug = any (x.slugs)) and not exists (select 1 from horsegpt_read.ent_horse_shared s where s.hub_slug = h.slug and s.only_name) %s %s'],
    [sea, 'case when h.offspring > 0 then h.offspring||'' offspring'' end) detail', 'case when h.offspring > 0 then h.offspring||'' offspring'' end,'
      || E'\n                  ''ridden by ''||(select string_agg(z.nm, '' and '' order by z.nm) from (select distinct horsegpt_read.names_show(w.name) nm from horsegpt_read.ent_horse_part hp'
      || E'\n                    join horsegpt_read.ent_person w on w.slug = horsegpt_read.names_main(hp.person_slug) where hp.main_slug = h.slug order by 1 limit 3) z)) detail'],
    -- results: every run links to its own horse; the bare shared name answers only for runs with no rider typed in
    [res, '(p_kind = ''horse'' and x.horse_key = p_ref)', '(p_kind = ''horse'' and x.horse_key = split_part(p_ref, ''~'', 1) and case when position(''~'' in p_ref) > 0 then x.rider_key = any (horsegpt_read.names_part_riders(p_ref))'
      || E'\n            else coalesce(x.rider_key, '''') = '''' or not horsegpt_read.names_shared(p_ref) end)'],
    [res, 'case when p.id is null then r.horse_key end', 'case when p.id is null then coalesce(hp.main_ref, r.horse_key) end'],
    [res, 'left join horsegpt_read.ent_event e on e.event_ref = r.ref', 'left join horsegpt_read.ent_event e on e.event_ref = r.ref' || E'\n    ' || part],
    [ev, 'case when not horsegpt_read.names_no_horse(r.horse_key) then r.horse_key end', 'case when not horsegpt_read.names_no_horse(r.horse_key) then coalesce(hp.main_ref, r.horse_key) end'],
    [ev, 'from horsegpt_read.names_event_rows(p_ref) r where true', 'from horsegpt_read.names_event_rows(p_ref) r ' || part || ' where true'],
    [fnd, 'and not horsegpt_read.names_no_horse(b.horse_key) order by b.horse_key limit 15)', 'and not horsegpt_read.names_no_horse(b.horse_key) and not horsegpt_read.names_shared(b.horse_key) order by b.horse_key limit 15)'
      || E'\n    union all\n    (select ''horse'', ''barrel'', x.main_ref, h.name, concat_ws('' · '', ''Barrel racing'', ''ridden by '' || (select horsegpt_read.names_show(w.name) from horsegpt_read.ent_person w where w.slug = x.person_slug)),'
      || E'\n            h.results, h.money, x.horse_key = q from horsegpt_read.ent_horse_part x join horsegpt_read.ent_horse h on h.slug = x.slug'
      || E'\n     where x.horse_key like q || ''%'' order by x.horse_key = q desc, h.results desc, x.slug limit 15)'],
    -- the yearly barrel horse board ranks one horse, not one name, in both versions of the rebuild (the loaders call the _live one)
    ['horsegpt_read.refresh_summaries()', E'r.horse_key, r.horse_name, r.payout\n        from barrel_db.results r', E'coalesce(hp.main_ref, r.horse_key) horse_key, r.horse_name, r.payout\n        from barrel_db.results r ' || part],
    [live, E'r.horse_key, r.horse_name, r.payout\n          from barrel_db.results r', E'coalesce(hp.main_ref, r.horse_key) horse_key, r.horse_name, r.payout\n          from barrel_db.results r ' || part],
    [live, 'and r.payout > 0 and horsegpt_read.d(r.event_date) is not null', 'and r.payout > 0 and horsegpt_read.d(r.event_date) is not null and not horsegpt_read.names_no_horse(r.horse_key)'],
    -- a sire's list of horses, and the papers shown beside each run of an event
    [sire, '''barrel''::text, r.horse_key,', '''barrel''::text, coalesce(hp.main_ref, r.horse_key),'],
    [sire, 'from barrel_db.results_money r where lower(r.sire) = q and r.horse_key is not null group by r.horse_key',
      'from barrel_db.results_money r ' || part || E'\n    where lower(r.sire) = q and r.horse_key is not null and not horsegpt_read.names_no_horse(r.horse_key) group by coalesce(hp.main_ref, r.horse_key)'],
    [ext, 'select r.horse_key, max(r.horse_reg_no)', 'select coalesce(hp.main_ref, r.horse_key) horse_key, max(r.horse_reg_no)'],
    [ext, 'from barrel_db.results r where r.source_event_id = p_ref and r.horse_key is not null', 'from barrel_db.results r ' || part || ' where r.source_event_id = p_ref and r.horse_key is not null'],
    [ext, 'group by r.horse_key limit 2000', 'group by coalesce(hp.main_ref, r.horse_key) limit 2000'],
    ['horsegpt_read.names_run()', 'o := o || jsonb_build_object(''joint_links'', horsegpt_read.names_split());', 'o := o || jsonb_build_object(''joint_links'', horsegpt_read.names_split(), ''shared_horses'', horsegpt_read.names_horses());']
  ] loop
    perform horsegpt_read.names_edit(e[1], e[2], e[3]);
  end loop;
end $do$;
create index if not exists ent_horse_part_key on horsegpt_read.ent_horse_part (horse_key text_pattern_ops);
select horsegpt_read.names_horses();
analyze horsegpt_read.ent_horse_part;
analyze horsegpt_read.ent_horse;
-- the boards on the site now link each run to its own horse
do $do$ begin
  if not horsegpt_read.refresh_summaries_live() then raise exception 'a load is rebuilding the boards right now; run this file again when it is done'; end if;
end $do$;
