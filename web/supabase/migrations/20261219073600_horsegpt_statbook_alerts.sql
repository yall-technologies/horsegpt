-- StatBook alert delivery: Phase 3 Track C, W17 and W31 (alert kinds wired to the app's notifications, class coming
-- up, hold-until-watched, parent copy) and W32 (weekly digest). RS-34, RP-001 to RP-007. Alerts go through
-- horsegpt.notify(), so each member's own notification settings (category 'results', in-app and email) decide
-- what reaches them; every alert kind also has its own Admin switch (results_alert_<kind>, 20261219073300).
-- Additive: one new column, one new setting, new functions and one new trigger. Undo:
-- undo/UNDO_20261219073600_horsegpt_statbook_alerts.sql. Touches only horsegpt.

-- 1. Each follow picks how many minutes ahead "Class coming up" comes (one of the Admin list results_alert_lead_minutes).
alter table horsegpt.result_follows add column lead_minutes smallint check (lead_minutes is null or lead_minutes between 1 and 240);

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, nullable, label, category, unit) values
  ('results_alert_batch', '500'::jsonb, false, false, 'Most alerts one class-coming-up or digest run sends.', 'integer', 50, 20000, false, 'Alerts per run', 'Results', 'alerts')
on conflict (key) do nothing;

create function horsegpt.set_follow_lead(p_kind text, p_ref text, p_minutes int) returns void
  language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select s.value into v from horsegpt.system_settings s where s.key = 'results_alert_lead_minutes';
  if p_minutes is not null and not (coalesce(v, '[]'::jsonb) @> to_jsonb(p_minutes)) then
    raise exception 'HG_BAD_VALUE: pick one of the offered times' using errcode = '22023';
  end if;
  update horsegpt.result_follows set lead_minutes = p_minutes
   where member_id = (select auth.uid()) and target_kind = p_kind and target_ref = p_ref;
  if not found then raise exception 'HG_NOT_FOUND: follow it first' using errcode = '22023'; end if;
end $$;
alter function horsegpt.set_follow_lead(text, text, int) owner to postgres;
revoke all on function horsegpt.set_follow_lead(text, text, int) from public, anon;
grant execute on function horsegpt.set_follow_lead(text, text, int) to authenticated, service_role;

-- 2. Send one alert kind about one thing to everyone following the target (and each linked parent, as a copy). Once
--    per member, target, kind and subject (result_alert_log is the record). Hold-until-watched followers get "results
--    are in" without the placing, so nothing is spoiled. Server and triggers only.
create function horsegpt.results_send_alert(p_target_kind text, p_target_ref text, p_alert text, p_about text,
  p_title text, p_body text, p_link text) returns int
  language plpgsql security definer set search_path = '' as $$
declare t record; v_log uuid; v_sent int := 0; v_title text; v_body text;
begin
  if not horsegpt.results_switch_on('results_alerts') or not horsegpt.results_switch_on('results_alert_' || p_alert) then return 0; end if;
  for t in select * from horsegpt.alert_targets(p_target_kind, p_target_ref, p_alert) loop
    insert into horsegpt.result_alert_log (member_id, target_kind, target_ref, kind, about_ref)
    values (t.member_id, p_target_kind, left(p_target_ref, 200), p_alert, left(p_about, 200))
    on conflict do nothing returning id into v_log;
    continue when v_log is null;
    v_title := case when t.hold_until_watched and p_alert in ('results_up', 'placed') then 'Results are in. Watch first, then open.' else p_title end;
    v_body := case when t.hold_until_watched and p_alert in ('results_up', 'placed') then null else p_body end;
    if t.member_id <> t.for_member then v_title := 'For your child: ' || v_title; end if;
    perform horsegpt.notify(t.member_id, 'results', 'results_' || p_alert, left(v_title, 200), v_body, left(p_link, 300), null, 'result_alert', v_log);
    v_sent := v_sent + 1;
  end loop;
  return v_sent;
end $$;
alter function horsegpt.results_send_alert(text, text, text, text, text, text, text) owner to postgres;
revoke all on function horsegpt.results_send_alert(text, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function horsegpt.results_send_alert(text, text, text, text, text, text, text) to service_role;

-- 3. When a placing posts: Results posted for followers of the event, and Results posted / Placed for followers
--    of the horse or rider. Only placings members may see in general (event live, class shown, source on, nothing
--    suppressed); a follower who can't open it still lands on a page that says so.
create function horsegpt.results_alert_on_post() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare v_event text; v_ok boolean; v_link text; v_who text;
begin
  if new.status not in ('unofficial', 'official', 'corrected') then return new; end if;
  select e.name, (e.status <> 'draft' and e.hidden_at is null and (e.terms_cover_publishing or new.rider_opt_in)) into v_event, v_ok
    from horsegpt.events e where e.id = new.event_id;
  v_ok := coalesce(v_ok, false)
    and exists (select 1 from horsegpt.classes c where c.id = new.class_id and c.show_on_horsegpt and c.revoked_at is null)
    and (new.data_source_id is null or exists (select 1 from horsegpt.data_sources d where d.id = new.data_source_id and d.released and not d.killed))
    and not horsegpt.is_suppressed('result', new.id::text) and not horsegpt.is_suppressed('event', new.event_id::text);
  if not v_ok then return new; end if;
  v_link := '/results/live/' || new.event_id::text;
  perform horsegpt.results_send_alert('event', new.event_id::text, 'results_up', new.event_id::text, 'Results posted: ' || v_event, null, v_link);
  v_who := coalesce(new.horse_name, new.rider_name, 'A run you follow');
  if new.animal_id is not null then
    perform horsegpt.results_send_alert('horse', new.animal_id::text, 'results_up', new.id::text, v_who || ' ran at ' || v_event,
      coalesce(new.time_text, ''), v_link);
    if new.place is not null and (new.place = 1 or new.money_cents > 0) then
      perform horsegpt.results_send_alert('horse', new.animal_id::text, 'placed', new.id::text, v_who || ' placed ' || new.place || ' at ' || v_event, null, v_link);
    end if;
  end if;
  if new.rider_profile_id is not null then
    perform horsegpt.results_send_alert('rider', new.rider_profile_id::text, 'results_up', new.id::text,
      coalesce(new.rider_name, 'A rider you follow') || ' ran at ' || v_event, coalesce(new.time_text, ''), v_link);
    if new.place is not null and (new.place = 1 or new.money_cents > 0) then
      perform horsegpt.results_send_alert('rider', new.rider_profile_id::text, 'placed', new.id::text,
        coalesce(new.rider_name, 'A rider you follow') || ' placed ' || new.place || ' at ' || v_event, null, v_link);
    end if;
  end if;
  return new;
end $$;
alter function horsegpt.results_alert_on_post() owner to postgres;
revoke all on function horsegpt.results_alert_on_post() from public, anon, authenticated;
create trigger results_alert_on_post after insert on horsegpt.results for each row execute function horsegpt.results_alert_on_post();

-- 4. Class coming up (RP-003): run every few minutes by the server. For each followed horse or rider with an entry
--    whose ride time (else its class's program time) falls inside the follower's lead, one alert per entry.
create function horsegpt.results_class_alerts() returns int
  language plpgsql security definer set search_path = '' as $$
declare r record; v_sent int := 0; v_max int := horsegpt.results_setting_int('results_alert_batch');
begin
  for r in
    select en.id as entry_id, en.event_id, f.target_kind, f.target_ref, coalesce(en.horse_name, en.rider_name, 'Your follow') as who,
           c.name as class_name, coalesce(en.ride_at, s.starts_at) as at
      from horsegpt.result_follows f
      join horsegpt.entries en on en.scratched_at is null and (
           (f.target_kind = 'horse' and en.animal_id::text = f.target_ref) or (f.target_kind = 'rider' and en.rider_profile_id::text = f.target_ref))
      join horsegpt.classes c on c.id = en.class_id
      left join lateral (select min(es.starts_at) as starts_at from horsegpt.event_schedule es where es.class_id = en.class_id) s on true
     where 'class_approaching' = any (f.alert_kinds)
       and coalesce(en.ride_at, s.starts_at) between now() and now() + make_interval(mins => coalesce(f.lead_minutes,
           (select (s2.value ->> 0)::int from horsegpt.system_settings s2 where s2.key = 'results_alert_lead_minutes'), 0))
     group by 1, 2, 3, 4, 5, 6, 7
     limit v_max
  loop
    v_sent := v_sent + horsegpt.results_send_alert(r.target_kind, r.target_ref, 'class_approaching', r.entry_id::text,
      r.who || ': ' || coalesce(r.class_name, 'class') || ' is coming up', null, '/results/today');
  end loop;
  return v_sent;
end $$;
alter function horsegpt.results_class_alerts() owner to postgres;
revoke all on function horsegpt.results_class_alerts() from public, anon, authenticated;
grant execute on function horsegpt.results_class_alerts() to service_role;

-- 5. Weekly digest (W32): on the Admin digest day, one note per member who follows anything, counting the alerts of
--    the last 7 days. Email goes out only if the member keeps email on for Results (their notification settings).
create function horsegpt.results_digest() returns int
  language plpgsql security definer set search_path = '' as $$
declare r record; v_sent int := 0; v_week text := to_char(now(), 'IYYY_IW'); v_log uuid;
  v_max int := horsegpt.results_setting_int('results_alert_batch');
begin
  if not horsegpt.results_switch_on('results_digest') then return 0; end if;
  if trim(to_char(now(), 'FMDay')) <> coalesce((select s.value #>> '{}' from horsegpt.system_settings s where s.key = 'results_digest_day'), '') then
    return 0;
  end if;
  for r in
    select f.member_id, count(distinct f.id) as follows,
           (select count(*) from horsegpt.result_alert_log l where l.member_id = f.member_id and l.kind <> 'digest'
             and l.sent_at > now() - interval '7 days') as alerts
      from horsegpt.result_follows f where horsegpt.account_active(f.member_id)
     group by f.member_id limit v_max
  loop
    insert into horsegpt.result_alert_log (member_id, target_kind, target_ref, kind, about_ref)
    values (r.member_id, 'digest', 'week', 'digest', v_week) on conflict do nothing returning id into v_log;
    continue when v_log is null;
    perform horsegpt.notify(r.member_id, 'results', 'results_digest', 'Your week in results',
      r.alerts || ' updates from the ' || r.follows || ' horses, riders and events you follow.', '/results', null, 'result_alert', v_log);
    v_sent := v_sent + 1;
  end loop;
  return v_sent;
end $$;
alter function horsegpt.results_digest() owner to postgres;
revoke all on function horsegpt.results_digest() from public, anon, authenticated;
grant execute on function horsegpt.results_digest() to service_role;
