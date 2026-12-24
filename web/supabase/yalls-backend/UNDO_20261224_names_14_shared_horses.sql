-- Undo of 20261224_names_14_shared_horses.sql: puts the old single pages back, then removes the tables, rules and settings it added.
-- Run the undo of file 15 first. A name set to is_on = false is a person's choice and would be lost, so the undo stops if one exists.
begin;
set local statement_timeout = 0;
do $do$
begin
  if exists (select 1 from horsegpt_read.ent_horse_shared s where not s.is_on or s.note is not null) then raise exception 'ent_horse_shared holds choices a person made; save them first'; end if;
end $do$;
update pipeline.settings set value = 0 where key = 'names_horse_split_on';
select horsegpt_read.names_horses();
drop function horsegpt_read.names_horses();
drop function horsegpt_read.names_part_riders(text);
drop function horsegpt_read.names_shared(text);
drop function horsegpt_read.names_horse_main(text);
drop function horsegpt_read.names_reg(text);
drop table horsegpt_read.ent_horse_part;
drop table horsegpt_read.ent_horse_shared;
delete from pipeline.settings where key in ('names_horse_split_on', 'names_horse_long_word', 'names_horse_riders_max', 'names_horse_runs_each');
commit;
