-- What Race picks keeps about a member, for "Download my data". The functions it shares with other apps are in 20261226209000. Additive.
-- Undo: web/supabase/undo/UNDO_20261226204500_horsegpt_race_download.sql
-- Only my own game: never another member's pick, points or seat. A line a race page wouldn't show me stays without its names.
create or replace function horsegpt.racing_my_data() returns jsonb
language plpgsql stable security definer set search_path to '' as $$
declare v_me uuid := (select auth.uid());
begin
  if v_me is null then return '{}'; end if;
  return jsonb_build_object(
    'race_game_settings', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.race_players x where x.user_id = v_me), '[]'),
    'race_picks', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' || jsonb_build_object('race', (select c.track || ', race ' || c.race_no || ', ' || c.race_date from horsegpt.race_cards c where c.id = x.card_id)) || jsonb_build_object('horses', (select jsonb_object_agg(e.id, e.horse_name) from horsegpt.race_entries e where e.id in (x.win_entry, x.place_entry, x.show_entry, x.exacta_first, x.exacta_second) and horsegpt.race_line_seen_by(v_me, e.id)))) from horsegpt.race_picks x where x.user_id = v_me), '[]'),
    'race_points', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' || jsonb_build_object('race', (select c.track || ', race ' || c.race_no || ', ' || c.race_date from horsegpt.race_cards c where c.id = x.card_id))) from horsegpt.race_scores x where x.user_id = v_me), '[]'),
    'race_results_confirmed', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' || jsonb_build_object('race', (select c.track || ', race ' || c.race_no || ', ' || c.race_date from horsegpt.race_cards c where c.id = x.card_id))) from horsegpt.race_confirms x where x.user_id = v_me), '[]'),
    'race_votes', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' || jsonb_build_object('race', (select c.track || ', race ' || c.race_no || ', ' || c.race_date from horsegpt.race_cards c where c.id = x.card_id))) from horsegpt.race_votes x where x.user_id = v_me), '[]'),
    'races_added', coalesce((select jsonb_agg(to_jsonb(x) - array['created_by', 'results_by', 'soon_told_at'] || jsonb_build_object('horses', case when x.source = 'typed' then (select jsonb_agg(to_jsonb(e) - array['card_id', 'show_entry_id'] - case when horsegpt.race_line_seen_by(v_me, e.id) then '{}'::text[] else array['horse_name', 'jockey', 'trainer', 'animal_id'] end order by e.program_no) from horsegpt.race_entries e where e.card_id = x.id) end)) from horsegpt.race_cards x where x.created_by = v_me), '[]'),
    'race_leagues_started', coalesce((select jsonb_agg(to_jsonb(x) - 'created_by' || jsonb_build_object('name', g.name)) from horsegpt.race_leagues x join horsegpt.groups g on g.id = x.group_id where x.created_by = v_me), '[]'),
    'race_league_seats', coalesce((select jsonb_agg(jsonb_build_object('league', x.league_id, 'name', case when horsegpt.in_group(l.group_id) then g.name end, 'joined_on', x.joined_on, 'left_on', x.left_on)) from horsegpt.race_league_seats x join horsegpt.race_leagues l on l.id = x.league_id join horsegpt.groups g on g.id = l.group_id where x.user_id = v_me), '[]'),
    'scores_beside_the_judges', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.fan_scores x where x.user_id = v_me), '[]'));
end $$;
revoke all on function horsegpt.racing_my_data() from public, anon, authenticated;
