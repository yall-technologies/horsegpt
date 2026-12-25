-- France Galop's reader reads yesterday's races only, but its source was due every 7 days, so 6 days in 7 were missed.
-- Makes it due every day. Changes one row of pipeline.sources. Undo: UNDO_20261225_pipeline_france_daily.sql
begin;
update pipeline.sources set repull_every = interval '1 day', updated_at = now()
where client_module = 'france_galop' and repull_every = interval '7 days';
do $$ begin
  if (select count(*) from pipeline.sources where client_module = 'france_galop' and repull_every = interval '1 day') <> 1
  then raise exception 'expected one France Galop source, due every day'; end if;
end $$;
commit;
