-- Undo of 20261224_names_16_same_horse.sql: the split and the Admin list get back the text they had, and the open questions go.
-- Stops if a rider has answered, or anyone has decided one of these pairs, so nobody's answer is lost. Run before the undo of file 15.
begin;
set local statement_timeout = 0;
do $do$
declare e record;
begin
  if exists (select 1 from horsegpt_read.ent_same_answer) or exists (select 1 from horsegpt_read.ent_maybe_same m
      where m.kind = 'horse' and m.status <> 'open' and m.reason = 'Same barn name, different riders') then
    raise exception 'people have answered; save ent_same_answer and the decided pairs first';
  end if;
  for e in select * from horsegpt_read.ent_fn_edit where fn in ('horsegpt_read.names_horses()', 'public.horsegpt_entity_pairs(text,text,text,integer,integer)') loop
    if md5(pg_get_functiondef(e.fn::regprocedure)) <> e.after_md5 then raise exception '% was changed later; undo that change first', e.fn; end if;
    execute e.before;
    delete from horsegpt_read.ent_fn_edit x where x.fn = e.fn;
  end loop;
end $do$;
delete from horsegpt_read.ent_maybe_same where kind = 'horse' and status = 'open' and reason = 'Same barn name, different riders';
drop function public.horsegpt_entity_same_answer(text, text[], text, text, text, text);
drop function public.horsegpt_entity_same_queue(text, text[], integer);
drop function horsegpt_read.names_horse_pairs();
drop function horsegpt_read.names_rides(text, text[]);
drop table horsegpt_read.ent_same_answer;
delete from pipeline.settings where key in ('names_horse_ask_max', 'names_horse_ask_pct', 'names_horse_ask_hours');
commit;
