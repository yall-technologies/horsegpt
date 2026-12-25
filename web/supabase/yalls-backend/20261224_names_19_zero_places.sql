-- Two leftovers seen on the live site on Dec 25 2026, after files 17 and 18.
-- 1. Some shows type 0 in the place column for a run that didn't place. The page printed "0" and sorted it above the winner. A place of 0 is no
--    place: the run says "No time" when its time is a no-time code, and otherwise only that the horse ran. It sorts after the placed runs.
-- 2. "JT Horse 1", "Mockname Horse 2": the rider's initials or last name and a number, typed so no horse has to be listed. One word, then horse, then a
--    number joins the placeholder list. A name with a sire in any source is never hidden, as before.
-- Changes no result row. Runs after file 18, inside one transaction (psql --single-transaction). Undo: UNDO_20261224_names_19_zero_places.sql.
set local statement_timeout = 0;

create or replace function horsegpt_read.names_run_place(p_platform text, p_place text, p_time numeric) returns text language sql stable set search_path to '' as $f$
  select coalesce(case when btrim(p_place) !~ '^0*$' then btrim(p_place) end, (horsegpt_read.names_time_rule(p_platform, p_time)).says) $f$;

insert into horsegpt_read.ent_word (list, word, note) values
  ('placeholder_horse', '[a-z]+ horse ?[0-9]{1,2}', 'the rider''s initials or last name, then a number')
on conflict (list, word) do nothing;

do $do$
declare ev text := 'public.horsegpt_event_results(text,text,text)'; was text := 'then r.place::int end,'; now_is text := 'then nullif(r.place::int, 0) end,';
begin
  if position(now_is in pg_get_functiondef(ev::regprocedure)) = 0 then
    perform horsegpt_read.names_edit(ev, was, now_is);
    insert into horsegpt_read.ent_fn_line (fn, old_text, new_text) values (ev, was, now_is);
  end if;
  perform horsegpt_read.names_placeholders();
end $do$;
