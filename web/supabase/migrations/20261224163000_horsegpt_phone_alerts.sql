-- Real alerts on a member's phone or computer, also when HorseGPT is closed. Every notice that already lands in the app's bell can go out;
-- the member turns it on per phone and picks the kinds. Additive. Undo: supabase/undo/UNDO_20261224163000_horsegpt_phone_alerts.sql
-- How it runs: a new notice queues one alert per phone, and the app's own sender (/api/push/send, called every minute by the
-- site's host, web/vercel.json) sends what is waiting. The database itself never calls out.
create table if not exists horsegpt.push_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- Only the phone makers' own push services. The server posts to this address, so nothing else may ever be stored here.
  endpoint text not null unique check (char_length(endpoint) <= 1000 and endpoint ~
    '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)/'),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_=-]{80,100}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_=-]{20,30}$'),
  label text not null check (char_length(label) between 1 and 60),
  last_sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists idx_push_devices_user on horsegpt.push_devices (user_id);
alter table horsegpt.push_devices enable row level security;
alter table horsegpt.push_devices force row level security;
create policy push_devices_mine on horsegpt.push_devices for select to authenticated using (user_id = (select auth.uid()));
revoke all on horsegpt.push_devices from public, anon, authenticated;
grant select (id, user_id, label, last_sent_at, created_at) on horsegpt.push_devices to authenticated;
grant select, insert, update, delete on horsegpt.push_devices to service_role;

create table if not exists horsegpt_lockbox.push_queue (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid not null references horsegpt.notifications (id) on delete cascade,
  device_id uuid not null references horsegpt.push_devices (id) on delete cascade,
  tries integer not null default 0,
  next_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (notification_id, device_id)
);
create index if not exists idx_push_queue_due on horsegpt_lockbox.push_queue (next_at);
create index if not exists idx_push_queue_device on horsegpt_lockbox.push_queue (device_id);
alter table horsegpt_lockbox.push_queue enable row level security;
alter table horsegpt_lockbox.push_queue force row level security;
revoke all on horsegpt_lockbox.push_queue from public, anon, authenticated;

-- One row: the app's own signing keys, made by the server the first time they're needed.
create table if not exists horsegpt_lockbox.push_keys (
  id uuid primary key default gen_random_uuid(),
  only_one boolean not null default true unique check (only_one),
  public_key text,
  private_key text
);
alter table horsegpt_lockbox.push_keys enable row level security;
alter table horsegpt_lockbox.push_keys force row level security;
revoke all on horsegpt_lockbox.push_keys from public, anon, authenticated;
insert into horsegpt_lockbox.push_keys default values on conflict (only_one) do nothing;

alter table horsegpt.notification_prefs add column if not exists push boolean not null default true;
comment on column horsegpt.notification_prefs.push is 'Also alert this member''s phones. Does nothing until they turn alerts on for a phone.';
grant select (push), insert (push), update (push) on horsegpt.notification_prefs to authenticated;

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('phone_alerts', '"off"'::jsonb, false, true, 'on: members can turn alerts on for a phone, and notices go there too. off: nothing is sent and no screen offers it. Turn it on only once the timer that sends them is running.', 'text', null, null, 3, false, 'Phone alerts', 'Notifications', null),
  ('phone_alert_give_up_minutes', '60'::jsonb, false, true, 'An alert that couldn''t be sent for this long is dropped. It stays in the app.', 'integer', 1, 1440, null, false, 'Give up on a phone alert after', 'Notifications', 'minutes'),
  ('phone_alert_devices_max', '20'::jsonb, false, true, 'The most phones and computers one member can get alerts on.', 'integer', 1, 100, null, false, 'Phones per member', 'Notifications', 'phones')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'app-shell', s.category, s.value_kind,
       case when s.value_kind = 'integer' then jsonb_build_object('min', s.min_value, 'max', s.max_value) else jsonb_build_object('max_length', s.max_length) end,
       s.unit, s.label, s.description, 'medium'
  from horsegpt.system_settings s where s.key in ('phone_alerts', 'phone_alert_give_up_minutes', 'phone_alert_devices_max')
on conflict (key) do nothing;

create or replace function horsegpt.phone_alerts_on()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select value #>> '{}' from horsegpt.system_settings where key = 'phone_alerts'), 'off') = 'on';
$$;

-- Turns alerts on for this phone. A phone that changes hands moves to whoever is signed in on it now.
create or replace function horsegpt.push_device_save(p_endpoint text, p_p256dh text, p_auth text, p_label text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid;
begin
  if v_me is null or not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if (select count(*) from horsegpt.push_devices where user_id = v_me and endpoint <> p_endpoint) >= horsegpt.setting_int('phone_alert_devices_max', 20) then
    raise exception 'HG_TOO_MANY: turn alerts off on a phone you no longer use first' using errcode = '54000';
  end if;
  delete from horsegpt.push_devices where endpoint = p_endpoint and user_id <> v_me;
  insert into horsegpt.push_devices (user_id, endpoint, p256dh, auth, label)
  values (v_me, p_endpoint, p_p256dh, p_auth, left(coalesce(nullif(btrim(p_label), ''), 'This device'), 60))
  on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, label = excluded.label
  returning id into v_id;
  return v_id;
end $$;

create or replace function horsegpt.push_device_remove(p_endpoint text)
returns void language sql security definer set search_path = '' as $$
  delete from horsegpt.push_devices where endpoint = p_endpoint and user_id = (select auth.uid());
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
create trigger notifications_push after insert on horsegpt.notifications for each row execute function horsegpt.queue_push();

-- The first caller's keys are kept for good; everyone gets the kept ones back.
create or replace function horsegpt.svc_push_keys(p_public text default null, p_private text default null)
returns table (public_key text, private_key text) language plpgsql security definer set search_path = '' as $$
begin
  if p_public is not null and p_private is not null then
    update horsegpt_lockbox.push_keys k set public_key = p_public, private_key = p_private where k.public_key is null;
  end if;
  return query select k.public_key, k.private_key from horsegpt_lockbox.push_keys k where k.public_key is not null;
end $$;

-- Hands out what is due and books the next try, so two senders never send the same alert and a crash loses nothing.
-- A notice already read, or too old to matter, is let go first.
create or replace function horsegpt.svc_push_claim(p_limit integer)
returns table (id uuid, endpoint text, p256dh text, auth text, notification_id uuid, title text, body text, link text)
language plpgsql security definer set search_path = '' as $$
begin
  delete from horsegpt_lockbox.push_queue q
   where q.created_at < now() - make_interval(mins => coalesce(horsegpt.setting_int('phone_alert_give_up_minutes'), 60));
  if not horsegpt.phone_alerts_on() then return; end if;
  delete from horsegpt_lockbox.push_queue q using horsegpt.notifications n where n.id = q.notification_id and n.read_at is not null;
  return query
  with due as (
    select q.id from horsegpt_lockbox.push_queue q where q.next_at <= now() order by q.created_at limit p_limit for update skip locked
  ), booked as (
    update horsegpt_lockbox.push_queue q set tries = q.tries + 1, next_at = now() + make_interval(mins => 1 + q.tries * q.tries)
      from due where q.id = due.id returning q.id, q.device_id, q.notification_id
  )
  select b.id, d.endpoint, d.p256dh, d.auth, n.id, n.title, left(n.body, 240), n.link
    from booked b join horsegpt.push_devices d on d.id = b.device_id join horsegpt.notifications n on n.id = b.notification_id;
end $$;

-- sent: done. refused: the phone's push service refused this one alert. gone: that phone turned alerts off, so forget it.
create or replace function horsegpt.svc_push_result(p_id uuid, p_result text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_device uuid;
begin
  if p_result not in ('sent', 'refused', 'gone') then raise exception 'HG_BAD_RESULT' using errcode = '22023'; end if;
  delete from horsegpt_lockbox.push_queue where id = p_id returning device_id into v_device;
  if p_result = 'gone' then delete from horsegpt.push_devices where id = v_device;
  elsif p_result = 'sent' then update horsegpt.push_devices set last_sent_at = now() where id = v_device; end if;
end $$;

revoke all on function horsegpt.phone_alerts_on(), horsegpt.queue_push(), 
  horsegpt.svc_push_keys(text, text), horsegpt.svc_push_claim(integer), horsegpt.svc_push_result(uuid, text),
  horsegpt.push_device_save(text, text, text, text), horsegpt.push_device_remove(text) from public, anon, authenticated;
grant execute on function horsegpt.push_device_save(text, text, text, text), horsegpt.push_device_remove(text) to authenticated;
grant execute on function horsegpt.svc_push_keys(text, text), horsegpt.svc_push_claim(integer), horsegpt.svc_push_result(uuid, text) to service_role;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('push_devices', 'id', '{id}', 'device_sensor', 'push_device', null, null, 'user_id', 'belongs_to', true, true, 'Phones with alerts on, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger push_devices_node after delete on horsegpt.push_devices for each row execute function core.sync_node_trigger();
