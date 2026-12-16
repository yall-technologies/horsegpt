-- UNDO for 20261216k_entity_search_words.sql: puts back the prefix-only search (4 args) from 20261216h.
begin;
drop function if exists public.horsegpt_entity_search(text, text, text, int, int);
create or replace function public.horsegpt_entity_search(p_key text, p_q text, p_kind text default null, p_limit int default 40)
returns table(kind text, slug text, name text, detail text, results int, money numeric)
language plpgsql stable security definer set search_path to '' as $f$
declare q text := horsegpt_read.ent_norm(p_q); lim int := least(greatest(coalesce(p_limit,40),1),200);
        k text := lower(nullif(btrim(p_kind),'')); sql text; hsql text := ''; psql text := '';
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if q is null then return; end if;
  if k is null or k in ('horse','stallion','mare') then
    hsql := format($h$select case when h.sex='stallion' or h.is_sire then 'stallion' when h.sex='mare' or h.is_dam then 'mare' else 'horse' end kind,
        h.slug, h.name,
        concat_ws(' · ', h.sex, h.foal_year::text, case when h.sire_name is not null then 'by '||h.sire_name end,
                  case when h.dam_name is not null then 'out of '||h.dam_name end,
                  case when h.offspring > 0 then h.offspring||' offspring' end) detail,
        h.results, h.money, (h.name_norm = $1) ex, h.name_norm nn
      from horsegpt_read.ent_horse h where %s %s$h$,
      '%PRED%',
      case k when 'stallion' then 'and (h.is_sire or h.sex=''stallion'')' when 'mare' then 'and (h.is_dam or h.sex=''mare'')' else '' end);
  end if;
  if k is null or k in ('person','rider','breeder','owner') then
    psql := format($p$select 'person'::text kind, p.slug, p.name,
        concat_ws(' · ', nullif(concat_ws(', ', p.city, p.state),''), array_to_string(p.roles, ', ')) detail,
        p.results, p.money, (p.name_norm = $1) ex, p.name_norm nn
      from horsegpt_read.ent_person p where %s %s$p$,
      '%PRED%',
      case k when 'rider' then 'and p.roles && array[''rider'',''roper'']' when 'breeder' then 'and ''breeder'' = any(p.roles)'
             when 'owner' then 'and p.roles && array[''owner'',''stallion_owner'']' else '' end);
  end if;
  sql := 'with pre as (' ||
         concat_ws(' union all ',
           case when hsql <> '' then '(select * from (' || replace(hsql,'%PRED%','h.name_norm like $1 || ''%''') || ' order by ex desc, h.results desc, h.name_norm limit $2) a)' end,
           case when psql <> '' then '(select * from (' || replace(psql,'%PRED%','p.name_norm like $1 || ''%''') || ' order by ex desc, p.results desc, p.name_norm limit $2) b)' end) ||
         '), con as (' ||
         concat_ws(' union all ',
           case when hsql <> '' then '(select * from (' || replace(hsql,'%PRED%','h.name_norm like ''%'' || $1 || ''%'' and h.name_norm not like $1 || ''%''') || ' order by h.results desc limit $2) c)' end,
           case when psql <> '' then '(select * from (' || replace(psql,'%PRED%','p.name_norm like ''%'' || $1 || ''%'' and p.name_norm not like $1 || ''%''') || ' order by p.results desc limit $2) d)' end) ||
         ' ) select u.kind, u.slug, u.name, u.detail, u.results, u.money from (' ||
         'select pre.*, 0 ph from pre union all select con.*, 1 ph from con where length($1) >= 3 and (select count(*) from pre) < $2) u ' ||
         'order by u.ph, u.ex desc, u.results desc, u.nn limit $2';
  return query execute sql using q, lim;
end $f$;
revoke all on function public.horsegpt_entity_search(text, text, text, int) from public;
grant execute on function public.horsegpt_entity_search(text, text, text, int) to anon, authenticated;
notify pgrst, 'reload schema';
commit;
