-- "Horse 1" pages that one site gave a sire still acted as a horse: the old rule kept any page with a sire. Such a page is
-- many people's runs under one typed name, so it is hidden when the barrel results fed it, or when the name says "horse" itself.
-- Its parents' pages stop listing and counting it too, so no link leads to a page that isn't there.
-- A page that is a parent of other horses stays, for a person to look at. No row is deleted: is_on = false on a name brings its pages back.
do $do$
declare d text := pg_get_functiondef('horsegpt_read.names_placeholders()'::regprocedure);
  a text := E'where e.name_norm = q.nn and e.sire_name is null\n      and e.offspring = 0 and not (e.sources ?| array[''equine'', ''allbreed'', ''roping'']))';
  b text := E'where e.name_norm = q.nn and e.offspring = 0\n      and (e.sources ? ''barrel'' or q.nn ~ ''\\mhorse\\M'' or (e.sire_name is null and not (e.sources ?| array[''equine'', ''allbreed'', ''roping'']))))';
begin
  if position(b in d) = 0 then
    if length(d) - length(replace(d, a, '')) <> length(a) then raise exception 'names_placeholders() changed; edit the rule by hand'; end if;
    execute replace(d, a, b);
  end if;
  perform horsegpt_read.names_placeholders();
end $do$;

-- offspring lists and the offspring number on a parent's page leave out hidden pages; each edit stops if its line isn't there exactly once
do $do$
declare d text; a text; b text;
begin
  d := pg_get_functiondef('public.horsegpt_entity_offspring(text,text,integer)'::regprocedure);
  a := E'end\n  order by c.results desc';
  b := E'end\n  where not exists (select 1 from horsegpt_read.ent_placeholder p where p.is_on and p.name_norm = c.name_norm and c.slug = any (p.slugs))\n  order by c.results desc';
  if position(b in d) = 0 then
    if length(d) - length(replace(d, a, '')) <> length(a) then raise exception 'horsegpt_entity_offspring() changed; add the placeholder line by hand'; end if;
    execute replace(d, a, b);
  end if;
  d := pg_get_functiondef('public.horsegpt_entity_horse(text,text)'::regprocedure);
  a := 'h.sales, h.offspring, h.is_sire';
  b := 'h.sales, h.offspring - (select count(*)::int from horsegpt_read.ent_placeholder p join horsegpt_read.ent_horse c on c.slug = any (p.slugs) and c.name_norm = p.name_norm'
    || E'\n      where p.is_on and h.slug in (c.sire_slug, c.dam_slug)), h.is_sire';
  if position(b in d) = 0 then
    if length(d) - length(replace(d, a, '')) <> length(a) then raise exception 'horsegpt_entity_horse() changed; edit the offspring number by hand'; end if;
    execute replace(d, a, b);
  end if;
end $do$;
