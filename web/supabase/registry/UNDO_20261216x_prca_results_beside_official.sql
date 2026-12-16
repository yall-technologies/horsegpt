-- Undo 20261216x (nothing else changed; the official prca_* boards are untouched).
drop function if exists public.horsegpt_prca_rider_seasons(text, text);
drop function if exists public.horsegpt_prca_board_sums(text, text, int);
drop table if exists horsegpt_read.prca_season_money;
