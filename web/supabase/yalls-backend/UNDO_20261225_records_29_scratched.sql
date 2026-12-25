-- Undo of 20261225_records_29_scratched.sql: scratched lines are runs again. Before the undo of records_28.
begin;
set local statement_timeout = 0;
create temp table touched on commit drop as select distinct k.kind, k.k from barrel_db.results r join records.never_ran n on n.division = upper(btrim(r.division))
  cross join lateral (values ('rider', r.rider_key), ('horse', r.horse_key)) k(kind, k) where r.dup_reason is null and k.k <> '';
do $do$
declare b text;
begin
  execute 'create or replace view barrel_db.results_money with (security_invoker = true) as ' || (select body from records.fn_before where fn = '29 view barrel_db.results_money');
  for b in select body from records.fn_before where fn like '29 %' and fn not like '29 view %' loop execute b; end loop;
end $do$;
delete from records.fn_before where fn like '29 %';
drop table records.never_ran;
select records.recount_touched();
select records.read_name_runs();
select records.read_pages();
commit;
