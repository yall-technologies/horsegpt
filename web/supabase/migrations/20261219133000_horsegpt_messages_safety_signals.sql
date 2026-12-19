-- Messages (BarnLine) change file M19: safety signals (BarnLine spec v2 BL-34, B-078 to B-081; build package W34).
-- Information only: nothing here blocks anyone on its own.
--   1. New-chat safety card (dm_new_chat_card): month and year they joined, people you both follow, groups in common,
--      who follows whom, and the location notice. Shown in a 1:1 chat while it is new (messages_safety_card_days).
--   2. Block and report in one tap (dm_block_and_report): files the report through Trust and Safety's report_item and
--      adds the block, together.
--   3. Location notice for horse-sale scams: when a member sends from outside the home countries set in Admin, only a
--      yes/no flag is kept (member_abroad.abroad); never the country or place. Others see "This account may be in
--      another country" on the safety card, unless they turned notices off (Admin default on).
--   4. Parent insights: a linked parent also sees time in Messages by kind (chats, groups, calls) and each new contact
--      with trust signals. Time is only recorded for members with a linked parent.
-- Undo: undo/UNDO_20261219133000_horsegpt_messages_safety_signals.sql (removes functions, settings and switches;
-- new tables and columns stay unused).
-- Touches horsegpt and horsegpt_lockbox only. Nothing in mail, fleet_ops or yalls_id.

-- 1. Tables and columns.
create table if not exists horsegpt_lockbox.member_abroad (
  link_id uuid primary key references horsegpt_lockbox.links (link_id) on delete cascade,
  abroad boolean not null default false,
  checked_at timestamptz not null default now()
);
create table if not exists horsegpt_lockbox.member_time_daily (
  link_id uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  day date not null,
  kind text not null check (kind in ('chats', 'groups', 'calls')),
  seconds integer not null default 0 check (seconds >= 0),
  primary key (link_id, day, kind)
);
alter table horsegpt_lockbox.member_chat_prefs add column if not exists location_notice boolean;
alter table horsegpt_lockbox.member_abroad enable row level security;
alter table horsegpt_lockbox.member_time_daily enable row level security;

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, nullable, label, category, unit) values
  ('messages_safety_card_days', '30'::jsonb, false, true,
   'How long a 1:1 chat shows the safety card at its top after it starts.', 'integer', 0, 365, false, 'Safety card shows for', 'Messages', 'days'),
  ('messages_home_countries', '["US"]'::jsonb, false, true,
   'Two-letter country codes treated as home; sending from elsewhere sets the location notice flag (no place is kept).',
   'json', null, null, false, 'Home countries', 'Messages', null),
  ('messages_time_heartbeat_max_seconds', '120'::jsonb, false, true,
   'Most seconds one time-in-Messages tick can add (for parent insights).', 'integer', 10, 600, false, 'Time tick cap', 'Messages', 'seconds'),
  ('messages_parent_insight_days', '30'::jsonb, false, true,
   'How many days of time and new contacts a linked parent sees.', 'integer', 1, 365, false, 'Parent insights cover', 'Messages', 'days')
on conflict (key) do nothing;
insert into horsegpt.feature_switches (key, enabled, members_can_read, note) values
  ('messages_safety_card_on', true, true, 'Messages: off hides the new-chat safety card.'),
  ('messages_block_report_on', true, true, 'Messages: off hides Block and report (Block and Report stay separately).'),
  ('messages_location_notice_on', true, true, 'Messages: off stops the location notice everywhere.'),
  ('messages_location_notice_default_on', true, true, 'Messages: members who never chose see location notices when this is on.'),
  ('messages_parent_insights_on', true, true, 'Messages: off hides parent insights (time and new contacts) and stops recording time.')
on conflict (key) do nothing;

-- 2. Location flag (yes/no only).
create function horsegpt.dm_country_hint(p_country text) returns void
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link(); v_home jsonb;
begin
  if v_me is null or p_country is null or p_country !~ '^[A-Z]{2}$' or not horsegpt.dm_switch_on('messages_location_notice_on') then return; end if;
  select s.value into v_home from horsegpt.system_settings s where s.key = 'messages_home_countries';
  insert into horsegpt_lockbox.member_abroad (link_id, abroad) values (v_me, not coalesce(v_home ? p_country, true))
  on conflict (link_id) do update set abroad = excluded.abroad, checked_at = now();
end $$;
alter function horsegpt.dm_country_hint(text) owner to postgres;
revoke all on function horsegpt.dm_country_hint(text) from public, anon;
grant execute on function horsegpt.dm_country_hint(text) to authenticated, service_role;

create function horsegpt.dm_location_notice_set(p_on boolean) returns void
  language sql security definer set search_path = ''
as $$
  insert into horsegpt_lockbox.member_chat_prefs (link_id, location_notice) values (horsegpt_lockbox.my_link(), p_on)
  on conflict (link_id) do update set location_notice = excluded.location_notice, updated_at = now();
$$;
alter function horsegpt.dm_location_notice_set(boolean) owner to postgres;
revoke all on function horsegpt.dm_location_notice_set(boolean) from public, anon;
grant execute on function horsegpt.dm_location_notice_set(boolean) to authenticated, service_role;

create function horsegpt.dm_location_notice_on() returns boolean
  language sql stable security definer set search_path = ''
as $$
  select horsegpt.dm_switch_on('messages_location_notice_on')
     and coalesce((select p.location_notice from horsegpt_lockbox.member_chat_prefs p where p.link_id = horsegpt_lockbox.my_link()),
                  horsegpt.dm_switch_on('messages_location_notice_default_on'));
$$;
alter function horsegpt.dm_location_notice_on() owner to postgres;
revoke all on function horsegpt.dm_location_notice_on() from public, anon;
grant execute on function horsegpt.dm_location_notice_on() to authenticated, service_role;

-- Trust signals between two members (used by the safety card and parent insights).
create function horsegpt.dm_trust_signals(p_a uuid, p_b uuid)
  returns table (joined_month date, mutual_follows integer, groups_in_common integer, b_follows_a boolean, a_follows_b boolean)
  language sql stable security definer set search_path = ''
as $$
  select (select date_trunc('month', a.created_at)::date from horsegpt.accounts a where a.user_id = p_b),
         (select count(*)::int from horsegpt.follows f1 join horsegpt.follows f2
             on f2.target_kind = 'member' and f2.target_id = f1.target_id and f2.follower = p_b
           where f1.follower = p_a and f1.target_kind = 'member'),
         (select count(*)::int from horsegpt.group_members g1 join horsegpt.group_members g2
             on g2.group_id = g1.group_id and g2.user_id = p_b and g2.status = 'active'
           where g1.user_id = p_a and g1.status = 'active'),
         horsegpt.follows_member(p_b, p_a), horsegpt.follows_member(p_a, p_b);
$$;
alter function horsegpt.dm_trust_signals(uuid, uuid) owner to postgres;
revoke all on function horsegpt.dm_trust_signals(uuid, uuid) from public, anon, authenticated;
grant execute on function horsegpt.dm_trust_signals(uuid, uuid) to service_role;

-- 3. New-chat safety card.
create function horsegpt.dm_new_chat_card(p_thread uuid)
  returns table (other_user uuid, joined_month date, mutual_follows integer, groups_in_common integer,
                 follows_me boolean, i_follow boolean, maybe_abroad boolean)
  language sql stable security definer set search_path = ''
as $$
  select o.uid, s.joined_month, s.mutual_follows, s.groups_in_common, s.b_follows_a, s.a_follows_b,
         horsegpt.dm_location_notice_on() and coalesce((select m.abroad from horsegpt_lockbox.member_abroad m where m.link_id = o.link_id), false)
    from horsegpt_lockbox.dm_threads t
    cross join lateral (select x.link_id, horsegpt.user_of_link(x.link_id) uid from horsegpt_lockbox.dm_members x
                         where x.thread_id = t.id and x.link_id <> horsegpt_lockbox.my_link() limit 1) o
    cross join lateral horsegpt.dm_trust_signals(auth.uid(), o.uid) s
   where t.id = p_thread and t.kind = 'direct' and horsegpt.dm_thread_access(p_thread)
     and horsegpt.dm_switch_on('messages_safety_card_on')
     and t.created_at > now() - make_interval(days => horsegpt.setting_int('messages_safety_card_days'));
$$;
alter function horsegpt.dm_new_chat_card(uuid) owner to postgres;
revoke all on function horsegpt.dm_new_chat_card(uuid) from public, anon;
grant execute on function horsegpt.dm_new_chat_card(uuid) to authenticated, service_role;

-- 4. Block and report together.
create function horsegpt.dm_block_and_report(p_user uuid, p_reason text, p_note text default null) returns text
  language plpgsql security definer set search_path = ''
as $$
declare v_report text;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.dm_switch_on('messages_block_report_on') then raise exception 'HG_OFF' using errcode = '42501'; end if;
  if p_user = auth.uid() then raise exception 'HG_OWN_ITEM' using errcode = '22023'; end if;
  v_report := horsegpt.report_item('member', p_user, p_reason, p_note);
  insert into horsegpt.blocks (blocker, blocked) values (auth.uid(), p_user) on conflict do nothing;
  return v_report;
end $$;
alter function horsegpt.dm_block_and_report(uuid, text, text) owner to postgres;
revoke all on function horsegpt.dm_block_and_report(uuid, text, text) from public, anon;
grant execute on function horsegpt.dm_block_and_report(uuid, text, text) to authenticated, service_role;

-- 5. Parent insights.
create function horsegpt.dm_time_add(p_kind text, p_seconds integer) returns void
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link();
begin
  if v_me is null or p_kind not in ('chats', 'groups', 'calls') or not horsegpt.dm_switch_on('messages_parent_insights_on') then return; end if;
  if not exists (select 1 from horsegpt_lockbox.guardian_links g
                  where g.minor_link = v_me and g.approved_at is not null and g.ended_at is null) then return; end if;
  insert into horsegpt_lockbox.member_time_daily (link_id, day, kind, seconds)
  values (v_me, horsegpt.dm_today(), p_kind, least(greatest(coalesce(p_seconds, 0), 0), horsegpt.setting_int('messages_time_heartbeat_max_seconds')))
  on conflict (link_id, day, kind) do update set seconds = horsegpt_lockbox.member_time_daily.seconds + excluded.seconds;
end $$;
alter function horsegpt.dm_time_add(text, integer) owner to postgres;
revoke all on function horsegpt.dm_time_add(text, integer) from public, anon;
grant execute on function horsegpt.dm_time_add(text, integer) to authenticated, service_role;

-- Whether this screen should send time ticks at all (only members with a linked parent, switch on).
create function horsegpt.dm_time_wanted() returns boolean
  language sql stable security definer set search_path = ''
as $$
  select horsegpt.dm_switch_on('messages_parent_insights_on')
     and exists (select 1 from horsegpt_lockbox.guardian_links g
                  where g.minor_link = horsegpt_lockbox.my_link() and g.approved_at is not null and g.ended_at is null);
$$;
alter function horsegpt.dm_time_wanted() owner to postgres;
revoke all on function horsegpt.dm_time_wanted() from public, anon;
grant execute on function horsegpt.dm_time_wanted() to authenticated, service_role;

create function horsegpt.guardian_teen_insights(p_teen uuid) returns jsonb
  language plpgsql stable security definer set search_path = ''
as $$
declare v_link uuid; v_days int := horsegpt.setting_int('messages_parent_insight_days');
begin
  if not horsegpt.dm_is_linked_parent(auth.uid(), p_teen) then raise exception 'HG_NOT_PARENT' using errcode = '42501'; end if;
  if not horsegpt.dm_switch_on('messages_parent_insights_on') then return null; end if;
  select l.link_id into v_link from horsegpt_lockbox.links l where l.user_id = p_teen;
  return jsonb_build_object(
    'days', v_days,
    'time', coalesce((select jsonb_agg(jsonb_build_object('day', d.day, 'kind', d.kind, 'minutes', d.seconds / 60) order by d.day desc, d.kind)
        from horsegpt_lockbox.member_time_daily d where d.link_id = v_link and d.day > horsegpt.dm_today() - v_days), '[]'::jsonb),
    'new_contacts', coalesce((select jsonb_agg(jsonb_build_object('user_id', c.uid, 'name', horsegpt.display_name(c.uid),
          'first_at', c.created_at, 'joined_month', s.joined_month, 'mutual_follows', s.mutual_follows,
          'groups_in_common', s.groups_in_common, 'follows_teen', s.b_follows_a, 'teen_follows', s.a_follows_b) order by c.created_at desc)
        from (select t.created_at, horsegpt.user_of_link(o.link_id) uid
                from horsegpt_lockbox.dm_members me
                join horsegpt_lockbox.dm_threads t on t.id = me.thread_id and t.kind = 'direct'
                join horsegpt_lockbox.dm_members o on o.thread_id = t.id and o.link_id <> me.link_id
               where me.link_id = v_link and t.created_at > now() - make_interval(days => v_days)) c
        cross join lateral horsegpt.dm_trust_signals(p_teen, c.uid) s), '[]'::jsonb));
end $$;
alter function horsegpt.guardian_teen_insights(uuid) owner to postgres;
revoke all on function horsegpt.guardian_teen_insights(uuid) from public, anon;
grant execute on function horsegpt.guardian_teen_insights(uuid) to authenticated, service_role;
