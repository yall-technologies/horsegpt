-- Work done with no signal: a clock-in or a stock change sent later lands once, at the time it happened.
-- An announcement can go to the people at one location only. A priced chore repeats only as often as somebody with money access says.
-- Undo: supabase/undo/UNDO_20261226201400_horsegpt_barn_no_signal.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('barn_late_hours', '72'::jsonb, false, false, 'How old work done with no signal can be when the phone sends it. Anything older has to be typed in by a manager.', 'integer', 1, 336, null, false, 'Hours a phone can keep barn work', 'Barn', 'hours')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'barn-manager', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key = 'barn_late_hours'
on conflict (key) do nothing;

-- One line for each piece of late work that must not count twice.
create table if not exists horsegpt.barn_late_sends (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  what text not null check (length(what) between 1 and 40),
  sent_at timestamptz not null default now()
);
create index if not exists barn_late_sends_user_id_idx on horsegpt.barn_late_sends (user_id, sent_at desc);
alter table horsegpt.barn_late_sends enable row level security;
alter table horsegpt.barn_late_sends force row level security;
revoke all on horsegpt.barn_late_sends from public, anon, authenticated;
grant select, insert on horsegpt.barn_late_sends to authenticated;
grant select, insert, update, delete on horsegpt.barn_late_sends to service_role;
create policy barn_late_sends_see on horsegpt.barn_late_sends for select to authenticated using (user_id = (select auth.uid()));
create policy barn_late_sends_add on horsegpt.barn_late_sends for insert to authenticated with check (user_id = (select auth.uid()));
insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('barn_late_sends', 'id', '{id}', 'task_schedule_trip', 'barn_late_send', null, null, 'user_id', 'belongs_to', true, true, 'Barn work a phone kept with no signal and sent later, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger barn_late_sends_node after delete on horsegpt.barn_late_sends for each row execute function core.sync_node_trigger();

-- The same stock change as always, once for each piece of work the phone kept.
create or replace function horsegpt.stock_change_once(p_ref uuid, p_item uuid, p_amount numeric, p_why text, p_note text default null, p_to_site uuid default null, p_cents bigint default null, p_from text default null) returns numeric
language plpgsql set search_path to '' as $$
declare n integer;
begin
  insert into horsegpt.barn_late_sends (id, what) values (p_ref, 'stock') on conflict (id) do nothing;
  get diagnostics n = row_count;
  if n = 0 then return (select i.on_hand from horsegpt.inventory_items i where i.id = p_item); end if;
  return horsegpt.stock_change(p_item, p_amount, p_why, p_note, p_to_site, p_cents, p_from);
end $$;

-- Clock in or out at the time the phone wrote down. The entry says so, and the manager sees it beside the hours.
-- It checks the person itself and only ever touches their own hours.
create or replace function horsegpt.barn_clock_late(p_barn uuid, p_dir text, p_at timestamptz, p_ref uuid, p_job text default null) returns uuid
language plpgsql security definer set search_path to '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid; v_said constant text := 'No signal: the time came from the phone';
begin
  if not horsegpt.barn_can(p_barn, 'team') then raise exception 'HG_NOT_ALLOWED: only the barn team clocks in' using errcode = '42501'; end if;
  if p_dir not in ('in', 'out') then raise exception 'HG_DIR: in or out' using errcode = '22023'; end if;
  if p_at is null or p_at > now() + interval '5 minutes' then raise exception 'HG_TIME: the clock on this phone is ahead. Ask a manager to add the hours' using errcode = '22023'; end if;
  if p_at < now() - make_interval(hours => horsegpt.setting_int('barn_late_hours', 72)) then raise exception 'HG_TOO_OLD: that was too long ago. Ask a manager to add the hours' using errcode = '22023'; end if;
  if p_dir = 'in' then
    select t.id into v_id from horsegpt.time_entries t where t.user_id = v_me and t.client_ref = p_ref;
    if v_id is not null then return v_id; end if;
    if exists (select 1 from horsegpt.time_entries t where t.barn_id = p_barn and t.user_id = v_me and (t.clock_out is null or t.clock_out > p_at)) then
      raise exception 'HG_ALREADY_IN: you were already clocked in then' using errcode = '22023';
    end if;
    insert into horsegpt.time_entries (barn_id, user_id, clock_in, job, away_why, client_ref)
    values (p_barn, v_me, least(p_at, now()), nullif(left(btrim(coalesce(p_job, '')), 80), ''), v_said, p_ref) returning id into v_id;
    return v_id;
  end if;
  select s.id into v_id from horsegpt.barn_late_sends s where s.id = p_ref;
  if v_id is not null then return v_id; end if;
  update horsegpt.time_entries t set clock_out = least(p_at, now()), away_why = coalesce(t.away_why, v_said)
   where t.barn_id = p_barn and t.user_id = v_me and t.clock_out is null and t.clock_in <= p_at returning t.id into v_id;
  if v_id is null then raise exception 'HG_NOT_IN: you were not clocked in then' using errcode = '22023'; end if;
  insert into horsegpt.barn_late_sends (id, what) values (p_ref, 'clock');
  return v_id;
end $$;

-- An announcement for one location. Empty means the whole barn, as before.
alter table horsegpt.barn_announcements add column if not exists site_id uuid references horsegpt.barn_sites (id) on delete set null;
-- `one_site` stays when the location is taken away, so its old notices don't turn into notices for everybody.
alter table horsegpt.barn_announcements add column if not exists one_site boolean not null default false;
create index if not exists barn_announcements_site_id_idx on horsegpt.barn_announcements (site_id);

-- Who is at a location: people put down for it, people put down for no location, and boarders with a horse living there.
-- A boarder whose horse has no stall yet still hears about it, so nobody is missed.
create or replace function horsegpt._barn_at_site(p_barn uuid, p_site uuid, p_user uuid) returns boolean
language sql stable security definer set search_path to '' as $$
  with mine as (
    select a.id, (select pl.site_id from horsegpt.place_assignments s join horsegpt.barn_places pl on pl.id = s.place_id
                   where s.animal_id = a.id and s.barn_id = p_barn and s.starts_on <= current_date and (s.ends_on is null or s.ends_on > current_date)
                   order by s.starts_on desc limit 1) site,
           exists (select 1 from horsegpt.place_assignments s where s.animal_id = a.id and s.barn_id = p_barn and s.starts_on <= current_date and (s.ends_on is null or s.ends_on > current_date)) placed
      from horsegpt.animals a
     where a.owner_id = p_user and (a.farm_id = p_barn or exists (select 1 from horsegpt.barn_horses h where h.barn_id = p_barn and h.animal_id = a.id and h.ended_on is null)))
  select case
    when exists (select 1 from horsegpt.barn_member_cards c where c.barn_id = p_barn and c.user_id = p_user and cardinality(c.site_ids) > 0)
      then exists (select 1 from horsegpt.barn_member_cards c where c.barn_id = p_barn and c.user_id = p_user and p_site = any (c.site_ids))
    when exists (select 1 from mine) then exists (select 1 from mine where site = p_site or not placed)
    else true end;
$$;
create or replace function horsegpt.barn_announcement_here(p_barn uuid, p_site uuid, p_sender uuid) returns boolean
language sql stable security definer set search_path to '' as $$
  select p_sender = (select auth.uid()) or horsegpt.barn_can_announce(p_barn) or (p_site is not null and horsegpt._barn_at_site(p_barn, p_site, (select auth.uid())));
$$;
-- A second lock beside the one that was there: a notice for one location stays with the people at it.
-- Once that location is gone, only the sender and the people who send announcements still read it.
create policy barn_announcements_site on horsegpt.barn_announcements as restrictive for select to authenticated
  using (not one_site or horsegpt.is_admin() or horsegpt.barn_announcement_here(barn_id, site_id, sender_id));

create or replace function horsegpt.barn_announce_at(p_barn uuid, p_audience text, p_title text, p_body text, p_site uuid) returns uuid
language plpgsql security definer set search_path to '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid; v_n int := 0; r record; v_day int := horsegpt.setting_int('barn_announcements_per_day', 20);
begin
  if not horsegpt.barn_can_announce(p_barn) then raise exception 'HG_NOT_ALLOWED: only the barn owner or a manager sends announcements' using errcode = '42501'; end if;
  if p_audience is null or p_audience not in ('everyone', 'clients', 'staff') then raise exception 'HG_BAD_AUDIENCE: pick who it is for' using errcode = '22023'; end if;
  if not exists (select 1 from horsegpt.barn_sites s where s.id = p_site and s.barn_id = p_barn) then raise exception 'HG_SITE: pick a location of this barn' using errcode = '22023'; end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt.barn_announcements a where a.sender_id = v_me and a.created_at > now() - interval '1 day') >= v_day then
    raise exception 'HG_RATE_LIMIT: % announcements a day; try again tomorrow', v_day using errcode = '54000';
  end if;
  insert into horsegpt.barn_announcements (barn_id, sender_id, audience, title, body, site_id, one_site)
  values (p_barn, v_me, p_audience, btrim(p_title), btrim(p_body), p_site, true) returning id into v_id;
  for r in select bp.user_id from horsegpt._barn_people(p_barn, p_audience) bp where bp.user_id <> v_me and horsegpt._barn_at_site(p_barn, p_site, bp.user_id) loop
    perform horsegpt.notify(r.user_id, 'messages', 'barn_announcement', left(btrim(p_title), 200), left(btrim(p_body), 300), '/barn-announcements?barn=' || p_barn, v_me, 'barn_announcement', v_id);
    v_n := v_n + 1;
  end loop;
  update horsegpt.barn_announcements set sent_count = v_n where id = v_id;
  return v_id;
end $$;

-- The list, as before, without the notices meant for another location.
CREATE OR REPLACE FUNCTION horsegpt.barn_announcements_list(p_barn uuid DEFAULT NULL::uuid, p_limit integer DEFAULT 50)
 RETURNS TABLE(id uuid, barn_id uuid, barn_name text, audience text, title text, body text, sender_id uuid, sender_name text, sent_count integer, created_at timestamp with time zone, mine boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select b.id, b.barn_id, p.name, b.audience, b.title, b.body, b.sender_id, horsegpt.safe_name(b.sender_id),
         case when horsegpt.barn_can_announce(b.barn_id) then b.sent_count end, b.created_at, b.sender_id = (select auth.uid())
  from horsegpt.barn_announcements b join horsegpt.profiles p on p.id = b.barn_id
  where (p_barn is null or b.barn_id = p_barn) and b.hidden_at is null
    and horsegpt.barn_announcement_for_me(b.barn_id, b.audience, b.sender_id)
    and (not b.one_site or horsegpt.barn_announcement_here(b.barn_id, b.site_id, b.sender_id))
    and not horsegpt.blocked_either(b.sender_id)
  order by b.created_at desc
  limit greatest(1, least(coalesce(p_limit, 50), 200));
$function$;

-- Each time a priced chore comes up it bills again, so how often it repeats is part of its price. Everything else about it stays open to the staff.
-- It looks the price up itself, because most people who change a chore can't read one. The barn that set the price decides, wherever the chore is now,
-- so taking a chore out of the barn first doesn't open it up.
create or replace function horsegpt.guard_priced_repeat() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  if (select auth.uid()) is not null
     and exists (select 1 from horsegpt.chore_details d where d.event_id = new.id and d.charge_cents > 0 and not horsegpt.barn_can(d.barn_id, 'money')) then
    raise exception 'HG_NOT_ALLOWED: this chore has a price, so only somebody with money access can change how often it repeats' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger calendar_events_priced_repeat before update of repeat_freq, repeat_interval, repeat_byday, repeat_count, repeat_until, repeat_after_done_days on horsegpt.calendar_events
  for each row when ((old.repeat_freq, old.repeat_interval, old.repeat_byday, old.repeat_count, old.repeat_until, old.repeat_after_done_days)
    is distinct from (new.repeat_freq, new.repeat_interval, new.repeat_byday, new.repeat_count, new.repeat_until, new.repeat_after_done_days))
  execute function horsegpt.guard_priced_repeat();

-- A chore that comes up once is billed once, even if it is done, moved to another day and done again. A repeating one still bills each day it is done.
-- Only the barn that set the price bills for it: its details can't leave that barn, but the chore itself can.
create or replace function horsegpt.chore_bills_once() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  if exists (select 1 from horsegpt.chore_details d where d.event_id = new.from_id and d.barn_id <> new.barn_id)
     or (exists (select 1 from horsegpt.calendar_events e where e.id = new.from_id and e.repeat_freq = 'none')
         and exists (select 1 from horsegpt.barn_charges c where c.from_id = new.from_id and c.from_kind = 'chore')) then
    return null;
  end if;
  return new;
end $$;
create trigger barn_charges_chore_once before insert on horsegpt.barn_charges for each row when (new.from_kind = 'chore' and new.from_id is not null) execute function horsegpt.chore_bills_once();

-- Putting a finished chore back, as before. If it was moved after it was billed, its one unbilled charge goes too, whatever day that is on.
create or replace function horsegpt.chore_reopen(p_event uuid, p_occurs_at timestamptz) returns void
language plpgsql security definer set search_path to '' as $$
begin
  perform horsegpt.calendar_complete(p_event, p_occurs_at, 'reopen');
  delete from horsegpt.chore_reports r where r.event_id = p_event and r.occurs_at = p_occurs_at;
  delete from horsegpt.barn_charges c where c.from_id = p_event and c.invoice_id is null
    and (c.on_date = p_occurs_at::date
         or (exists (select 1 from horsegpt.calendar_events e where e.id = p_event and e.repeat_freq = 'none')
             and not exists (select 1 from horsegpt.barn_charges o where o.from_id = p_event and o.id <> c.id)));
end $$;

revoke all on function horsegpt.guard_priced_repeat(), horsegpt.chore_bills_once(), horsegpt.stock_change_once(uuid, uuid, numeric, text, text, uuid, bigint, text), horsegpt.barn_clock_late(uuid, text, timestamptz, uuid, text), horsegpt._barn_at_site(uuid, uuid, uuid),
  horsegpt.barn_announcement_here(uuid, uuid, uuid), horsegpt.barn_announce_at(uuid, text, text, text, uuid) from public, anon, authenticated;
grant execute on function horsegpt.stock_change_once(uuid, uuid, numeric, text, text, uuid, bigint, text), horsegpt.barn_clock_late(uuid, text, timestamptz, uuid, text),
  horsegpt.barn_announcement_here(uuid, uuid, uuid), horsegpt.barn_announce_at(uuid, text, text, text, uuid) to authenticated, service_role;
