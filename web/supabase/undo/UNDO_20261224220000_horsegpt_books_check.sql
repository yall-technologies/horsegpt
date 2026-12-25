-- Undo of 20261224220000_horsegpt_books_check.sql. Removes the nightly check and its own daily lines; no money record is touched.
drop function if exists horsegpt.run_books_check();
drop function if exists horsegpt.books_problems();
drop table if exists horsegpt.books_checks;
delete from core.node_sources where home_table = 'books_checks';
