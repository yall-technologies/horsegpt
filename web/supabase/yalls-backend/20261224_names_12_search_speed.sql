-- People search read every person once for each match, so any common name ran past the time limit and showed an error.
-- The best result count and money now come from the index: the main page and its joined names only. Same answers. Changes no saved record.
do $do$
declare d text := pg_get_functiondef('public.horsegpt_entity_search(text,text,text,integer,integer)'::regprocedure);
  a text := 'where x.slug = m.slug or x.slug in (select j.slug from horsegpt_read.ent_join j where j.main_slug = m.slug and j.status = ''joined'')) g';
  b text := 'where x.slug = any (array(select m.slug union all select j.slug from horsegpt_read.ent_join j where j.main_slug = m.slug and j.status = ''joined''))) g';
begin
  if position(b in d) > 0 then return; end if;
  if length(d) - length(replace(d, a, '')) <> length(a) then raise exception 'horsegpt_entity_search() changed; edit the line by hand'; end if;
  execute replace(d, a, b);
end $do$;
