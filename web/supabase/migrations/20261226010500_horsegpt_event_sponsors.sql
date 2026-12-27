-- Sponsors of an event: spots a producer offers, members asking for one, offers people at the show can claim, honest counts of who saw what, and thank-you notes.
-- No money moves in the app. Additive. Undo: supabase/undo/UNDO_20261226010500_horsegpt_event_sponsors.sql

alter table horsegpt.event_sponsors add column if not exists class_id uuid references horsegpt.classes (id) on delete set null;
alter table horsegpt.event_sponsors add column if not exists gives_for text check (gives_for in ('added_money', 'entry_fees', 'award', 'other'));
create index if not exists event_sponsors_class_idx on horsegpt.event_sponsors (class_id) where class_id is not null;
grant select (class_id, gives_for), insert (class_id, gives_for), update (class_id, gives_for) on horsegpt.event_sponsors to authenticated;

create table if not exists horsegpt.sponsor_slots (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  class_id uuid references horsegpt.classes (id) on delete set null,
  kind text not null check (char_length(btrim(kind)) between 2 and 60),
  title text not null check (char_length(btrim(title)) between 2 and 120),
  details text check (char_length(details) <= 500),
  price_cents bigint not null default 0 check (price_cents >= 0),
  gives_for text check (gives_for in ('added_money', 'entry_fees', 'award', 'other')),
  sponsor_id uuid references horsegpt.event_sponsors (id) on delete set null,
  status text not null default 'open' check (status in ('open', 'taken', 'closed')),
  created_at timestamptz not null default now()
);
create index if not exists sponsor_slots_event_idx on horsegpt.sponsor_slots (event_id, status);
comment on table horsegpt.sponsor_slots is 'What an event is looking for a sponsor for, and what it costs.';
create table if not exists horsegpt.sponsor_asks (
  id uuid primary key default gen_random_uuid(),
  slot_id uuid not null references horsegpt.sponsor_slots (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  business_name text not null check (char_length(btrim(business_name)) between 2 and 120),
  website text check (website ~ '^https://[^ ]+$' and char_length(website) <= 300),
  note text check (char_length(note) <= 500),
  status text not null default 'open' check (status in ('open', 'yes', 'no', 'withdrawn')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  unique (slot_id, user_id)
);
create index if not exists sponsor_asks_user_idx on horsegpt.sponsor_asks (user_id);
comment on table horsegpt.sponsor_asks is 'A member asking to sponsor a spot. The event office and the member see it.';
create table if not exists horsegpt.sponsor_offers (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  sponsor_id uuid not null references horsegpt.event_sponsors (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 2 and 120),
  details text check (char_length(details) <= 500),
  for_whom text not null default 'entered' check (for_whom in ('entered', 'everyone')),
  max_claims integer check (max_claims between 1 and 100000),
  ends_on date,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists sponsor_offers_event_idx on horsegpt.sponsor_offers (event_id);
create index if not exists sponsor_offers_sponsor_idx on horsegpt.sponsor_offers (sponsor_id);
comment on table horsegpt.sponsor_offers is 'Something a sponsor gives people at the show, such as a free coffee.';
create table if not exists horsegpt.sponsor_offer_claims (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null references horsegpt.sponsor_offers (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  code text not null check (code ~ '^[A-Z0-9]{6}$'),
  status text not null default 'claimed' check (status in ('claimed', 'used', 'hidden')),
  created_at timestamptz not null default now(),
  used_at timestamptz,
  unique (offer_id, user_id), unique (offer_id, code)
);
create index if not exists sponsor_offer_claims_user_idx on horsegpt.sponsor_offer_claims (user_id);
comment on table horsegpt.sponsor_offer_claims is 'Who claimed an offer. Only that person sees it is them; others see how many.';
create table if not exists horsegpt.sponsor_counts (
  id uuid primary key default gen_random_uuid(),
  sponsor_id uuid not null references horsegpt.event_sponsors (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('seen', 'opened')),
  on_day date not null default current_date,
  unique (sponsor_id, user_id, kind, on_day)
);
create index if not exists sponsor_counts_user_idx on horsegpt.sponsor_counts (user_id);
comment on table horsegpt.sponsor_counts is 'One row for each member who saw or opened a sponsor on a day. Reports show only the totals.';
create table if not exists horsegpt.event_thanks (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  body text not null check (char_length(btrim(body)) between 3 and 500),
  hidden_at timestamptz,
  created_at timestamptz not null default now(),
  unique (event_id, user_id)
);
create index if not exists event_thanks_user_idx on horsegpt.event_thanks (user_id);
comment on table horsegpt.event_thanks is 'Thank-you notes from people who were at an event, for its office to share with sponsors and staff.';

alter table horsegpt.sponsor_slots enable row level security;
alter table horsegpt.sponsor_slots force row level security;
alter table horsegpt.sponsor_asks enable row level security;
alter table horsegpt.sponsor_asks force row level security;
alter table horsegpt.sponsor_offers enable row level security;
alter table horsegpt.sponsor_offers force row level security;
alter table horsegpt.sponsor_offer_claims enable row level security;
alter table horsegpt.sponsor_offer_claims force row level security;
alter table horsegpt.sponsor_counts enable row level security;
alter table horsegpt.sponsor_counts force row level security;
alter table horsegpt.event_thanks enable row level security;
alter table horsegpt.event_thanks force row level security;
-- children under 13 never see sponsors: horsegpt.sponsors_allowed()
create policy sponsor_slots_read on horsegpt.sponsor_slots for select to authenticated using ((select horsegpt.sponsors_allowed()) and horsegpt.can_view_event(event_id));
create policy sponsor_asks_read on horsegpt.sponsor_asks for select to authenticated using (user_id = (select auth.uid()) or exists (select 1 from horsegpt.sponsor_slots s where s.id = slot_id and horsegpt.can_run_event(s.event_id)));
create policy sponsor_offers_read on horsegpt.sponsor_offers for select to authenticated using ((select horsegpt.sponsors_allowed()) and horsegpt.can_view_event(event_id));
create policy sponsor_offer_claims_read on horsegpt.sponsor_offer_claims for select to authenticated using (user_id = (select auth.uid()));
create policy sponsor_counts_read on horsegpt.sponsor_counts for select to authenticated using (user_id = (select auth.uid()));
create policy event_thanks_read on horsegpt.event_thanks for select to authenticated using (user_id = (select auth.uid()) or horsegpt.can_run_event(event_id));
revoke all on horsegpt.sponsor_slots, horsegpt.sponsor_asks, horsegpt.sponsor_offers, horsegpt.sponsor_offer_claims, horsegpt.sponsor_counts, horsegpt.event_thanks from public, anon, authenticated;
grant select on horsegpt.sponsor_slots, horsegpt.sponsor_asks, horsegpt.sponsor_offers, horsegpt.sponsor_offer_claims, horsegpt.sponsor_counts, horsegpt.event_thanks to authenticated;
grant select, insert, update, delete on horsegpt.sponsor_slots, horsegpt.sponsor_asks, horsegpt.sponsor_offers, horsegpt.sponsor_offer_claims, horsegpt.sponsor_counts, horsegpt.event_thanks to service_role;

create or replace function horsegpt.sponsor_slot_save(p_id uuid, p_event uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid := p_id; v_class uuid := nullif(p ->> 'class_id', '')::uuid;
begin
  if not horsegpt.can_run_event(p_event) then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
  if v_class is not null and not exists (select 1 from horsegpt.classes c where c.id = v_class and c.event_id = p_event) then raise exception 'HG_BAD_CLASS' using errcode = '22023'; end if;
  if v_id is null then
    insert into horsegpt.sponsor_slots (event_id, class_id, kind, title, details, price_cents, gives_for) values (p_event, v_class, btrim(p ->> 'kind'), btrim(p ->> 'title'), nullif(btrim(p ->> 'details'), ''), coalesce((p ->> 'price_cents')::bigint, 0), nullif(p ->> 'gives_for', '')) returning id into v_id;
  else
    update horsegpt.sponsor_slots s set class_id = v_class, kind = btrim(p ->> 'kind'), title = btrim(p ->> 'title'), details = nullif(btrim(p ->> 'details'), ''), price_cents = coalesce((p ->> 'price_cents')::bigint, s.price_cents), gives_for = nullif(p ->> 'gives_for', ''),
      status = case when s.status = 'taken' then s.status else coalesce(nullif(p ->> 'status', ''), s.status) end where s.id = v_id and s.event_id = p_event;
    if not found then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  end if;
  return v_id;
end $$;
create or replace function horsegpt.sponsor_slot_drop(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from horsegpt.sponsor_slots s where s.id = p_id and s.status <> 'taken' and horsegpt.can_run_event(s.event_id);
  if not found then raise exception 'HG_NOT_ALLOWED' using errcode = '42501'; end if;
end $$;

-- Events still looking for sponsors, soonest first.
create or replace function horsegpt.sponsor_board(p_state text default null)
returns table (slot_id uuid, event_id uuid, event_name text, slug text, starts_on date, city text, state text, kind text, title text, details text, price_cents bigint, my_status text)
language sql stable security definer set search_path = '' as $$
  select s.id, e.id, e.name, e.slug, e.starts_on, e.city, e.state, s.kind, s.title, s.details, s.price_cents, (select a.status from horsegpt.sponsor_asks a where a.slot_id = s.id and a.user_id = (select auth.uid()))
    from horsegpt.sponsor_slots s join horsegpt.events e on e.id = s.event_id
   where horsegpt.flag_on('producer_sponsor_board') and horsegpt.sponsors_allowed() and s.status = 'open' and e.status in ('published', 'live') and coalesce(e.ends_on, e.starts_on) >= current_date and horsegpt.can_view_event(e.id) and (p_state is null or e.state = p_state)
   order by e.starts_on, e.name, s.price_cents desc limit 300;
$$;
create or replace function horsegpt.sponsor_ask(p_slot uuid, p_business text, p_website text, p_note text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); s record; v_id uuid;
begin
  if not horsegpt.is_member() or not horsegpt.flag_on('producer_sponsor_board') then raise exception 'HG_OFF' using errcode = '22023'; end if;
  if horsegpt.is_minor_account(v_me) then raise exception 'HG_ADULTS: a grown-up has to ask for this' using errcode = '42501'; end if;
  select x.*, e.owner_id, e.name event_name into s from horsegpt.sponsor_slots x join horsegpt.events e on e.id = x.event_id where x.id = p_slot and x.status = 'open' and horsegpt.can_view_event(x.event_id);
  if not found then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  insert into horsegpt.sponsor_asks (slot_id, user_id, business_name, website, note) values (p_slot, v_me, btrim(p_business), nullif(btrim(p_website), ''), nullif(btrim(p_note), ''))
  on conflict (slot_id, user_id) do update set business_name = excluded.business_name, website = excluded.website, note = excluded.note, status = 'open', decided_at = null where sponsor_asks.status in ('open', 'withdrawn')
  returning id into v_id;
  if v_id is null then raise exception 'HG_ANSWERED' using errcode = '22023'; end if;
  perform horsegpt.notify(s.owner_id, 'events', 'sponsor_ask', btrim(p_business) || ' wants to sponsor ' || s.title, s.event_name, '/producer/events/' || s.event_id || '?tab=sponsors', v_me, 'event', s.event_id);
  return v_id;
end $$;
create or replace function horsegpt.sponsor_ask_drop(p_id uuid)
returns void language sql security definer set search_path = '' as $$
  update horsegpt.sponsor_asks a set status = 'withdrawn' where a.id = p_id and a.user_id = (select auth.uid()) and a.status = 'open';
$$;
create or replace function horsegpt.sponsor_asks_list(p_event uuid)
returns table (id uuid, slot_id uuid, title text, business_name text, website text, note text, who text, status text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select a.id, a.slot_id, s.title, a.business_name, a.website, a.note, horsegpt.display_name(a.user_id), a.status, a.created_at from horsegpt.sponsor_asks a join horsegpt.sponsor_slots s on s.id = a.slot_id
   where s.event_id = p_event and a.status <> 'withdrawn' and horsegpt.can_run_event(p_event) order by a.status = 'open' desc, a.created_at;
$$;
-- Yes puts the sponsor on the event. When the spot is for added money, the office can add it to the class in the same tap.
create or replace function horsegpt.sponsor_ask_answer(p_id uuid, p_yes boolean, p_add_money boolean default false)
returns uuid language plpgsql security definer set search_path = '' as $$
declare a record; v_sponsor uuid;
begin
  select x.*, s.event_id, s.class_id, s.title, s.kind, s.price_cents, s.gives_for, s.status slot_status, e.name event_name, e.slug into a from horsegpt.sponsor_asks x join horsegpt.sponsor_slots s on s.id = x.slot_id join horsegpt.events e on e.id = s.event_id where x.id = p_id for update of x, s;
  if not found or not horsegpt.can_run_event(a.event_id) then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
  if a.status <> 'open' then raise exception 'HG_ANSWERED' using errcode = '22023'; end if;
  if p_yes then
    if a.slot_status <> 'open' then raise exception 'HG_TAKEN: that spot is taken' using errcode = '22023'; end if;
    insert into horsegpt.event_sponsors (event_id, name, website, level, class_id, gives_for) values (a.event_id, a.business_name, a.website, left(a.kind, 40), a.class_id, a.gives_for) returning id into v_sponsor;
    update horsegpt.sponsor_slots set status = 'taken', sponsor_id = v_sponsor where id = a.slot_id;
    if p_add_money and a.class_id is not null and a.gives_for = 'added_money' then update horsegpt.classes c set added_money_cents = c.added_money_cents + a.price_cents where c.id = a.class_id; end if;
  end if;
  update horsegpt.sponsor_asks set status = case when p_yes then 'yes' else 'no' end, decided_at = now() where id = p_id;
  perform horsegpt.notify(a.user_id, 'events', 'sponsor_answer', case when p_yes then 'You''re sponsoring ' else 'Not this time: ' end || a.title, a.event_name, '/events/' || a.slug, (select auth.uid()), 'event', a.event_id);
  return v_sponsor;
end $$;

create or replace function horsegpt.sponsor_offer_save(p_id uuid, p_event uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid := p_id; v_sponsor uuid := nullif(p ->> 'sponsor_id', '')::uuid;
begin
  if not horsegpt.can_run_event(p_event) then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
  if v_id is null then
    if not exists (select 1 from horsegpt.event_sponsors s where s.id = v_sponsor and s.event_id = p_event) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
    insert into horsegpt.sponsor_offers (event_id, sponsor_id, title) values (p_event, v_sponsor, btrim(p ->> 'title')) returning id into v_id;
  end if;
  update horsegpt.sponsor_offers o set title = coalesce(nullif(btrim(p ->> 'title'), ''), o.title), details = case when p ? 'details' then nullif(btrim(p ->> 'details'), '') else o.details end, for_whom = coalesce(nullif(p ->> 'for_whom', ''), o.for_whom),
    max_claims = case when p ? 'max_claims' then (p ->> 'max_claims')::int else o.max_claims end, ends_on = case when p ? 'ends_on' then nullif(p ->> 'ends_on', '')::date else o.ends_on end, active = coalesce((p ->> 'active')::boolean, o.active) where o.id = v_id and o.event_id = p_event;
  if not found then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  return v_id;
end $$;
-- Offers for the person looking: right event, still on, still some left, and not one they hid.
create or replace function horsegpt.sponsor_offers_list(p_event uuid)
returns table (id uuid, sponsor text, title text, details text, for_whom text, ends_on date, left_over integer, my_code text, my_status text, can_claim boolean)
language sql stable security definer set search_path = '' as $$
  select o.id, s.name, o.title, o.details, o.for_whom, o.ends_on, o.max_claims - k.n, m.code, m.status, m.code is null and (o.for_whom = 'everyone' or w.here)
    from horsegpt.sponsor_offers o join horsegpt.event_sponsors s on s.id = o.sponsor_id
    cross join lateral (select count(*)::int n from horsegpt.sponsor_offer_claims c where c.offer_id = o.id and c.status <> 'hidden') k
    cross join (select exists (select 1 from horsegpt.entries n where n.event_id = p_event and n.entrant_id = (select auth.uid()) and n.status not in ('scratched', 'cancelled')) here) w
    left join horsegpt.sponsor_offer_claims m on m.offer_id = o.id and m.user_id = (select auth.uid())
   where o.event_id = p_event and horsegpt.flag_on('producer_sponsor_offers') and horsegpt.sponsors_allowed() and horsegpt.can_view_event(p_event) and coalesce(m.status, '') <> 'hidden'
     and (m.code is not null or (o.active and (o.ends_on is null or o.ends_on >= current_date) and (o.max_claims is null or k.n < o.max_claims))) order by o.created_at;
$$;
create or replace function horsegpt.sponsor_offer_claim(p_offer uuid, p_hide boolean default false)
returns text language plpgsql security definer set search_path = '' as $$
declare o horsegpt.sponsor_offers%rowtype; v_code text;
begin
  select * into o from horsegpt.sponsor_offers where id = p_offer for update;
  if not found or not horsegpt.can_view_event(o.event_id) or not horsegpt.sponsors_allowed() or not horsegpt.flag_on('producer_sponsor_offers') then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  select c.code into v_code from horsegpt.sponsor_offer_claims c where c.offer_id = p_offer and c.user_id = (select auth.uid()) and c.status <> 'hidden';
  if p_hide then
    insert into horsegpt.sponsor_offer_claims (offer_id, code, status) values (p_offer, upper(left(replace(gen_random_uuid()::text, '-', ''), 6)), 'hidden') on conflict (offer_id, user_id) do update set status = 'hidden' where sponsor_offer_claims.status <> 'used'; -- a used code stays used
    return null;
  end if;
  if v_code is not null then return v_code; end if;
  if not o.active or o.ends_on < current_date or (select count(*) from horsegpt.sponsor_offer_claims c where c.offer_id = p_offer and c.status <> 'hidden') >= o.max_claims then raise exception 'HG_GONE: that offer is over' using errcode = '22023'; end if;
  if o.for_whom = 'entered' and not exists (select 1 from horsegpt.entries n where n.event_id = o.event_id and n.entrant_id = (select auth.uid()) and n.status not in ('scratched', 'cancelled')) then raise exception 'HG_NOT_ENTERED: this one is for people entered here' using errcode = '42501'; end if;
  insert into horsegpt.sponsor_offer_claims (offer_id, code) values (p_offer, upper(left(replace(gen_random_uuid()::text, '-', ''), 6))) on conflict (offer_id, user_id) do update set status = 'claimed' returning code into v_code;
  return v_code;
end $$;
create or replace function horsegpt.sponsor_offer_use(p_event uuid, p_code text)
returns text language plpgsql security definer set search_path = '' as $$
declare v text;
begin
  if not horsegpt.can_staff_event(p_event) then raise exception 'HG_NOT_ALLOWED: event staff only' using errcode = '42501'; end if;
  update horsegpt.sponsor_offer_claims c set status = 'used', used_at = now() from horsegpt.sponsor_offers o where o.id = c.offer_id and o.event_id = p_event and c.code = upper(btrim(p_code)) and c.status = 'claimed' returning o.title into v;
  if v is null then raise exception 'HG_BAD_CODE: no open offer has that code' using errcode = '22023'; end if;
  return v;
end $$;

create or replace function horsegpt.sponsor_seen(p_sponsors uuid[], p_kind text)
returns void language sql security definer set search_path = '' as $$
  insert into horsegpt.sponsor_counts (sponsor_id, user_id, kind)
  select s.id, (select auth.uid()), p_kind from horsegpt.event_sponsors s where s.id = any (p_sponsors[1:50]) and horsegpt.sponsors_allowed() and horsegpt.can_view_event(s.event_id) and not horsegpt.can_staff_event(s.event_id) and p_kind in ('seen', 'opened')
  on conflict do nothing;
$$;
create or replace function horsegpt.sponsor_report(p_event uuid)
returns table (sponsor_id uuid, name text, people_saw integer, people_opened integer, claims integer, used integer)
language sql stable security definer set search_path = '' as $$
  select s.id, s.name, (select count(distinct c.user_id)::int from horsegpt.sponsor_counts c where c.sponsor_id = s.id and c.kind = 'seen'), (select count(distinct c.user_id)::int from horsegpt.sponsor_counts c where c.sponsor_id = s.id and c.kind = 'opened'),
         (select count(*)::int from horsegpt.sponsor_offer_claims k join horsegpt.sponsor_offers o on o.id = k.offer_id where o.sponsor_id = s.id and k.status <> 'hidden'), (select count(*)::int from horsegpt.sponsor_offer_claims k join horsegpt.sponsor_offers o on o.id = k.offer_id where o.sponsor_id = s.id and k.status = 'used')
    from horsegpt.event_sponsors s where s.event_id = p_event and horsegpt.can_run_event(p_event) order by s.sort, s.name;
$$;

create or replace function horsegpt.event_thanks_can(p_event uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.flag_on('producer_thanks') and horsegpt.is_member() and exists (select 1 from horsegpt.events e where e.id = p_event and horsegpt.can_view_event(p_event) and e.starts_on <= current_date and coalesce(e.ends_on, e.starts_on) + horsegpt.setting_int('producer_thanks_days') >= current_date)
     and (exists (select 1 from horsegpt.entries n where n.event_id = p_event and n.entrant_id = (select auth.uid()) and n.status not in ('scratched', 'cancelled')) or exists (select 1 from horsegpt.event_rsvps g where g.event_id = p_event and g.user_id = (select auth.uid()) and g.status = 'going') or horsegpt.can_run_event_as(p_event, (select auth.uid())));
$$;
create or replace function horsegpt.event_thanks_save(p_event uuid, p_body text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not horsegpt.event_thanks_can(p_event) then raise exception 'HG_THANKS: thank-you notes are for people who were there, for a few days after' using errcode = '42501'; end if;
  insert into horsegpt.event_thanks (event_id, body) values (p_event, btrim(p_body)) on conflict (event_id, user_id) do update set body = excluded.body, created_at = now() returning id into v_id;
  return v_id;
end $$;
create or replace function horsegpt.event_thanks_list(p_event uuid)
returns table (id uuid, who text, body text, hidden boolean, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select t.id, horsegpt.display_name(t.user_id), t.body, t.hidden_at is not null, t.created_at from horsegpt.event_thanks t where t.event_id = p_event and horsegpt.can_run_event(p_event) order by t.created_at;
$$;
create or replace function horsegpt.event_thanks_hide(p_id uuid, p_hide boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.event_thanks t set hidden_at = case when p_hide then now() end where t.id = p_id and horsegpt.can_run_event(t.event_id);
  if not found then raise exception 'HG_NOT_ALLOWED' using errcode = '42501'; end if;
end $$;

revoke all on function horsegpt.sponsor_slot_save(uuid, uuid, jsonb), horsegpt.sponsor_slot_drop(uuid), horsegpt.sponsor_board(text), horsegpt.sponsor_ask(uuid, text, text, text), horsegpt.sponsor_ask_drop(uuid), horsegpt.sponsor_asks_list(uuid), horsegpt.sponsor_ask_answer(uuid, boolean, boolean),
  horsegpt.sponsor_offer_save(uuid, uuid, jsonb), horsegpt.sponsor_offers_list(uuid), horsegpt.sponsor_offer_claim(uuid, boolean), horsegpt.sponsor_offer_use(uuid, text), horsegpt.sponsor_seen(uuid[], text), horsegpt.sponsor_report(uuid),
  horsegpt.event_thanks_can(uuid), horsegpt.event_thanks_save(uuid, text), horsegpt.event_thanks_list(uuid), horsegpt.event_thanks_hide(uuid, boolean) from public, anon, authenticated;
grant execute on function horsegpt.sponsor_slot_save(uuid, uuid, jsonb), horsegpt.sponsor_slot_drop(uuid), horsegpt.sponsor_board(text), horsegpt.sponsor_ask(uuid, text, text, text), horsegpt.sponsor_ask_drop(uuid), horsegpt.sponsor_asks_list(uuid), horsegpt.sponsor_ask_answer(uuid, boolean, boolean),
  horsegpt.sponsor_offer_save(uuid, uuid, jsonb), horsegpt.sponsor_offers_list(uuid), horsegpt.sponsor_offer_claim(uuid, boolean), horsegpt.sponsor_offer_use(uuid, text), horsegpt.sponsor_seen(uuid[], text), horsegpt.sponsor_report(uuid),
  horsegpt.event_thanks_can(uuid), horsegpt.event_thanks_save(uuid, text), horsegpt.event_thanks_list(uuid), horsegpt.event_thanks_hide(uuid, boolean) to authenticated;
insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description) values
  ('sponsor_slots', 'id', '{id}', 'event_show', 'sponsor_slot', null, 'title', null, 'belongs_to', false, true, 'A spot an event wants a sponsor for, made a node when first looked up'),
  ('sponsor_asks', 'id', '{id}', 'event_show', 'sponsor_ask', null, null, 'user_id', 'belongs_to', true, true, 'A member asking to sponsor a spot, made a node when first looked up'),
  ('sponsor_offers', 'id', '{id}', 'event_show', 'sponsor_offer', null, 'title', null, 'belongs_to', false, true, 'Something a sponsor gives people at a show, made a node when first looked up'),
  ('sponsor_offer_claims', 'id', '{id}', 'event_show', 'sponsor_offer_claim', null, null, 'user_id', 'belongs_to', true, true, 'An offer someone claimed, made a node when first looked up'),
  ('sponsor_counts', 'id', '{id}', 'event_show', 'sponsor_count', null, null, 'user_id', 'belongs_to', true, true, 'A member who saw a sponsor on a day, made a node when first looked up'),
  ('event_thanks', 'id', '{id}', 'event_show', 'event_thank_you', null, null, 'user_id', 'belongs_to', true, true, 'A thank-you note about an event, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger sponsor_slots_node after delete on horsegpt.sponsor_slots for each row execute function core.sync_node_trigger();
create trigger sponsor_asks_node after delete on horsegpt.sponsor_asks for each row execute function core.sync_node_trigger();
create trigger sponsor_offers_node after delete on horsegpt.sponsor_offers for each row execute function core.sync_node_trigger();
create trigger sponsor_offer_claims_node after delete on horsegpt.sponsor_offer_claims for each row execute function core.sync_node_trigger();
create trigger sponsor_counts_node after delete on horsegpt.sponsor_counts for each row execute function core.sync_node_trigger();
create trigger event_thanks_node after delete on horsegpt.event_thanks for each row execute function core.sync_node_trigger();
