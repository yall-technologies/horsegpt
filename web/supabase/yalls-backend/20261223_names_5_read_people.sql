-- Name cleanup, part 5: horse and people readers look through the joins. Same names and columns as before, so the live site keeps working.
-- A joined page answers as its main page. Counts and money are the largest single source, never a sum (sources repeat the same checks).

create or replace function horsegpt_read.names_main(p_slug text) returns text language sql stable set search_path to '' as $f$
  select coalesce((select j.main_slug from horsegpt_read.ent_join j where j.slug = p_slug and j.status = 'joined'), p_slug) $f$;
create or replace function horsegpt_read.names_group(p_slug text) returns text[] language sql stable set search_path to '' as $f$
  select array(select horsegpt_read.names_main(p_slug) union select j.slug from horsegpt_read.ent_join j
               where j.main_slug = horsegpt_read.names_main(p_slug) and j.status = 'joined') $f$;

create or replace function public.horsegpt_entity_person(p_key text, p_slug text)
returns table(slug text, name text, roles text[], city text, state text, results integer, money numeric, horses integer, sources jsonb)
language plpgsql stable security definer set search_path to '' as $f$
declare g text[] := horsegpt_read.names_group(p_slug);
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
  select m.slug, horsegpt_read.names_show(m.name),
    (select array_agg(distinct r order by r) from horsegpt_read.ent_person p, unnest(p.roles) r where p.slug = any (g)),
    coalesce(m.city, (select max(p.city) from horsegpt_read.ent_person p where p.slug = any (g) and p.state is not distinct from m.state)),
    coalesce(m.state, (select max(p.state) from horsegpt_read.ent_person p where p.slug = any (g))),
    (select max(p.results) from horsegpt_read.ent_person p where p.slug = any (g)),
    (select max(p.money) from horsegpt_read.ent_person p where p.slug = any (g)),
    case when cardinality(g) = 1 then m.horses else (select count(distinct l.horse_slug)::int from horsegpt_read.ent_horse_person l where l.person_slug = any (g)) end,
    (select coalesce(jsonb_object_agg(s.k, s.v), '{}') from (
       select e.key k, jsonb_agg(distinct x.v) v from horsegpt_read.ent_person p, jsonb_each(p.sources) e, jsonb_array_elements(e.value) x(v)
       where p.slug = any (g) and jsonb_typeof(e.value) = 'array' group by e.key) s)
  from horsegpt_read.ent_person m where m.slug = horsegpt_read.names_main(p_slug);
end $f$;

-- Other names for a page, who shares a joint name, and where a joint name leads. what: name | person | listed_with
create or replace function public.horsegpt_entity_names(p_key text, p_slug text)
returns table(what text, slug text, name text, reason text, horses integer, checks integer, first_year integer, last_year integer)
language plpgsql stable security definer set search_path to '' as $f$
declare g text[] := horsegpt_read.names_group(p_slug);
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
  select * from (
    select 'name'::text w, j.slug, j.name n, j.reason, j.horses, j.checks, j.first_year, j.last_year from horsegpt_read.ent_join j
      where j.main_slug = horsegpt_read.names_main(p_slug) and j.status = 'joined'
    union all
    select 'person', horsegpt_read.names_main(x.part_slug), horsegpt_read.names_show(p.name),
      case when x.same_horse then 'Same horse' else 'Same name' end, null, null, null, null
      from horsegpt_read.ent_part x join horsegpt_read.ent_person p on p.slug = horsegpt_read.names_main(x.part_slug) where x.joint_slug = p_slug
    union all
    select distinct 'listed_with', x.joint_slug, p.name, 'Two names listed together', null::int, null::int, null::int, null::int
      from horsegpt_read.ent_part x join horsegpt_read.ent_person p on p.slug = x.joint_slug where x.part_slug = any (g) and x.same_horse) u
  order by 1, 3 limit 100;
end $f$;

create or replace function public.horsegpt_entity_person_horses(p_key text, p_slug text, p_limit integer default 300)
returns table(role text, slug text, name text, sex text, foal_year integer, sire_name text, n integer, results integer, money numeric)
language plpgsql stable security definer set search_path to '' as $f$
declare g text[] := horsegpt_read.names_group(p_slug);
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
  select l.role, h.slug, h.name, h.sex, h.foal_year, h.sire_name, max(l.n), h.results, h.money
  from horsegpt_read.ent_horse_person l join horsegpt_read.ent_horse h on h.slug = l.horse_slug
  where l.person_slug = any (g) and not exists (select 1 from horsegpt_read.ent_placeholder p where p.is_on and p.name_norm = h.name_norm and h.slug = any (p.slugs))
  group by l.role, h.slug
  order by h.results desc, h.money desc, max(l.n) desc, h.name
  limit least(greatest(coalesce(p_limit, 300), 1), 1000);
end $f$;

create or replace function public.horsegpt_entity_horse_people(p_key text, p_slug text)
returns table(role text, slug text, name text, n integer, first_date date, last_date date)
language plpgsql stable security definer set search_path to '' as $f$
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
  select l.role, p.slug, horsegpt_read.names_show(p.name), max(l.n), min(l.first_date), max(l.last_date)
  from horsegpt_read.ent_horse_person l left join horsegpt_read.ent_join j on j.slug = l.person_slug and j.status = 'joined'
  join horsegpt_read.ent_person p on p.slug = coalesce(j.main_slug, l.person_slug)
  where l.horse_slug = p_slug group by l.role, p.slug
  order by case l.role when 'owner' then 1 when 'stallion_owner' then 2 when 'breeder' then 3 else 4 end, max(l.n) desc, p.name
  limit 500;
end $f$;

create or replace function public.horsegpt_entity_maybe_same(p_key text, p_kind text, p_slug text)
returns table(slug text, name text, reason text, score numeric, status text, results integer, money numeric)
language plpgsql stable security definer set search_path to '' as $f$
declare g text[];
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_kind = 'person' then
    g := horsegpt_read.names_group(p_slug);
    return query
    select * from (
      select distinct on (p.slug) p.slug, horsegpt_read.names_show(p.name) nm, m.reason, m.score, m.status, p.results, p.money
      from horsegpt_read.ent_maybe_same m
      join horsegpt_read.ent_person p on p.slug = horsegpt_read.names_main(case when m.slug_a = any (g) then m.slug_b else m.slug_a end)
      where m.kind = 'person' and (m.slug_a = any (g) or m.slug_b = any (g)) and m.status <> 'different' and p.slug <> all (g)
        and not exists (select 1 from horsegpt_read.ent_maybe_same d where d.kind = 'person' and d.status = 'different'
                        and d.slug_a = least(p.slug, horsegpt_read.names_main(p_slug)) and d.slug_b = greatest(p.slug, horsegpt_read.names_main(p_slug)))
      order by p.slug, m.status = 'same' desc, m.score desc) u
    order by u.status = 'same' desc, u.score desc, u.results desc limit 12;
  else
    return query
    select h.slug, h.name, m.reason, m.score, m.status, h.results, h.money
    from horsegpt_read.ent_maybe_same m
    join horsegpt_read.ent_horse h on h.slug = case when m.slug_a = p_slug then m.slug_b else m.slug_a end
    where m.kind = 'horse' and (m.slug_a = p_slug or m.slug_b = p_slug) and m.status <> 'different'
    order by m.status = 'same' desc, m.score desc, h.results desc limit 12;
  end if;
end $f$;

-- "Horse 1" has no page of its own: one more condition on the live horse reader
do $do$
declare d text := pg_get_functiondef('public.horsegpt_entity_horse(text,text)'::regprocedure); a text := 'where h.slug = p_slug;';
begin
  if position('ent_placeholder' in d) > 0 then return; end if;
  if (length(d) - length(replace(d, a, ''))) <> length(a) then raise exception 'horsegpt_entity_horse() changed; add the placeholder line by hand'; end if;
  execute replace(d, a, 'where h.slug = p_slug and not exists (select 1 from horsegpt_read.ent_placeholder p where p.is_on and p.name_norm = h.name_norm and h.slug = any (p.slugs));');
end $do$;
grant execute on function public.horsegpt_entity_names(text, text) to anon, authenticated, service_role;
