-- Undo of 20261224_names_9_keep_decisions.sql: takes the added text out and puts the grant back. Joins already made stay until the next nightly run.
begin;
do $do$
declare fn text;
begin
  foreach fn in array array['horsegpt_read.names_prove()', 'horsegpt_read.names_join(uuid)'] loop
    execute regexp_replace(pg_get_functiondef(fn::regprocedure), '/\*kd\*/.*?/\*kd-end\*/', '', 'g');
  end loop;
end $do$;
alter table horsegpt_read.ent_join drop column if exists own_main;
grant execute on function public.horsegpt_entity_names(text, text) to public;
commit;
