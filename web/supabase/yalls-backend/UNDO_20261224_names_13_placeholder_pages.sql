-- Undo of 20261224_names_13_placeholder_pages.sql: the old rule, and the pages it hid come back.
begin;
do $do$
declare d text := pg_get_functiondef('horsegpt_read.names_placeholders()'::regprocedure);
begin
  execute replace(d, E'where e.name_norm = q.nn and e.offspring = 0\n      and (e.sources ? ''barrel'' or q.nn ~ ''\\mhorse\\M'' or (e.sire_name is null and not (e.sources ?| array[''equine'', ''allbreed'', ''roping'']))))',
    E'where e.name_norm = q.nn and e.sire_name is null\n      and e.offspring = 0 and not (e.sources ?| array[''equine'', ''allbreed'', ''roping'']))');
  perform horsegpt_read.names_placeholders();
end $do$;
commit;
