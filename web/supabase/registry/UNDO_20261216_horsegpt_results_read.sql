-- Undo for 20261216_horsegpt_results_read.sql (yalls-backend). Removes only what that file added.
drop function if exists public.horsegpt_results_find(text, text), public.horsegpt_results_for(text, text, text, text, int),
  public.horsegpt_events_find(text, text, text, int, text, int), public.horsegpt_event_get(text, text, text),
  public.horsegpt_event_results(text, text, text), public.horsegpt_standings_boards(text), public.horsegpt_standings(text, text, int),
  public.horsegpt_disciplines(text), public.horsegpt_programs_find(text, text), public.horsegpt_program_items(text, text),
  public.horsegpt_sales_find(text, text), public.horsegpt_sire_progeny(text, text), public.horsegpt_incentive_payouts(text, text, text);
drop function if exists horsegpt_read.refresh_summaries(), horsegpt_read.barrel_dupe(text, text, text, numeric),
  horsegpt_read.q(text), horsegpt_read.d(text);
drop table if exists horsegpt_read.barrel_events, horsegpt_read.leaderboards, horsegpt_read.discipline_counts;
drop index concurrently if exists equine_db.horsegpt_eq_horses_name_prefix;
drop index concurrently if exists equine_db.horsegpt_eq_people_name_prefix;
drop index concurrently if exists equine_db.horsegpt_eq_horses_sire;
drop index concurrently if exists equine_db.horsegpt_eq_events_start;
drop index concurrently if exists barrel_db.horsegpt_br_horses_key_prefix;
drop index concurrently if exists barrel_db.horsegpt_br_riders_key_prefix;
drop index concurrently if exists barrel_db.horsegpt_br_results_horse;
drop index concurrently if exists barrel_db.horsegpt_br_results_rider;
drop index concurrently if exists barrel_db.horsegpt_br_results_event;
drop index concurrently if exists barrel_db.horsegpt_br_results_sire;
drop index concurrently if exists barrel_db.horsegpt_br_payouts_horse;
drop index concurrently if exists barrel_db.horsegpt_br_payouts_sire;
drop index concurrently if exists prca_db.horsegpt_pr_runs_contestant;
drop index concurrently if exists prca_db.horsegpt_pr_runs_rodeo;
drop index concurrently if exists prca_db.horsegpt_pr_hist_contestant;
drop index concurrently if exists prca_db.horsegpt_pr_hist_rodeo;
drop index concurrently if exists prca_db.horsegpt_pr_contestants_name;
