-- A second tap on Start check-in, after the answer to the first was lost, no longer starts a second check-in.
-- The phone sends the same key with every try. A try whose check-in is already running gets that same check-in back, with the newest picks.
-- Before this, the first check-in ran on with nobody able to end it, and later told the watchers the rider isn't back.
-- A try that was held up on the way and lands after a newer one is not used: it never changes the newer picks, and never starts a check-in the rider already ended.
-- Adds two empty columns and one function. The older three-part safety_start stays as it was, for pages still open from before.
-- Undo: supabase/undo/UNDO_20261225139940_horsegpt_safety_start_once.sql

alter table horsegpt_lockbox.safety_checkins add column start_key uuid, add column start_try integer;
comment on column horsegpt_lockbox.safety_checkins.start_key is 'Sent by the phone with every try of one Start, so a try whose answer was lost is not started twice.';
comment on column horsegpt_lockbox.safety_checkins.start_try is 'Which try of that Start this check-in holds: 1 for the first tap, 2 for the next. An older try that arrives late is not used.';

-- p_key has no default on purpose: a call with three parts can only mean the older function.
create function horsegpt.safety_start(p_expected_back timestamptz, p_watchers uuid[], p_animal uuid, p_key uuid, p_try integer)
returns table (id uuid, expected_back_at timestamptz) language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_new uuid; v_running uuid; v_try integer := coalesce(p_try, 0); v_newer record;
begin
  if p_key is null then return query select horsegpt.safety_start(p_expected_back, p_watchers, p_animal), p_expected_back; return; end if;
  -- Two tries of the same Start wait for each other.
  perform pg_advisory_xact_lock(hashtextextended(v_me::text || p_key::text, 0));
  -- A newer try got here first, so this one is late. The rider is told what is really on, or to tap again if nothing is.
  select c.id, c.expected_back_at, c.status into v_newer from horsegpt_lockbox.safety_checkins c
   where c.user_id = v_me and c.start_key = p_key and c.start_try > v_try order by c.start_try desc limit 1;
  if found then
    if v_newer.status <> 'active' then raise exception 'HG_LATE_TRY: a newer try was already used'; end if;
    return query select v_newer.id, v_newer.expected_back_at; return;
  end if;
  -- The older function holds every check on who may start, the time and the watchers.
  v_new := horsegpt.safety_start(p_expected_back, p_watchers, p_animal);
  -- Only a check-in still on, in its time and without a call for help, is taken up again.
  select c.id into v_running from horsegpt_lockbox.safety_checkins c
   where c.user_id = v_me and c.start_key = p_key and c.status = 'active' order by c.started_at desc limit 1 for update;
  if v_running is null then
    update horsegpt_lockbox.safety_checkins c set start_key = p_key, start_try = v_try where c.id = v_new;
    return query select v_new, p_expected_back; return;
  end if;
  delete from horsegpt_lockbox.safety_checkins c where c.id = v_new;
  update horsegpt_lockbox.safety_checkins c
     set expected_back_at = p_expected_back, watcher_ids = p_watchers, animal_id = p_animal, started_at = now(), start_try = v_try
   where c.id = v_running;
  return query select v_running, p_expected_back;
end $$;
revoke all on function horsegpt.safety_start(timestamptz, uuid[], uuid, uuid, integer) from public, anon;
grant execute on function horsegpt.safety_start(timestamptz, uuid[], uuid, uuid, integer) to authenticated, service_role;
