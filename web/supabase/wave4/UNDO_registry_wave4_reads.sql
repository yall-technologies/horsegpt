-- Undo for registry_wave4_reads.sql (yalls-backend). Removes only what that file added.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(j.jobid) from cron.job j where j.jobname = 'horsegpt-w4-refresh';
  end if;
end $$;
drop function if exists public.horsegpt_stallions(text, text, text, int, int, int);
drop function if exists public.horsegpt_stallion_programs(text, text);
drop function if exists public.horsegpt_stallion_in_foal(text, text);
drop function if exists public.horsegpt_incentive_programs(text);
drop function if exists public.horsegpt_incentive_fees(text, text);
drop function if exists public.horsegpt_incentive_eligibility(text, text, text, int);
drop function if exists public.horsegpt_sale_results(text, text, text, text, int, text, text, int, int);
drop function if exists public.horsegpt_sale_catalogs(text, text, int, int);
drop function if exists public.horsegpt_sale_price_stats(text, text);
drop function if exists public.horsegpt_name_check(text, text);
drop function if exists horsegpt_read.w4_refresh();
drop materialized view if exists horsegpt_read.w4_sale_catalogs;
drop materialized view if exists horsegpt_read.w4_program_stats;
drop view if exists horsegpt_read.w4_sales;
drop materialized view if exists horsegpt_read.w4_payouts;
drop materialized view if exists horsegpt_read.w4_foals;
drop materialized view if exists horsegpt_read.w4_program_discipline;
drop materialized view if exists horsegpt_read.w4_enrollments;
drop function if exists horsegpt_read.w4_q(text, int);
drop function if exists horsegpt_read.w4_yr(text);
drop function if exists horsegpt_read.w4_money(text);
-- (the optional barrel_db indexes in section 8, if someone applied them:)
-- drop index concurrently if exists barrel_db.sale_results_in_foal_to_up; ... (same names as section 8)
