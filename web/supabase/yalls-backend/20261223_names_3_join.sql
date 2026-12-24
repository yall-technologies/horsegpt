-- Name cleanup, part 3: join proven pairs, take joins back, split joint names, find placeholder horses.
-- A page only joins a hub it has direct proof with, and nobody joins through a third page (no chains). Every member is checked against the
-- others in its group. A pair marked different is never joined again. Money and results are never added together.

create or replace function horsegpt_read.names_clash(a text, b text) returns boolean language sql stable set search_path to '' as $f$
  select exists (select 1 from horsegpt_read.ent_maybe_same m where m.kind = 'person' and m.slug_a = least(a, b) and m.slug_b = greatest(a, b) and m.status = 'different')
    or exists (select 1 from horsegpt_read.ent_person x, horsegpt_read.ent_person y where x.slug = a and y.slug = b
         and not exists (select 1 from horsegpt_read.ent_maybe_same m where m.kind = 'person' and m.slug_a = least(a, b) and m.slug_b = greatest(a, b) and m.status = 'same')
         and (horsegpt_read.names_suffix(x.name_norm) <> horsegpt_read.names_suffix(y.name_norm)
           or (horsegpt_read.names_middle_clash(x.name_norm, y.name_norm) and split_part(x.name_norm, ' ', 1) = split_part(y.name_norm, ' ', 1)
               and regexp_replace(x.name_norm, '^.* ', '') = regexp_replace(y.name_norm, '^.* ', '')))) $f$;

create or replace function horsegpt_read.names_join(p_run uuid) returns jsonb language plpgsql security definer set search_path to '' as $f$
declare hub record; mem record; grp text[]; v_main text; had int; lost int; made int := 0; stop_pct numeric := horsegpt_read.names_setting('names_drop_stop_pct');
begin
  create temp table nj_edge on commit drop as
  select x.slug_a a, x.slug_b b, x.horses, x.checks from horsegpt_read.ent_pair_proof x where x.proven
  union all select x.slug_b, x.slug_a, x.horses, x.checks from horsegpt_read.ent_pair_proof x where x.proven;
  create index on nj_edge (a);
  create temp table nj_node on commit drop as
  select e.a slug, count(*) links, max(p.results) results, bool_or(p.sources ? 'prca') has_id
  from nj_edge e join horsegpt_read.ent_person p on p.slug = e.a group by e.a;
  -- the page whose first word is used more as a first name than as a last name is the right way round
  create temp table nj_first on commit drop as
  select split_part(b.name_norm, ' ', 1) w, count(*) n from horsegpt_read.ent_person b where b.sources ? 'prca' or b.sources ? 'barrel' group by 1;
  create unique index on nj_first (w);
  create temp table nj_plan (slug text primary key, main_slug text, hub_slug text, horses int, checks int) on commit drop;
  create temp table nj_done (slug text primary key) on commit drop;

  for hub in select n.slug from nj_node n order by n.links desc, n.has_id desc, n.results desc, n.slug loop
    continue when exists (select 1 from nj_done d where d.slug = hub.slug);
    grp := array[hub.slug];
    for mem in select e.b slug from nj_edge e join nj_node n on n.slug = e.b where e.a = hub.slug
               and not exists (select 1 from nj_done d where d.slug = e.b) order by e.checks + e.horses desc, n.results desc, e.b loop
      if not exists (select 1 from unnest(grp) g where horsegpt_read.names_clash(g, mem.slug)) then grp := grp || mem.slug; end if;
    end loop;
    if array_length(grp, 1) < 2 then continue; end if;
    select p.slug into v_main from horsegpt_read.ent_person p
      left join nj_first f1 on f1.w = split_part(p.name_norm, ' ', 1) left join nj_first f2 on f2.w = regexp_replace(p.name_norm, '^.* ', '')
      where p.slug = any (grp)
      order by (p.name !~ ',' and coalesce(f1.n, 0) >= coalesce(f2.n, 0)) desc, p.results desc, length(p.name_norm), p.slug limit 1;
    insert into nj_plan select g, v_main, hub.slug, coalesce(e.horses, h.horses, 0), coalesce(e.checks, h.checks, 0) from unnest(grp) g
      left join nj_edge e on e.a = hub.slug and e.b = g left join nj_edge h on h.a = hub.slug and h.b = v_main and g = hub.slug where g <> v_main;
    insert into nj_done select unnest(grp);
  end loop;

  select count(*), count(*) filter (where not exists (select 1 from nj_plan p where p.slug = j.slug)) into had, lost
    from horsegpt_read.ent_join j where j.status = 'joined';
  if had > 0 and lost * 100 > had * stop_pct then
    insert into horsegpt_read.ent_join_log (run_id, action, actor, note)
      values (p_run, 'stopped', 'nightly', format('would take back %s of %s joins; nothing changed', lost, had));
    drop table nj_edge, nj_node, nj_first, nj_plan, nj_done;
    return jsonb_build_object('stopped', true, 'would_drop', lost, 'joined', had);
  end if;

  with gone as (
    update horsegpt_read.ent_join j set status = 'dropped', changed_by = 'nightly', changed_at = now()
    where j.status = 'joined' and not exists (select 1 from nj_plan p where p.slug = j.slug) returning j.*)
  insert into horsegpt_read.ent_join_log (run_id, action, slug, main_slug, actor, before)
    select p_run, 'dropped', g.slug, g.main_slug, 'nightly', to_jsonb(g) from gone g;

  create temp table nj_new on commit drop as
  select p.slug, x.name, p.main_slug, p.hub_slug, p.horses, p.checks, to_jsonb(j) was,
    coalesce((select m.reason from horsegpt_read.ent_maybe_same m where m.kind = 'person' and p.slug <> p.hub_slug
                and m.slug_a = least(p.slug, p.hub_slug) and m.slug_b = greatest(p.slug, p.hub_slug)),
             (select m.reason from horsegpt_read.ent_maybe_same m where m.kind = 'person'
                and m.slug_a = least(p.slug, p.main_slug) and m.slug_b = greatest(p.slug, p.main_slug)), 'Proven through the same records') reason,
    (select extract(year from min(l.first_date))::int from horsegpt_read.ent_horse_person l where l.person_slug = p.slug) y1,
    (select extract(year from max(l.last_date))::int from horsegpt_read.ent_horse_person l where l.person_slug = p.slug) y2
  from nj_plan p join horsegpt_read.ent_person x on x.slug = p.slug left join horsegpt_read.ent_join j on j.slug = p.slug
  where j.slug is null or j.status <> 'joined' or j.main_slug <> p.main_slug or j.hub_slug <> p.hub_slug;
  insert into horsegpt_read.ent_join as j (slug, name, main_slug, hub_slug, reason, horses, checks, first_year, last_year)
    select n.slug, n.name, n.main_slug, n.hub_slug, n.reason, n.horses, n.checks, n.y1, n.y2 from nj_new n
  on conflict (slug) do update set name = excluded.name, main_slug = excluded.main_slug, hub_slug = excluded.hub_slug, reason = excluded.reason,
    horses = excluded.horses, checks = excluded.checks, first_year = excluded.first_year, last_year = excluded.last_year,
    status = 'joined', changed_by = 'nightly', changed_at = now();
  get diagnostics made = row_count;
  insert into horsegpt_read.ent_join_log (run_id, action, slug, main_slug, actor, before, after)
    select p_run, 'joined', n.slug, n.main_slug, 'nightly', n.was, to_jsonb(j) from nj_new n join horsegpt_read.ent_join j on j.slug = n.slug;
  drop table nj_edge, nj_node, nj_first, nj_plan, nj_done, nj_new;
  return jsonb_build_object('stopped', false, 'changed', made, 'dropped', lost, 'joined', (select count(*) from horsegpt_read.ent_join j where j.status = 'joined'));
end $f$;

-- Take one page out of its group and remember it: every pair between it and the rest of the group is marked different.
create or replace function horsegpt_read.names_undo(p_slug text, p_actor text, p_note text) returns boolean language plpgsql security definer set search_path to '' as $f$
declare j horsegpt_read.ent_join; k record;
begin
  select * into j from horsegpt_read.ent_join x where x.slug = p_slug and x.status = 'joined' for update;
  if not found then return false; end if;
  for k in select j.main_slug s union select x.slug from horsegpt_read.ent_join x where x.main_slug = j.main_slug and x.status = 'joined' and x.slug <> p_slug loop
    insert into horsegpt_read.ent_maybe_same (kind, slug_a, slug_b, reason, score, status, decided_by, decided_at, note)
      values ('person', least(p_slug, k.s), greatest(p_slug, k.s), j.reason, 0.5, 'different', p_actor, now(), p_note)
    on conflict (kind, slug_a, slug_b) do update set status = 'different', decided_by = excluded.decided_by, decided_at = now(), note = excluded.note;
  end loop;
  update horsegpt_read.ent_join x set status = 'undone', changed_by = p_actor, changed_at = now() where x.slug = p_slug;
  insert into horsegpt_read.ent_join_log (action, slug, main_slug, actor, before, note) values ('undone', p_slug, j.main_slug, p_actor, to_jsonb(j), p_note);
  return true;
end $f$;

create or replace function horsegpt_read.names_split() returns int language plpgsql security definer set search_path to '' as $f$
declare cnt int; biz text := '\m(' || horsegpt_read.names_words('business') || ')\M';
begin
  create temp table ns_j on commit drop as
  select p.slug, regexp_replace(p.name, '\s+(and/or|and|or)\s+|\s*[/&+]\s*', '&', 'gi') t from horsegpt_read.ent_person p
  where horsegpt_read.names_joint(p.name) and p.name_norm !~ biz;
  create temp table ns_p on commit drop as
  -- "Example, Ann & Bo": one last name first
  select j.slug, horsegpt_read.ent_norm(f || ' ' || split_part(j.t, ',', 1)) n from ns_j j, unnest(string_to_array(split_part(j.t, ',', 2), '&')) f
    where j.t ~ '^[^,&]+,[^,]+&[^,]+$'
  union
  -- "Ann & Bo Example": the first names borrow the last word; "Ann Example & Bo Sample": each part is whole
  select j.slug, horsegpt_read.ent_norm(case when btrim(f) ~ '\s' then f else f || ' ' || regexp_replace(btrim(j.t), '^.*[\s&]', '') end)
    from ns_j j, unnest(string_to_array(j.t, '&')) f where j.t !~ ',' and j.t ~ '&'
  union
  select j.slug, horsegpt_read.ent_norm(f) from ns_j j, unnest(string_to_array(j.t, ',')) f where j.t !~ '&' and j.t ~ '^[^, ]+ [^,]+,\s*[^, ]+ [^,]+$';
  delete from ns_p where n is null or n !~ '^\S{2,} (\S+ )*\S{2,}$';
  create temp table ns_hit on commit drop as
  select s.slug, min(p.slug) part from ns_p s join horsegpt_read.ent_person p on p.name_norm = s.n and p.slug <> s.slug
    and not exists (select 1 from horsegpt_read.ent_join j where j.slug = p.slug and j.status = 'joined') group by s.slug, s.n having count(*) = 1;
  delete from horsegpt_read.ent_part x where not exists (select 1 from ns_hit h where h.slug = x.joint_slug and h.part = x.part_slug);
  insert into horsegpt_read.ent_part (joint_slug, part_slug, part_name, same_horse)
  select distinct h.slug, h.part, p.name, exists (select 1 from horsegpt_read.ent_horse_person a join horsegpt_read.ent_horse_person b on b.horse_slug = a.horse_slug
      where a.person_slug = h.slug and b.person_slug = h.part) from ns_hit h join horsegpt_read.ent_person p on p.slug = h.part
  on conflict (joint_slug, part_slug) do update set part_name = excluded.part_name, same_horse = excluded.same_horse;
  get diagnostics cnt = row_count;
  drop table ns_j, ns_p, ns_hit;
  return cnt;
end $f$;

-- "Horse 1" is not a horse. A name counts only when no source lists a sire for it. Turning is_on off on one row brings that name back.
create or replace function horsegpt_read.names_placeholders() returns int language plpgsql security definer set search_path to '' as $f$
declare n int; pat text := '^(' || horsegpt_read.names_words('placeholder_horse') || ')$';
begin
  insert into horsegpt_read.ent_placeholder (name_norm, slugs, runs)
  select q.nn, coalesce((select array_agg(e.slug order by e.slug) from horsegpt_read.ent_horse e where e.name_norm = q.nn and e.sire_name is null
      and e.offspring = 0 and not (e.sources ?| array['equine', 'allbreed', 'roping'])), '{}'), q.runs
  from (select horsegpt_read.ent_norm(b.horse_key) nn, sum(coalesce(b.results, 0))::int runs, bool_or(nullif(btrim(b.sire), '') is not null) sired
        from barrel_db.horses b where length(b.horse_key) <= 16 group by 1) q
  where q.nn ~ pat and not q.sired
  on conflict (name_norm) do update set slugs = excluded.slugs, runs = excluded.runs;
  get diagnostics n = row_count;
  delete from horsegpt_read.ent_placeholder p where p.name_norm !~ pat and p.is_on and p.note is null;
  return n;
end $f$;
create or replace function horsegpt_read.names_no_horse(p_key text) returns boolean language sql stable set search_path to '' as $f$
  select case when p_key is null or length(p_key) > 16 then false
    else exists (select 1 from horsegpt_read.ent_placeholder p where p.is_on and p.name_norm = horsegpt_read.ent_norm(p_key)) end $f$;
revoke all on function horsegpt_read.names_join(uuid), horsegpt_read.names_undo(text, text, text), horsegpt_read.names_split(),
  horsegpt_read.names_placeholders() from public, anon, authenticated;
