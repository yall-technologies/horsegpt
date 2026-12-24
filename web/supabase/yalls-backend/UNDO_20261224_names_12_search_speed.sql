-- Undo of 20261224_names_12_search_speed.sql: the slow line as it was live before.
begin;
do $do$
declare d text := pg_get_functiondef('public.horsegpt_entity_search(text,text,text,integer,integer)'::regprocedure);
begin
  execute replace(d, 'where x.slug = any (array(select m.slug union all select j.slug from horsegpt_read.ent_join j where j.main_slug = m.slug and j.status = ''joined''))) g',
    'where x.slug = m.slug or x.slug in (select j.slug from horsegpt_read.ent_join j where j.main_slug = m.slug and j.status = ''joined'')) g');
end $do$;
commit;
