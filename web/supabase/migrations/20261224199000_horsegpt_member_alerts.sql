-- Tells members what they asked to hear about: new results, a horse's Coggins running out, and a page that may be theirs. Also sends
-- the emails members ticked in Notification settings, which were kept in line and never sent. Uses the phone alert sender (163000).
-- Additive. Marks notices from before today as not to be emailed; changes no other saved row.
-- Undo: supabase/undo/UNDO_20261224199000_horsegpt_member_alerts.sql

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('notice_emails', '"on"'::jsonb, false, true, 'on: notices also go by email to members who ticked Email for that kind. off: no notice is emailed.', 'text', null, null, 3, false, 'Notice emails', 'Notifications', null),
  ('notice_email_wait_minutes', '5'::jsonb, false, true, 'How long to wait before emailing a notice. One read in the app by then isn''t emailed.', 'integer', 0, 1440, null, false, 'Wait before emailing a notice', 'Notifications', 'minutes'),
  ('notice_email_give_up_hours', '24'::jsonb, false, true, 'An email that couldn''t be sent for this long is dropped. The notice stays in the app.', 'integer', 1, 168, null, false, 'Give up on a notice email after', 'Notifications', 'hours'),
  ('coggins_alert_days', '30'::jsonb, false, true, 'The first notice before a horse''s Coggins runs out.', 'integer', 1, 120, null, false, 'First Coggins notice', 'Notifications', 'days'),
  ('coggins_alert_again_days', '7'::jsonb, false, true, 'The second and last notice before a horse''s Coggins runs out. 0: no second one.', 'integer', 0, 60, null, false, 'Second Coggins notice', 'Notifications', 'days')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'app-shell', s.category, s.value_kind,
       case when s.value_kind = 'integer' then jsonb_build_object('min', s.min_value, 'max', s.max_value) else jsonb_build_object('max_length', s.max_length) end,
       s.unit, s.label, s.description, 'medium'
  from horsegpt.system_settings s
 where s.key in ('notice_emails', 'notice_email_wait_minutes', 'notice_email_give_up_hours', 'coggins_alert_days', 'coggins_alert_again_days')
on conflict (key) do nothing;

-- ------------------------------------------------------------------ emails
alter table horsegpt.notifications add column if not exists email_tries smallint not null default 0;
alter table horsegpt.notifications add column if not exists email_next_at timestamptz;
comment on column horsegpt.notifications.email_next_at is 'Not before this time: the next try at emailing the notice.';
-- Nobody gets a pile of old news the day this starts.
update horsegpt.notifications set email_state = 'none' where email_state = 'pending';

create or replace function horsegpt.notice_emails_on()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select value #>> '{}' from horsegpt.system_settings where key = 'notice_emails'), 'on') <> 'off';
$$;

create or replace function horsegpt.notice_email_due(n horsegpt.notifications)
returns boolean language sql stable security definer set search_path = '' as $$
  select n.email_state = 'pending' and n.created_at <= now() - make_interval(mins => horsegpt.setting_int('notice_email_wait_minutes', 5))
     and coalesce(n.email_next_at, '-infinity'::timestamptz) <= now();
$$;

-- Hands out what is due and books the next try, so two senders never send the same email and a crash loses nothing.
create or replace function horsegpt.svc_email_claim(p_limit integer)
returns table (id uuid, email text, title text, body text, link text)
language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.notice_emails_on() then return; end if;
  -- Read already, or from a test account to a real member: no email.
  update horsegpt.notifications n set email_state = 'none'
   where n.email_state = 'pending' and (n.read_at is not null
     or (n.actor is not null and horsegpt.is_test_account(n.actor) and not horsegpt.is_test_account(n.user_id)));
  update horsegpt.notifications n set email_state = 'failed'
   where n.email_state = 'pending' and (n.created_at < now() - make_interval(hours => horsegpt.setting_int('notice_email_give_up_hours', 24))
     or not horsegpt.account_active(n.user_id)
     or not exists (select 1 from auth.users u where u.id = n.user_id and u.email is not null and u.email <> ''));
  return query
  with due as (
    select n.id from horsegpt.notifications n where n.email_state = 'pending' and horsegpt.notice_email_due(n)
     order by n.created_at limit greatest(1, least(coalesce(p_limit, 50), 500)) for update skip locked
  ), booked as (
    update horsegpt.notifications n set email_tries = n.email_tries + 1, email_next_at = now() + make_interval(mins => 5 * (1 + n.email_tries * n.email_tries))
      from due where n.id = due.id returning n.id, n.user_id, n.title, n.body, n.link
  )
  select b.id, u.email::text, b.title, b.body, b.link from booked b join auth.users u on u.id = b.user_id;
end $$;

create or replace function horsegpt.svc_email_result(p_id uuid, p_result text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_result not in ('sent', 'failed') then raise exception 'HG_BAD_RESULT' using errcode = '22023'; end if;
  update horsegpt.notifications set email_state = p_result where id = p_id and email_state = 'pending';
end $$;

-- The minute check now also wakes the sender for an email that is due.
create or replace function horsegpt.push_tick()
returns text language plpgsql security definer set search_path = '' as $$
begin
  delete from horsegpt_lockbox.push_queue where created_at < now() - make_interval(mins => coalesce(horsegpt.setting_int('phone_alert_give_up_minutes'), 60));
  if (horsegpt.phone_alerts_on() and exists (select 1 from horsegpt_lockbox.push_queue where next_at <= now()))
     or (horsegpt.notice_emails_on() and exists (select 1 from horsegpt.notifications n where n.email_state = 'pending' and horsegpt.notice_email_due(n))) then
    return horsegpt.push_wake();
  end if;
  return 'idle';
end $$;

-- ------------------------------------------------------------------ new results
-- Who hears about new results at an event, and why. Owners always may; everyone else only when members can see those results.
-- result_public_ok asks about the person signed in, and here nobody is, so the same conditions are read without one.
create or replace function horsegpt.new_result_listeners(p_upload uuid, p_class uuid)
returns table (user_id uuid, reason text, horse text) language sql stable security definer set search_path = '' as $$
  with r as (
    select x.*, e.producer_profile_id,
           c.show_on_horsegpt and c.revoked_at is null and e.status <> 'draft' and (e.terms_cover_publishing or x.rider_opt_in)
             and (x.data_source_id is null or exists (select 1 from horsegpt.data_sources d where d.id = x.data_source_id and d.released and not d.killed))
             and not exists (select 1 from horsegpt.animals a where a.id = x.animal_id and (a.visibility = 'private' or a.hidden_at is not null))
             and not exists (select 1 from horsegpt.profiles p where p.id = x.rider_profile_id and (p.visibility = 'private' or p.hidden_at is not null))
             and not horsegpt.is_suppressed('result', x.id::text) and not horsegpt.is_suppressed('event', x.event_id::text) as open
      from horsegpt.results x join horsegpt.events e on e.id = x.event_id join horsegpt.classes c on c.id = x.class_id
     where x.status in ('official', 'corrected') and ((p_upload is not null and x.upload_id = p_upload) or (p_class is not null and x.class_id = p_class))
  ), heard as (
    select a.owner_id as uid, 1 as rank, 'horse' as why, a.name as horse from r join horsegpt.animals a on a.id = r.animal_id
    union all select p.owner_id, 2, 'rider', null from r join horsegpt.profiles p on p.id = r.rider_profile_id
    union all select w.owner_id, 3, 'watch', null from r join horsegpt.watches w
      on (w.animal_id = r.animal_id or w.profile_id = r.rider_profile_id or w.event_id = r.event_id)
      where r.open and w.channel <> 'none' and w.alert_kinds && array['results', 'new_results']
    union all select f.follower, 4, 'follow', null from r join horsegpt.follows f on f.alerts and (
        (f.target_kind = 'profile' and f.target_id in (r.rider_profile_id, r.producer_profile_id))
        or (f.target_kind = 'animal' and f.target_id = r.animal_id) or (f.target_kind = 'event' and f.target_id = r.event_id))
      where r.open
  )
  select distinct on (h.uid) h.uid, h.why, h.horse from heard h where h.uid is not null order by h.uid, h.rank, h.horse;
$$;

-- One notice per member and event a day, however many classes come in.
create or replace function horsegpt.tell_new_results()
returns trigger language plpgsql security definer set search_path = '' as $$
declare e horsegpt.events%rowtype; r record; v_class uuid; v_upload uuid; v_actor uuid := (select auth.uid());
begin
  if tg_table_name = 'classes' then v_class := new.id; else v_upload := new.id; v_actor := coalesce(new.published_by, v_actor); end if;
  select * into e from horsegpt.events where id = new.event_id;
  if not found or e.hidden_at is not null then return null; end if;
  for r in select * from horsegpt.new_result_listeners(v_upload, v_class) loop
    continue when exists (select 1 from horsegpt.notifications n where n.user_id = r.user_id and n.kind = 'new_results' and n.ref_id = e.id
                            and n.created_at > now() - interval '1 day');
    perform horsegpt.notify(r.user_id, 'results_alerts', 'new_results',
      left(case when r.reason = 'horse' then 'New results for ' || r.horse || ' at ' || e.name else 'Results are in for ' || e.name end, 200),
      null, '/events/' || e.slug, v_actor, 'event', e.id);
  end loop;
  return null;
exception when others then
  raise warning 'new result notices: %', sqlerrm; -- never stops the results themselves
  return null;
end $$;
drop trigger if exists result_uploads_tell on horsegpt.result_uploads;
create trigger result_uploads_tell after update of status on horsegpt.result_uploads
  for each row when (new.status = 'published' and old.status is distinct from new.status) execute function horsegpt.tell_new_results();
drop trigger if exists classes_tell_results on horsegpt.classes;
create trigger classes_tell_results after update of status, show_on_horsegpt on horsegpt.classes
  for each row when (new.status in ('results_in', 'final')
    and (old.status is distinct from new.status or (new.show_on_horsegpt and not old.show_on_horsegpt))) execute function horsegpt.tell_new_results();

-- ------------------------------------------------------------------ once a day
create or replace function horsegpt.run_member_alerts()
returns integer language plpgsql security definer set search_path = '' as $$
declare v_n integer := 0; r record; v_first integer := horsegpt.setting_int('coggins_alert_days', 30); v_again integer := horsegpt.setting_int('coggins_alert_again_days', 7);
begin
  -- The newest test counts, the same way the show gate reads it.
  for r in
    select x.*, case when x.runs_out - current_date <= v_again then 'coggins_last_call' else 'coggins_running_out' end as kind
      from (select a.owner_id, a.id as animal_id, coalesce(a.barn_name, a.name) as horse, c.id as record_id, c.runs_out
              from horsegpt.animals a
              cross join lateral (select c1.id, coalesce(c1.expires_on, c1.next_due_on, (c1.occurred_on + interval '12 months')::date) as runs_out
                                    from horsegpt.care_records c1 where c1.animal_id = a.id and c1.kind = 'coggins'
                                   order by c1.occurred_on desc, c1.created_at desc limit 1) c
             where a.hidden_at is null and c.runs_out between current_date and current_date + v_first) x
  loop
    continue when exists (select 1 from horsegpt.notifications n where n.user_id = r.owner_id and n.ref_id = r.record_id and n.kind = r.kind);
    if horsegpt.notify(r.owner_id, 'reminders', r.kind, left(r.horse || '''s Coggins runs out ' || to_char(r.runs_out, 'FMMon FMDD'), 200),
         'Shows and travel ask for a current one. Add the new test when you have it.', '/care/' || r.animal_id, null, 'care_record', r.record_id) is not null then
      v_n := v_n + 1;
    end if;
  end loop;
  -- A rider page nobody has claimed, with exactly the member's own name. They decide; nothing is claimed for them.
  for r in
    select a.user_id, p.id, p.slug from horsegpt.profiles p
      join horsegpt.accounts a on lower(btrim(p.name)) = lower(btrim(a.first_name) || ' ' || btrim(a.last_name))
     where p.claim_status = 'unclaimed' and p.kind = 'rider' and p.hidden_at is null and p.visibility <> 'private' and not p.is_minor
       and a.status = 'active' and horsegpt.is_test_account(a.user_id) = horsegpt.is_test_account(p.owner_id)
       and not exists (select 1 from horsegpt.page_claims c where c.page_id = p.id and c.claimant = a.user_id)
       and not exists (select 1 from horsegpt.notifications n where n.user_id = a.user_id and n.kind = 'page_may_be_yours' and n.ref_id = p.id)
  loop
    if horsegpt.notify(r.user_id, 'account', 'page_may_be_yours', 'A rider page has your name. Is it yours?', 'If it is, claim it and its results are yours to keep.',
         '/profiles/' || r.slug, null, 'profile', r.id) is not null then v_n := v_n + 1; end if;
  end loop;
  return v_n;
end $$;

revoke all on function horsegpt.notice_emails_on(), horsegpt.notice_email_due(horsegpt.notifications), horsegpt.svc_email_claim(integer), horsegpt.svc_email_result(uuid, text),
  horsegpt.push_tick(), horsegpt.new_result_listeners(uuid, uuid), horsegpt.tell_new_results(), horsegpt.run_member_alerts() from public, anon, authenticated;
grant execute on function horsegpt.svc_email_claim(integer), horsegpt.svc_email_result(uuid, text) to service_role;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('horsegpt-member-alerts', '20 15 * * *', 'select horsegpt.run_member_alerts()');
  end if;
end $$;
