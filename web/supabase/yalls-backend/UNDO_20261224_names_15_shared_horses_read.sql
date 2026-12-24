-- Undo of 20261224_names_15_shared_horses_read.sql: every lookup gets back the exact text it had, and the old single pages return.
-- Stops if a later change edited one of these functions, so that change isn't lost. Run before the undo of file 14.
begin;
set local statement_timeout = 0;
do $do$
declare e record;
begin
  if to_regclass('horsegpt_read.ent_fn_line') is not null then raise exception 'files 17 and 18 are on; run their undos first'; end if;
  for e in select * from horsegpt_read.ent_fn_edit order by fn loop
    if md5(pg_get_functiondef(e.fn::regprocedure)) <> e.after_md5 then raise exception '% was changed later; undo that change first', e.fn; end if;
    execute e.before;
  end loop;
end $do$;
update pipeline.settings set value = 0 where key = 'names_horse_split_on';
select horsegpt_read.names_horses();
update pipeline.settings set value = 1 where key = 'names_horse_split_on';
drop view horsegpt_read.ent_horse_link;
drop table horsegpt_read.ent_fn_edit;
drop function horsegpt_read.names_edit(text, text, text);
do $do$ begin
  if not horsegpt_read.refresh_summaries_live() then raise exception 'a load is rebuilding the boards right now; run this undo again when it is done'; end if;
end $do$;
commit;
