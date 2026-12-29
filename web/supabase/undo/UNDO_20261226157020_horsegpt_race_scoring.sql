-- Undo of 20261226157020_horsegpt_race_scoring.sql. Put the older web version back first. Saved points, confirmations and votes go with it; races and picks stay.
drop trigger if exists entries_race_new on horsegpt.entries;
drop trigger if exists entries_race_change on horsegpt.entries;
drop trigger if exists results_race_new on horsegpt.results;
drop trigger if exists results_race_change on horsegpt.results;
drop trigger if exists results_race_gone on horsegpt.results;
drop trigger if exists classes_race_change on horsegpt.classes;
drop trigger if exists race_entries_told on horsegpt.race_entries;
delete from core.node_sources where home_table in ('race_scores', 'race_confirms', 'race_votes');
drop function if exists horsegpt.svc_race_tick(integer);
drop function if exists horsegpt.fan_judge_board(uuid);
drop function if exists horsegpt.race_followed(date);
drop function if exists horsegpt.race_vote_counts(date, date);
drop function if exists horsegpt.race_vote(uuid);
drop function if exists horsegpt.race_board(date, date, uuid, text, text, text, uuid, text, integer);
drop function if exists horsegpt.race_show_classes(uuid);
drop function if exists horsegpt.race_open_class(uuid, integer);
drop function if exists horsegpt.race_line_moved();
drop function if exists horsegpt.race_line_seen_by(uuid, uuid);
drop function if exists horsegpt.race_show_moved();
drop function if exists horsegpt.race_show_try(uuid);
drop function if exists horsegpt.race_show_sync(uuid);
drop function if exists horsegpt.race_show_start(uuid);
drop function if exists horsegpt.race_show_tz(uuid);
drop function if exists horsegpt.race_confirm_counts(uuid);
drop function if exists horsegpt.race_confirm(uuid, boolean);
drop function if exists horsegpt.race_score_card(uuid, boolean);
drop function if exists horsegpt.race_tell(uuid, text, uuid, integer, boolean, text);
drop table if exists horsegpt.race_scores, horsegpt.race_confirms, horsegpt.race_votes;
drop index if exists horsegpt.result_follows_name_idx, horsegpt.race_entries_horse_idx, horsegpt.race_entries_jockey_idx;
CREATE OR REPLACE FUNCTION horsegpt.race_card_results(p_card uuid, p_finish jsonb)
 RETURNS void
 LANGUAGE plpgsql SECURITY INVOKER
 SET search_path TO ''
AS $function$
declare k text; v int; n int := 0;
begin
  if not exists (select 1 from horsegpt.race_cards c where c.id = p_card and (c.created_by = (select auth.uid()) or horsegpt.is_admin())) then
    raise exception 'HG_NOT_YOURS: only the member who added this race can enter results' using errcode = '42501';
  end if;
  update horsegpt.race_entries set finish_pos = null where card_id = p_card;
  for k, v in select key, (value #>> '{}')::int from jsonb_each(coalesce(p_finish, '{}'::jsonb)) loop
    update horsegpt.race_entries set finish_pos = v where id = k::uuid and card_id = p_card and not scratched;
    n := n + 1;
  end loop;
  if n = 0 then raise exception 'HG_NO_FINISH: enter at least the winner' using errcode = '22023'; end if;
  update horsegpt.race_cards set status = 'official', results_at = now() where id = p_card;
end $function$

;
drop function if exists horsegpt.race_results_save(uuid, jsonb);
create or replace function horsegpt.race_card_picks(p_card uuid)
returns table (id uuid, user_id uuid, who text, is_me boolean, win_entry uuid, place_entry uuid, show_entry uuid, exacta_first uuid, exacta_second uuid, note text, updated_at timestamptz)
language sql stable set search_path = '' as $$
  select p.id, p.user_id, horsegpt.member_initials(p.user_id), p.user_id = (select auth.uid()), p.win_entry, p.place_entry,
         p.show_entry, p.exacta_first, p.exacta_second, p.note, p.updated_at
  from horsegpt.race_picks p where p.card_id = p_card
  order by (p.user_id = (select auth.uid())) desc, p.updated_at desc
  limit 500;
$$;
