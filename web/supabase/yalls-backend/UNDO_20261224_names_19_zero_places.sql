-- Undo of 20261224_names_19_zero_places.sql: a place of 0 is printed again and the initials-and-number names have pages again. Run before the undo of file 18.
begin;
set local statement_timeout = 0;
do $do$
declare e record; b horsegpt_read.ent_fn_edit; d text;
begin
  for e in select * from horsegpt_read.ent_fn_line l where l.new_text = 'then nullif(r.place::int, 0) end,' order by l.n desc loop
    select * into b from horsegpt_read.ent_fn_edit x where x.fn = e.fn;
    d := pg_get_functiondef(e.fn::regprocedure);
    if md5(d) <> b.after_md5 then raise exception '% was changed later; undo that change first', e.fn; end if;
    execute replace(d, e.new_text, e.old_text);
    update horsegpt_read.ent_fn_edit x set after_md5 = md5(pg_get_functiondef(e.fn::regprocedure)) where x.fn = e.fn;
    delete from horsegpt_read.ent_fn_line l where l.n = e.n;
  end loop;
end $do$;
create or replace function horsegpt_read.names_run_place(p_platform text, p_place text, p_time numeric) returns text language sql stable set search_path to '' as $f$
  select coalesce(nullif(btrim(p_place), ''), (horsegpt_read.names_time_rule(p_platform, p_time)).says) $f$;
delete from horsegpt_read.ent_word where list = 'placeholder_horse' and word = '[a-z]+ horse ?[0-9]{1,2}';
select horsegpt_read.names_placeholders();
commit;
