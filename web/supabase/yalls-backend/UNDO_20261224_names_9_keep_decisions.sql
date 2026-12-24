-- Undo of 20261224_names_9_keep_decisions.sql: takes the added line out and puts the grant back. Joins already made stay until the next nightly run.
begin;
do $do$
declare d text := pg_get_functiondef('horsegpt_read.names_prove()'::regprocedure);
begin
  execute regexp_replace(d, '  insert into horsegpt_read\.ent_pair_proof \(slug_a, slug_b\)\n[^\n]*-- keep decisions\n', '');
end $do$;
grant execute on function public.horsegpt_entity_names(text, text) to public;
commit;
