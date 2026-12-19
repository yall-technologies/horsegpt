-- StatBook automatic checks on member-added runs: Phase 3 Track C, W44 (RS-45, ST-113). A new run is checked against the
-- admin's auto_check_rules list (results_lists, 20261219073000); each rule that fits adds a review row of kind 'auto' with
-- the reason, the run goes to review (pending) like a flagged run, and the rider gets one notice saying why.
-- Rules (all numbers live in the rule's extra, edited on Admin Studio):
--   impossible_time  time under the floor for its event type (extra.floors: match words in discipline/class/event, seconds),
--                    or more than extra.record_margin_seconds under the fastest verified run of that type once
--                    extra.record_min_runs verified runs exist
--   duplicate        the same rider already added this horse, event, date and time
--   wrong_division   a division like '2D' that doesn't fit the fastest other run in the same class (extra.split_seconds per division)
--   pay_mismatch     money with no place, or more money than a better place in the same class was paid
-- Switch results_auto_checks off: no automatic checks; people review only. An admin decision clears the hold.
-- Additive. Undo: undo/UNDO_20261219074100_horsegpt_statbook_auto_checks.sql. Touches only horsegpt.

create function horsegpt.run_time_seconds(p_seconds numeric, p_text text) returns numeric
  language sql immutable set search_path = '' as $$
  select coalesce(p_seconds, case when btrim(coalesce(p_text, '')) ~ '^[0-9]{1,3}([.][0-9]{1,3})?$' then btrim(p_text)::numeric end);
$$;
alter function horsegpt.run_time_seconds(numeric, text) owner to postgres;

-- Reasons a run fails the enabled rules, in the list's order (empty when it passes or the switch is off).
create function horsegpt.run_auto_reasons(p_run uuid) returns table (rule text, reason text)
  language plpgsql stable security definer set search_path = '' as $$
declare r horsegpt.app_runs%rowtype; l record; t numeric; words text; f jsonb; best numeric; n int; d int; split numeric;
begin
  if not horsegpt.results_switch_on('results_auto_checks') then return; end if;
  select * into r from horsegpt.app_runs where id = p_run;
  if not found then return; end if;
  t := horsegpt.run_time_seconds(r.time_seconds, r.time_text);
  words := lower(concat_ws(' ', r.discipline, r.class_name, r.event_name, r.division));
  for l in select * from horsegpt.results_lists where list_key = 'auto_check_rules' and enabled order by sort loop
    if l.item_key = 'impossible_time' and t is not null and t > 0 then
      for f in select * from jsonb_array_elements(coalesce(l.extra -> 'floors', '[]'::jsonb)) loop
        if position(lower(f ->> 'match') in words) > 0 and t < (f ->> 'seconds')::numeric then
          rule := l.item_key; reason := format('%s s is faster than any %s run on record.', t, f ->> 'match'); return next; exit;
        end if;
      end loop;
      if r.discipline is not null and l.extra ? 'record_min_runs' then
        select min(horsegpt.run_time_seconds(x.time_seconds, x.time_text)), count(*) into best, n from horsegpt.app_runs x
         where x.id <> r.id and x.verification = 'verified' and lower(x.discipline) = lower(r.discipline);
        if n >= (l.extra ->> 'record_min_runs')::int and t < best - coalesce((l.extra ->> 'record_margin_seconds')::numeric, 0) then
          rule := l.item_key; reason := format('%s s beats the fastest verified %s run (%s s) by too much.', t, r.discipline, best); return next;
        end if;
      end if;
    elsif l.item_key = 'duplicate' and exists (
        select 1 from horsegpt.app_runs x where x.id <> r.id and x.owner_id = r.owner_id and x.run_on = r.run_on
          and lower(coalesce(x.horse_name, '')) = lower(coalesce(r.horse_name, '')) and lower(coalesce(x.event_name, '')) = lower(coalesce(r.event_name, ''))
          and coalesce(horsegpt.run_time_seconds(x.time_seconds, x.time_text), -1) = coalesce(t, -1)) then
      rule := l.item_key; reason := 'You already added this horse, event, date and time.'; return next;
    elsif l.item_key = 'wrong_division' and t is not null and r.division ~* '^[1-9]d$' then
      split := coalesce((l.extra ->> 'split_seconds')::numeric, 0);
      select min(horsegpt.run_time_seconds(x.time_seconds, x.time_text)) into best from horsegpt.app_runs x
       where x.id <> r.id and x.run_on = r.run_on and lower(coalesce(x.event_name, '')) = lower(coalesce(r.event_name, ''))
         and lower(coalesce(x.class_name, '')) = lower(coalesce(r.class_name, '')) and x.verification <> 'rejected';
      if split > 0 and best is not null then
        d := greatest(floor((t - best) / split)::int + 1, 1);
        if d <> left(r.division, 1)::int then
          rule := l.item_key; reason := format('%s s is in the %sD by the fastest time in this class (%s s), not the %s.', t, d, best, upper(r.division)); return next;
        end if;
      end if;
    elsif l.item_key = 'pay_mismatch' and coalesce(r.money_cents, 0) > 0 then
      if r.place is null then
        rule := l.item_key; reason := 'Money is listed without a place.'; return next;
      elsif exists (select 1 from horsegpt.app_runs x where x.id <> r.id and x.run_on = r.run_on and x.verification <> 'rejected'
          and lower(coalesce(x.event_name, '')) = lower(coalesce(r.event_name, '')) and lower(coalesce(x.class_name, '')) = lower(coalesce(r.class_name, ''))
          and coalesce(x.division, '') = coalesce(r.division, '') and x.place < r.place and coalesce(x.money_cents, 0) < r.money_cents) then
        rule := l.item_key; reason := 'This place was paid more than a better place in the same class.'; return next;
      end if;
    end if;
  end loop;
end $$;
alter function horsegpt.run_auto_reasons(uuid) owner to postgres;
revoke all on function horsegpt.run_auto_reasons(uuid) from public, anon, authenticated;

create function horsegpt.app_runs_auto_check() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare a record; v_why text := '';
begin
  for a in select * from horsegpt.run_auto_reasons(new.id) loop
    insert into horsegpt.result_reviews (run_id, kind, member_id, note) values (new.id, 'auto', new.owner_id, left('Automatic check: ' || a.reason, 1000));
    v_why := v_why || case when v_why = '' then '' else ' ' end || a.reason;
  end loop;
  if v_why <> '' then
    perform horsegpt.run_review_apply(new.id);
    perform horsegpt.notify(new.owner_id, 'results', 'results_auto_check', 'Your run is waiting for a check',
      left(v_why || ' A reviewer will look at it. You can appeal from Review.', 1000), '/results/review', null, 'app_run', new.id);
  end if;
  return null;
end $$;
alter function horsegpt.app_runs_auto_check() owner to postgres;
revoke all on function horsegpt.app_runs_auto_check() from public, anon, authenticated;
create trigger app_runs_auto_check after insert on horsegpt.app_runs for each row execute function horsegpt.app_runs_auto_check();

-- The rider's own runs held by an automatic check, with the reasons (Review screen).
create function horsegpt.my_held_runs(p_limit int) returns table (run_id uuid, event_name text, run_on date, time_text text, reasons text[])
  language sql stable security definer set search_path = '' as $$
  select r.id, r.event_name, r.run_on, r.time_text, array_agg(v.note order by v.created_at)
    from horsegpt.app_runs r join horsegpt.result_reviews v on v.run_id = r.id and v.kind = 'auto'
   where r.owner_id = (select auth.uid()) and r.verification = 'pending'
   group by r.id order by r.run_on desc limit least(greatest(coalesce(p_limit, 1), 1), 100);
$$;
alter function horsegpt.my_held_runs(int) owner to postgres;
revoke all on function horsegpt.my_held_runs(int) from public, anon;
grant execute on function horsegpt.my_held_runs(int) to authenticated, service_role;
