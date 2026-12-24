-- Undo of 20261224_names_13_placeholder_pages.sql: the old rule, and the pages it hid come back.
begin;
do $do$
declare d text;
begin
  d := pg_get_functiondef('public.horsegpt_entity_offspring(text,text,integer)'::regprocedure);
  execute replace(d, E'end\n  where not exists (select 1 from horsegpt_read.ent_placeholder p where p.is_on and p.name_norm = c.name_norm and c.slug = any (p.slugs))\n  order by', E'end\n  order by');
  d := pg_get_functiondef('public.horsegpt_entity_horse(text,text)'::regprocedure);
  execute replace(d, 'h.offspring - (select count(*)::int from horsegpt_read.ent_placeholder p join horsegpt_read.ent_horse c on c.slug = any (p.slugs) and c.name_norm = p.name_norm'
    || E'\n      where p.is_on and h.slug in (c.sire_slug, c.dam_slug))', 'h.offspring');
end $do$;
do $do$
declare d text := pg_get_functiondef('horsegpt_read.names_placeholders()'::regprocedure);
begin
  execute replace(d, E'where e.name_norm = q.nn and e.offspring = 0\n      and (e.sources ? ''barrel'' or q.nn ~ ''\\mhorse\\M'' or (e.sire_name is null and not (e.sources ?| array[''equine'', ''allbreed'', ''roping'']))))',
    E'where e.name_norm = q.nn and e.sire_name is null\n      and e.offspring = 0 and not (e.sources ?| array[''equine'', ''allbreed'', ''roping'']))');
  perform horsegpt_read.names_placeholders();
end $do$;
commit;
