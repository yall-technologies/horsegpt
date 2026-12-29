-- Undo of 20261226156000_horsegpt_race_rules.sql. Put the older web version back first.
CREATE OR REPLACE FUNCTION horsegpt.fantasy_points(p_place integer, p_no_time text)
 RETURNS integer
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select case when p_no_time is not null or p_place is null or p_place < 1 then 0
              when p_place <= 10 then 11 - p_place else 1 end;
$function$

;
drop function if exists horsegpt.race_on();
drop function if exists horsegpt.fantasy_first();
drop function if exists horsegpt.no_bet_links(text);
delete from horsegpt.setting_definitions where key in (select key from horsegpt.system_settings where category = 'Race picks');
delete from horsegpt.system_settings where category = 'Race picks';
delete from horsegpt.feature_flags where key in ('race_best_pick', 'race_shows', 'race_leagues', 'race_clubs', 'race_votes', 'race_notices', 'race_soon_notices', 'race_morning_line');
