-- Undo of 20261224220000_horsegpt_books_check.sql. Removes the nightly check and its own daily lines; no money record is touched.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(j.jobid) from cron.job j where j.jobname = 'horsegpt-books-check';
  end if;
end $$;
drop function if exists horsegpt.run_books_check();
drop function if exists horsegpt.books_problems();
drop table if exists horsegpt.books_checks;
delete from core.node_sources where home_table = 'books_checks';
