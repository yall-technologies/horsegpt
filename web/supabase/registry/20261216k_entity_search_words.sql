-- Search v2: a name matches when every typed word starts a word in the name (any order), so last names and middle words work.
-- Adds p_offset for paging. Exact name first, then names that start with what was typed, then most results.
begin;
drop function if exists public.horsegpt_entity_search(text, text, text, int);
create or replace function public.horsegpt_entity_search(p_key text, p_q text, p_kind text default null, p_limit int default 40, p_offset int default 0)
returns table(kind text, slug text, name text, detail text, results int, money numeric)
language plpgsql stable security definer set search_path to '' as $f$
declare q text := horsegpt_read.ent_norm(p_q); lim int := least(greatest(coalesce(p_limit,40),1),200);
        off int := least(greatest(coalesce(p_offset,0),0),5000);
        k text := lower(nullif(btrim(p_kind),'')); words text[]; w text; hp text := ''; pp text := ''; sql text;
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
      from horsegpt_read.ent_horse h where true %s %s
      order by 7 desc, 8 desc, h.results desc nulls last, h.name_norm limit $2 + $3)$h$,
      hp, case k when 'stallion' then 'and (h.is_sire or h.sex=''stallion'')' when 'mare' then 'and (h.is_dam or h.sex=''mare'')' else '' end);
  end if;
  if k is null or k in ('person','rider','breeder','owner') then
    psql := format($p$(select 'person'::text kind, p.slug, p.name,
        concat_ws(' · ', nullif(concat_ws(', ', p.city, p.state),''), array_to_string(p.roles, ', ')) detail,
        p.results, p.money, (p.name_norm = $1) ex, (p.name_norm like $1 || '%%') st, p.name_norm nn
      from horsegpt_read.ent_person p where true %s %s
      order by 7 desc, 8 desc, p.results desc nulls last, p.name_norm limit $2 + $3)$p$,
      pp, case k when 'rider' then 'and p.roles && array[''rider'',''roper'']' when 'breeder' then 'and ''breeder'' = any(p.roles)'
             when 'owner' then 'and p.roles && array[''owner'',''stallion_owner'']' else '' end);
  end if;
  sql := 'select u.kind, u.slug, u.name, u.detail, u.results, u.money from (' || concat_ws(' union all ', nullif(hsql,''), nullif(psql,'')) ||
         ') u order by u.ex desc, u.st desc, u.results desc nulls last, u.nn, u.slug offset $3 limit $2';
  return query execute sql using q, lim, off;
end $f$;
revoke all on function public.horsegpt_entity_search(text, text, text, int, int) from public;
grant execute on function public.horsegpt_entity_search(text, text, text, int, int) to anon, authenticated;
notify pgrst, 'reload schema';
commit;
