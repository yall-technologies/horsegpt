-- Undo of 20261224_names_17_leftovers.sql: takes back its lines, last one first, then its lists. The pages show again. Run before the undo of file 15.
-- A name set to is_on = false on ent_no_person is a person's choice and would be lost, so the undo stops if one exists.
begin;
set local statement_timeout = 0;
do $do$
declare e record; b horsegpt_read.ent_fn_edit; d text;
begin
  if exists (select 1 from horsegpt_read.ent_no_person p where not p.is_on or p.note is not null) then raise exception 'ent_no_person holds choices a person made; save them first'; end if;
  for e in select * from horsegpt_read.ent_fn_line order by n desc loop
    select * into b from horsegpt_read.ent_fn_edit x where x.fn = e.fn;
    d := pg_get_functiondef(e.fn::regprocedure);
    if md5(d) <> b.after_md5 then raise exception '% was changed later; undo that change first', e.fn; end if;
    execute replace(d, e.new_text, e.old_text);
    d := pg_get_functiondef(e.fn::regprocedure);
    if d = b.before then delete from horsegpt_read.ent_fn_edit x where x.fn = e.fn;
    else update horsegpt_read.ent_fn_edit x set after_md5 = md5(d) where x.fn = e.fn; end if;
  end loop;
end $do$;
delete from horsegpt_read.ent_word where list in ('not_a_horse', 'not_a_person');
alter table horsegpt_read.ent_word drop constraint ent_word_list_check;
alter table horsegpt_read.ent_word add constraint ent_word_list_check check (list in ('placeholder_horse', 'name_marker', 'business', 'shared_nick'));
select horsegpt_read.names_placeholders();
select horsegpt_read.names_horses();
drop function horsegpt_read.names_notes();
drop function horsegpt_read.names_no_person(text);
drop table horsegpt_read.ent_fn_line;
drop table horsegpt_read.ent_no_person;
commit;
