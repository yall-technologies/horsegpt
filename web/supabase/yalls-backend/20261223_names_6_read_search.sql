-- Name cleanup, part 6: search shows one row per person, says which other names it was found under, and never lists "Horse 1".
create or replace function public.horsegpt_entity_search(p_key text, p_q text, p_kind text default null, p_limit integer default 40, p_offset integer default 0)
returns table(kind text, slug text, name text, detail text, results integer, money numeric)
language plpgsql stable security definer set search_path to '' as $function$
declare q text := horsegpt_read.ent_norm(p_q); lim int := least(greatest(coalesce(p_limit,40),1),200);
        off int := least(greatest(coalesce(p_offset,0),0),5000);
        k text := lower(nullif(btrim(p_kind),'')); words text[]; w text; hp text := ''; pp text := '';
        hsql text := ''; psql text := '';
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if q is null then return; end if;
  words := (select array_agg(distinct x) from unnest(string_to_array(q,' ')) x where x <> '');
  foreach w in array words loop
    -- a word of 1-2 letters can't use the trigram index on its own: then it must start the name
    if length(w) < 3 and array_length(words,1) = 1 then
      hp := hp || format(' and h.name_norm like %L', w||'%'); pp := pp || format(' and p.name_norm like %L', w||'%');
    else
      hp := hp || format(' and (h.name_norm like %L or h.name_norm like %L)', w||'%', '% '||w||'%');
      pp := pp || format(' and (p.name_norm like %L or p.name_norm like %L)', w||'%', '% '||w||'%');
    end if;
  end loop;
  if k is null or k in ('horse','stallion','mare') then
    hsql := format($h$(select case when h.sex='stallion' or h.is_sire then 'stallion' when h.sex='mare' or h.is_dam then 'mare' else 'horse' end kind,
        h.slug, h.name,
        concat_ws(' · ', h.sex, h.foal_year::text, case when h.sire_name is not null then 'by '||h.sire_name end,
                  case when h.dam_name is not null then 'out of '||h.dam_name end,
                  case when h.offspring > 0 then h.offspring||' offspring' end) detail,
        h.results, h.money, (h.name_norm = $1) ex, (h.name_norm like $1 || '%%') st, h.name_norm nn
      from horsegpt_read.ent_horse h where not exists (select 1 from horsegpt_read.ent_placeholder x where x.is_on and x.name_norm = h.name_norm and h.slug = any (x.slugs)) %s %s
      order by 7 desc, h.results desc nulls last, 8 desc, h.name_norm limit $2 + $3)$h$,
      hp, case k when 'stallion' then 'and (h.is_sire or h.sex=''stallion'')' when 'mare' then 'and (h.is_dam or h.sex=''mare'')' else '' end);
  end if;
  if k is null or k in ('person','rider','breeder','owner') then
    -- joined pages fold into their main page; twice the rows are read so a full page is left after folding
    psql := format($p$(select 'person'::text kind, m.slug, horsegpt_read.names_show(m.name) name,
        concat_ws(' · ', nullif(concat_ws(', ', m.city, m.state),''), array_to_string(m.roles, ', '),
          'also listed as ' || (select string_agg(a.nm, '; ' order by a.nm) from (select distinct j.name nm from horsegpt_read.ent_join j
             where j.main_slug = m.slug and j.status = 'joined' and horsegpt_read.ent_norm(horsegpt_read.names_show(j.name)) <> horsegpt_read.ent_norm(horsegpt_read.names_show(m.name))
             order by 1 limit 4) a),
          case when horsegpt_read.names_joint(m.name) then 'more than one name listed together' end) detail,
        g.results, g.money, f.ex, f.st, m.name_norm nn
      from (select c.main, bool_or(c.ex) ex, bool_or(c.st) st from (
          select coalesce(j.main_slug, p.slug) main, (p.name_norm = $1) ex, (p.name_norm like $1 || '%%') st, p.results
          from horsegpt_read.ent_person p left join horsegpt_read.ent_join j on j.slug = p.slug and j.status = 'joined'
          where true %s %s order by 2 desc, p.results desc nulls last, 3 desc, p.name_norm, p.slug limit 2 * ($2 + $3) + 50) c group by c.main) f
      join horsegpt_read.ent_person m on m.slug = f.main
      cross join lateral (select max(x.results) results, max(x.money) money from horsegpt_read.ent_person x
        where x.slug = m.slug or x.slug in (select j.slug from horsegpt_read.ent_join j where j.main_slug = m.slug and j.status = 'joined')) g
      order by f.ex desc, g.results desc nulls last, f.st desc, m.name_norm limit $2 + $3)$p$,
      pp, case k when 'rider' then 'and p.roles && array[''rider'',''roper'']' when 'breeder' then 'and ''breeder'' = any(p.roles)'
             when 'owner' then 'and p.roles && array[''owner'',''stallion_owner'']' else '' end);
  end if;
  return query execute 'select u.kind, u.slug, u.name, u.detail, u.results, u.money from ('
    || concat_ws(' union all ', nullif(hsql,''), nullif(psql,''))
    || ') u order by u.ex desc, u.results desc nulls last, u.st desc, u.nn, u.slug offset $3 limit $2' using q, lim, off;
end $function$;

-- Find results: the same rule for placeholders
do $do$
declare d text := pg_get_functiondef('public.horsegpt_results_find(text,text)'::regprocedure); a text := 'where b.horse_key like q || ''%'' order by';
begin
  if position('names_no_horse' in d) > 0 then return; end if;
  if (length(d) - length(replace(d, a, ''))) <> length(a) then raise exception 'horsegpt_results_find() changed; add the placeholder line by hand'; end if;
  execute replace(d, a, 'where b.horse_key like q || ''%'' and not horsegpt_read.names_no_horse(b.horse_key) order by');
end $do$;
