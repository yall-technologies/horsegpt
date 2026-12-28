-- Undoes 20261226200200. Alerts work as before: not for a moved date, not in the bell, no quiet hours, no morning summary.
drop trigger if exists calendar_events_record_alert on horsegpt.calendar_events;
drop function if exists horsegpt._record_date_alert();
drop trigger if exists event_reminders_picked_wins on horsegpt.event_reminders;
drop function if exists horsegpt._picked_alert_wins();
alter table horsegpt.event_reminders drop column if exists usual;
CREATE OR REPLACE FUNCTION "horsegpt"."care_tick"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare v_new int; v_cancel int; v_due int; v_inv int; v_safe int;
begin
  insert into horsegpt.care_notifications (user_id, kind, channel, reminder_id, event_id, occurs_at, title, due_at)
  select r.user_id, 'care_due', r.channel, r.id, e.id, o.occurs_at,
         left(coalesce((select coalesce(a.barn_name, a.name) || ': ' from horsegpt.animals a where a.id = e.animal_id), '') || e.title, 300),
         o.occurs_at - make_interval(mins => r.minutes_before)
  from horsegpt.event_reminders r
  join horsegpt.calendar_events e on e.id = r.event_id
  cross join lateral horsegpt._occurrences(e.starts_at, e.ends_at, e.tz, e.repeat_freq, e.repeat_interval, e.repeat_byday,
       e.repeat_count, e.repeat_until, now() - interval '1 hour' + make_interval(mins => r.minutes_before),
       now() + interval '26 hours' + make_interval(mins => r.minutes_before)) o
  where e.status = 'open'
    and o.occurs_at - make_interval(mins => r.minutes_before) >= now() - interval '1 hour'
    and not exists (select 1 from horsegpt.calendar_occurrences co
                    where co.event_id = e.id and co.occurs_at = o.occurs_at and (co.status <> 'open' or co.moved_to is not null))
    and horsegpt._event_can(r.user_id, e.created_by, e.barn_id, e.animal_id, e.area_code, e.assignees, e.visibility, false)
  on conflict do nothing;
  get diagnostics v_new = row_count;

  update horsegpt.care_notifications n set status = 'cancelled'
   where n.status in ('pending', 'due') and n.event_id is not null
     and (exists (select 1 from horsegpt.calendar_occurrences co
                  where co.event_id = n.event_id and co.occurs_at = n.occurs_at and (co.status <> 'open' or co.moved_to is not null))
          or exists (select 1 from horsegpt.calendar_events e where e.id = n.event_id and e.status <> 'open'));
  get diagnostics v_cancel = row_count;

  update horsegpt.care_notifications set status = 'due', marked_due_at = now()
   where status = 'pending' and due_at <= now();
  get diagnostics v_due = row_count;

  with o as (
    update horsegpt.client_invoices i set status = 'overdue'
     where i.status = 'sent' and i.due_on < current_date
    returning i.id, i.barn_id, i.client_user_id, i.number)
  insert into horsegpt.care_notifications (user_id, kind, channel, ref_id, title, due_at, status, marked_due_at)
  select u.uid, 'invoice_overdue', 'app', o.id, left('Invoice ' || coalesce(o.number, '') || ' is overdue', 300), now(), 'due', now()
  from o join horsegpt.profiles p on p.id = o.barn_id
  cross join lateral (values (p.owner_id), (o.client_user_id)) u(uid)
  on conflict do nothing;
  get diagnostics v_inv = row_count;

  v_safe := horsegpt_lockbox.safety_tick();
  return jsonb_build_object('queued', v_new, 'cancelled', v_cancel, 'due', v_due, 'invoice_notices', v_inv, 'safety_alerts', v_safe);
end $$;
CREATE OR REPLACE FUNCTION "horsegpt"."reminder_dismiss"("p_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  update horsegpt.care_notifications set status = 'seen'
   where id = p_id and user_id = (select auth.uid()) and status in ('due', 'sent', 'pending');
end $$;
create or replace function horsegpt.svc_notice_emails(p_limit integer)
returns table (id uuid, email text, title text, body text, link text)
language sql stable security definer set search_path = '' as $$
  select n.id, u.email, n.title, n.body, n.link
  from horsegpt.notifications n join auth.users u on u.id = n.user_id
  join horsegpt.accounts a on a.user_id = n.user_id and a.status = 'active'
  where n.email_state = 'pending' and n.read_at is null and u.email is not null and horsegpt.member_emails_on()
    and n.created_at > horsegpt.email_cutoff()
    and n.created_at <= now() - make_interval(mins => coalesce(horsegpt.setting_int('notice_email_wait_minutes'), 5))
  order by (n.category = 'safety') desc, n.created_at limit greatest(1, least(coalesce(p_limit, 100), 1000));
$$;
create or replace function horsegpt.queue_push()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not new.show_in_app or not horsegpt.phone_alerts_on() then return null; end if;
  insert into horsegpt_lockbox.push_queue (notification_id, device_id)
  select new.id, d.id from horsegpt.push_devices d
   where d.user_id = new.user_id
     and coalesce((select p.push from horsegpt.notification_prefs p where p.user_id = new.user_id and p.category = new.category), true)
     and (new.actor is null or not horsegpt.is_test_account(new.actor) or horsegpt.is_test_account(new.user_id))
  on conflict do nothing;
  return null;
end $$;
drop function if exists horsegpt.calendar_alerts_set(uuid, integer[], text[], boolean, uuid[]);
drop function if exists horsegpt.reminder_snooze(uuid, timestamptz);
drop function if exists horsegpt._morning_summaries();
drop function if exists horsegpt._day_count(uuid, timestamptz, timestamptz, boolean);
drop function if exists horsegpt._alerts_ring();
drop function if exists horsegpt._alert_open(uuid, uuid, timestamptz);
drop function if exists horsegpt._alert_bell(uuid, uuid, text, timestamptz);
drop function if exists horsegpt._alerts_queue();
drop function if exists horsegpt.my_alert_dates();
drop function if exists horsegpt._alert_date(uuid, timestamptz);
drop function if exists horsegpt._ring_at(timestamptz, boolean, text, integer);
alter table horsegpt.care_notifications drop column if exists rings;
