-- A second tap on Start check-in, after the answer to the first was lost, no longer starts a second check-in.
-- The phone sends the same key with every try. A try whose check-in is already running gets that same check-in back, with the newest picks.
-- Before this, the first check-in ran on with nobody able to end it, and later told the watchers the rider isn't back.
-- Adds one empty column and one function. The older three-part safety_start stays as it was, for pages still open from before.
-- Undo: supabase/undo/UNDO_20261225139940_horsegpt_safety_start_once.sql

alter table horsegpt_lockbox.safety_checkins add column start_key uuid;
comment on column horsegpt_lockbox.safety_checkins.start_key is 'Sent by the phone with every try of one Start, so a try whose answer was lost is not started twice.';

-- p_key has no default on purpose: a call with three parts can only mean the older function.
create function horsegpt.safety_start(p_expected_back timestamptz, p_watchers uuid[], p_animal uuid, p_key uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_new uuid; v_running uuid;
begin
  if p_key is null then return horsegpt.safety_start(p_expected_back, p_watchers, p_animal); end if;
  -- Two tries of the same Start wait for each other.
  perform pg_advisory_xact_lock(hashtextextended(v_me::text || p_key::text, 0));
  -- The older function holds every check on who may start, the time and the watchers.
  v_new := horsegpt.safety_start(p_expected_back, p_watchers, p_animal);
  -- Only a check-in still on, in its time and without a call for help, is taken up again.
  select id into v_running from horsegpt_lockbox.safety_checkins
   where user_id = v_me and start_key = p_key and status = 'active' order by started_at desc limit 1 for update;
  if v_running is null then
    update horsegpt_lockbox.safety_checkins set start_key = p_key where id = v_new;
    return v_new;
  end if;
  delete from horsegpt_lockbox.safety_checkins where id = v_new;
  update horsegpt_lockbox.safety_checkins
     set expected_back_at = p_expected_back, watcher_ids = p_watchers, animal_id = p_animal, started_at = now()
   where id = v_running;
  return v_running;
end $$;
revoke all on function horsegpt.safety_start(timestamptz, uuid[], uuid, uuid) from public, anon;
grant execute on function horsegpt.safety_start(timestamptz, uuid[], uuid, uuid) to authenticated, service_role;
