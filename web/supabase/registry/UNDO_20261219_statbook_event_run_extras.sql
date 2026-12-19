-- Undo for 20261219_statbook_event_run_extras.sql (yalls-backend). Removes only the three lookups that file added.
drop function if exists public.horsegpt_event_more(text, text, text), public.horsegpt_results_more(text, text, text, int),
  public.horsegpt_results_horse_more(text, text);
