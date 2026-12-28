-- What Events and Entries keeps about a member, for "Download my data". The functions it shares with other apps are in 20261226209000. Additive.
-- Undo: web/supabase/undo/UNDO_20261226202950_horsegpt_events_joined.sql
-- What Events and Entries keeps about the signed-in member. Another person shows by name, never by id. Staff decisions, card company ids, a timer's key and
-- who took the money at the office stay out.
create or replace function horsegpt.events_my_data() returns jsonb
language plpgsql stable security definer set search_path to '' as $$
declare v_me uuid := (select auth.uid()); who constant text[] := array['user_id', 'asked_by', 'answered_by', 'sent_by', 'decided_by', 'from_user', 'to_user', 'payer_id', 'taken_by', 'office_id', 'paired_by', 'added_by'];
begin
  if v_me is null then return '{}'; end if;
  return jsonb_build_object(
    'shows_entered_elsewhere', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.outside_entries x where x.user_id = v_me), '[]'),
    'class_waiting_lists', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.event_waitlist x where x.user_id = v_me), '[]'),
    'arena_reviews', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.event_venue_reviews x where x.user_id = v_me), '[]'),
    'event_questions_asked', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.event_questions x where x.asked_by = v_me), '[]'),
    'event_questions_answered', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.event_questions x where x.answered_by = v_me and x.asked_by is distinct from v_me), '[]'),
    'event_corrections_sent', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.event_edits x where x.sent_by = v_me), '[]'),
    'event_corrections_agreed_with', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.event_edit_votes x where x.user_id = v_me), '[]'),
    'event_invites', coalesce((select jsonb_agg(to_jsonb(x) - who || jsonb_build_object('from', horsegpt.display_name(x.from_user), 'to', horsegpt.display_name(x.to_user))) from horsegpt.event_invites x where v_me in (x.from_user, x.to_user)), '[]'),
    'team_partners', coalesce((select jsonb_agg(to_jsonb(x) - who || jsonb_build_object('from', horsegpt.display_name(x.from_user), 'to', horsegpt.display_name(x.to_user))) from horsegpt.event_partners x where v_me in (x.from_user, x.to_user)), '[]'))
  || jsonb_build_object(
    'event_card_payments', coalesce((select jsonb_agg(to_jsonb(x) - who - 'stripe_session_id' - 'payment_intent') from horsegpt.event_payments x where x.payer_id = v_me), '[]'),
    'event_office_payments', coalesce((select jsonb_agg(to_jsonb(x) - who - 'ledger_id') from horsegpt.event_office_payments x where x.payer_id = v_me), '[]'),
    'event_credits', coalesce((select jsonb_agg(to_jsonb(x) - who || jsonb_build_object('office', horsegpt.display_name(x.office_id))) from horsegpt.event_credits x where x.user_id = v_me), '[]'),
    'entry_requests', coalesce((select jsonb_agg(to_jsonb(x) - who || jsonb_build_object('from', horsegpt.display_name(x.from_user), 'to', horsegpt.display_name(x.to_user))) from horsegpt.entry_requests x where v_me in (x.from_user, x.to_user)), '[]'),
    'arenas_and_shows_followed', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.event_follows x where x.user_id = v_me), '[]'),
    'season_budgets', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.event_season_budgets x where x.user_id = v_me), '[]'),
    'timers_paired', coalesce((select jsonb_agg(to_jsonb(x) - who - 'key_hash') from horsegpt.event_timers x where x.paired_by = v_me), '[]'),
    'my_run_videos', coalesce((select jsonb_agg(jsonb_build_object('entry_id', x.entry_id, 'link', x.url, 'price_cents', x.price_cents, 'added_at', x.created_at)) from horsegpt.run_clips x join horsegpt.entries e on e.id = x.entry_id where e.entrant_id = v_me), '[]'),
    'my_run_times', coalesce((select jsonb_agg(jsonb_build_object('entry_id', x.entry_id, 'kind', x.kind, 'split_no', x.split_no, 'seconds', x.seconds, 'read_at', x.read_at) order by x.created_at) from horsegpt.timer_reads x join horsegpt.entries e on e.id = x.entry_id where e.entrant_id = v_me), '[]'));
end $$;
revoke all on function horsegpt.events_my_data() from public, anon, authenticated;
