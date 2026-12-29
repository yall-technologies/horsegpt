-- Undo of 20261226157010_horsegpt_race_cards_and_shows.sql. Put the older web version back first. Races made from shows go, with their picks; races members typed stay.
drop trigger if exists race_cards_guard on horsegpt.race_cards;
drop trigger if exists race_cards_keep on horsegpt.race_cards;
drop trigger if exists race_entries_guard on horsegpt.race_entries;
drop trigger if exists race_picks_leave on horsegpt.race_picks;
delete from horsegpt.race_cards where source = 'show' or created_by is null;
alter table horsegpt.race_cards alter column created_by set not null;
drop policy if exists race_picks_open on horsegpt.race_picks;
drop policy if exists race_cards_show_open on horsegpt.race_cards;
drop policy if exists race_entries_show_open on horsegpt.race_entries;
delete from core.node_sources where home_table = 'race_players';
CREATE OR REPLACE FUNCTION horsegpt.race_pick_check()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if exists (
    select 1 from unnest(array[new.win_entry, new.place_entry, new.show_entry, new.exacta_first, new.exacta_second]) e(id)
    where e.id is not null and not exists (select 1 from horsegpt.race_entries r where r.id = e.id and r.card_id = new.card_id)
  ) then
    raise exception 'HG_PICK_ENTRY: every pick must be a horse in this race' using errcode = '23514';
  end if;
  return new;
end $function$

;
drop function if exists horsegpt.race_pick_shares(uuid);
drop function if exists horsegpt.race_pick_leave();
drop function if exists horsegpt.race_entry_guard();
drop function if exists horsegpt.race_line_picked(uuid);
drop function if exists horsegpt.race_card_guard();
drop function if exists horsegpt.race_card_keep();
drop function if exists horsegpt.race_others_picked(uuid);
drop function if exists horsegpt.race_rules_now();
drop function if exists horsegpt.race_adds_left();
drop function if exists horsegpt.race_best_on();
drop function if exists horsegpt.race_line_ok(uuid);
drop function if exists horsegpt.race_typed_ok(uuid, text, text, text);
drop function if exists horsegpt.race_pick_open(uuid, uuid);
drop function if exists horsegpt.race_card_shown(uuid);
drop function if exists horsegpt.race_class_ok(uuid);
drop function if exists horsegpt.race_player_open(uuid);
drop function if exists horsegpt.race_parent_of(uuid);
drop function if exists horsegpt.race_closed(uuid);
drop function if exists horsegpt.race_closes_at(timestamptz, date);
drop function if exists horsegpt.race_today(text);
drop function if exists horsegpt.race_tz(text);
drop table if exists horsegpt.race_players;
alter table horsegpt.race_picks drop column if exists best_day, drop column if exists best;
alter table horsegpt.race_entries drop column if exists show_entry_id;
alter table horsegpt.race_cards drop column if exists discipline, drop column if exists starts_at, drop column if exists tz, drop column if exists source, drop column if exists event_id,
  drop column if exists class_id, drop column if exists go_round, drop column if exists stream_url, drop column if exists replay_url, drop column if exists rules,
  drop column if exists results_by, drop column if exists soon_told_at;
