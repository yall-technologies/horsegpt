-- Undo of 20261224_names_18_no_times.sql: the pages read the large numbers as seconds again. Run before the undo of file 17.
begin;
set local statement_timeout = 0;
do $do$
declare e record; b horsegpt_read.ent_fn_edit; d text;
begin
  for e in select * from horsegpt_read.ent_fn_line l where l.new_text like '%names_run_%' or l.new_text like '%names_time_rule%' order by l.n desc loop
    select * into b from horsegpt_read.ent_fn_edit x where x.fn = e.fn;
    d := pg_get_functiondef(e.fn::regprocedure);
    if md5(d) <> b.after_md5 then raise exception '% was changed later; undo that change first', e.fn; end if;
    execute replace(d, e.new_text, e.old_text);
    d := pg_get_functiondef(e.fn::regprocedure);
    if d = b.before then delete from horsegpt_read.ent_fn_edit x where x.fn = e.fn;
    else update horsegpt_read.ent_fn_edit x set after_md5 = md5(d) where x.fn = e.fn; end if;
    delete from horsegpt_read.ent_fn_line l where l.n = e.n;
  end loop;
end $do$;
drop function horsegpt_read.names_run_place(text, text, numeric);
drop function horsegpt_read.names_run_time(text, numeric);
drop function horsegpt_read.names_time_rule(text, numeric);
drop table horsegpt_read.ent_time_rule;
commit;
