-- After an entry is in: another horse, handing it over, credit or a refund after a scratch, the office charge added by itself, and money taken at the office for part of what is owed.
-- Additive. Undo: supabase/undo/UNDO_20261226202600_horsegpt_events_requests_money.sql
create table if not exists horsegpt.entry_requests (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references horsegpt.entries (id) on delete cascade,
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  from_user uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('horse', 'pass', 'credit', 'refund')),
  to_user uuid references auth.users (id) on delete cascade,
  to_animal uuid references horsegpt.animals (id) on delete set null,
  to_horse text check (char_length(to_horse) <= 120),
  to_rider text check (char_length(to_rider) <= 120),
  to_reg_number text check (char_length(to_reg_number) <= 60),
  to_rider_age integer check (to_rider_age between 0 and 120),
  to_agreed_at timestamptz,
  reason text check (char_length(reason) <= 500),
  amount_cents bigint not null default 0 check (amount_cents >= 0),
  card_cents bigint not null default 0 check (card_cents >= 0),
  card_back_cents bigint not null default 0 check (card_back_cents between 0 and card_cents),
  status text not null default 'asked' check (status in ('asked', 'agreed', 'yes', 'no', 'taken_back')),
  answer text check (char_length(answer) <= 500),
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists entry_requests_once_idx on horsegpt.entry_requests (entry_id, (case when kind in ('credit', 'refund') then 'money' else kind end)) where status in ('asked', 'agreed');
create unique index if not exists entry_requests_paid_once_idx on horsegpt.entry_requests (entry_id) where status = 'yes' and kind in ('credit', 'refund');
create index if not exists entry_requests_event_idx on horsegpt.entry_requests (event_id, created_at desc);
create index if not exists entry_requests_from_idx on horsegpt.entry_requests (from_user, created_at desc);
create index if not exists entry_requests_to_idx on horsegpt.entry_requests (to_user, created_at desc) where to_user is not null;
create index if not exists entry_requests_animal_idx on horsegpt.entry_requests (to_animal) where to_animal is not null;
create index if not exists entry_requests_decided_idx on horsegpt.entry_requests (decided_by) where decided_by is not null;
comment on table horsegpt.entry_requests is 'What a member asked the show office to change on an entry, and the answer. card_cents is what leaves the member''s payments here because it became credit, a refund or someone else''s entry; card_back_cents is the part of a refund that goes back on their card.';

create table if not exists horsegpt.event_credits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  office_id uuid not null references auth.users (id) on delete cascade,
  event_id uuid references horsegpt.events (id) on delete set null,
  request_id uuid references horsegpt.entry_requests (id) on delete set null,
  amount_cents bigint not null check (amount_cents <> 0),
  created_at timestamptz not null default now()
);
create index if not exists event_credits_user_idx on horsegpt.event_credits (user_id, office_id);
create index if not exists event_credits_office_idx on horsegpt.event_credits (office_id);
create index if not exists event_credits_event_idx on horsegpt.event_credits (event_id) where event_id is not null;
create index if not exists event_credits_request_idx on horsegpt.event_credits (request_id) where request_id is not null;
comment on table horsegpt.event_credits is 'Credit a show office gave a member: above zero when given, below zero when used at one of that office''s shows.';

create table if not exists horsegpt.event_office_payments (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  payer_id uuid references auth.users (id) on delete set null,
  amount_cents bigint not null check (amount_cents > 0),
  how text not null check (how in ('cash_in', 'check_in', 'card_external')),
  note text check (char_length(note) <= 300),
  ledger_id uuid,
  taken_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists event_office_payments_event_idx on horsegpt.event_office_payments (event_id, created_at desc);
create index if not exists event_office_payments_payer_idx on horsegpt.event_office_payments (payer_id, created_at desc);
create index if not exists event_office_payments_by_idx on horsegpt.event_office_payments (taken_by) where taken_by is not null;
comment on table horsegpt.event_office_payments is 'Cash, checks and the office''s own card reader, taken toward what one member owes. Each also has its line in the office money book.';

alter table horsegpt.entry_requests enable row level security; alter table horsegpt.entry_requests force row level security;
alter table horsegpt.event_credits enable row level security; alter table horsegpt.event_credits force row level security;
alter table horsegpt.event_office_payments enable row level security; alter table horsegpt.event_office_payments force row level security;
create policy entry_requests_read on horsegpt.entry_requests for select to authenticated using ((select auth.uid()) in (from_user, to_user) or horsegpt.can_staff_event(event_id));
create policy event_credits_read on horsegpt.event_credits for select to authenticated using ((select auth.uid()) in (user_id, office_id));
create policy event_office_payments_read on horsegpt.event_office_payments for select to authenticated using (payer_id = (select auth.uid()) or horsegpt.can_run_event(event_id));
revoke all on horsegpt.entry_requests, horsegpt.event_credits, horsegpt.event_office_payments from public, anon, authenticated;
grant select on horsegpt.event_credits, horsegpt.event_office_payments to authenticated;
-- What the other person typed about their horse and rider is not here: entry_requests_list says who may read it.
grant select (id, entry_id, event_id, from_user, kind, to_user, reason, amount_cents, card_cents, card_back_cents, status, answer, decided_at, created_at) on horsegpt.entry_requests to authenticated;
grant select, insert, update, delete on horsegpt.entry_requests, horsegpt.event_credits, horsegpt.event_office_payments to service_role;

-- What is owed and paid, now with office money, credit used here, and money that left with a scratch or a handed-over entry.
create or replace function horsegpt.event_owed_by(p_event uuid, p_user uuid)
returns table (total_cents bigint, paid_cents bigint, payments integer) language sql stable security definer set search_path = '' as $$
  select coalesce((select sum(n.fee_cents) from horsegpt.entries n where n.event_id = p_event and n.entrant_id = p_user and n.status not in ('scratched', 'cancelled')), 0)::bigint
       + coalesce((select sum(x.qty * x.price_cents) from horsegpt.entry_extras x where x.event_id = p_event and x.entrant_id = p_user), 0)::bigint
       + coalesce((select sum(b.qty * x.price_cents * case when x.per_night then greatest(1, b.depart_on - b.arrive_on) else 1 end)
                     from horsegpt.stall_bookings b join horsegpt.event_extras x on x.id = b.event_extra_id where b.event_id = p_event and b.owner_id = p_user and b.status <> 'cancelled'), 0)::bigint,
         greatest(0, coalesce((select sum(p.amount_cents) from horsegpt.event_payments p where p.event_id = p_event and p.payer_id = p_user and p.status = 'paid'), 0)
       + coalesce((select sum(o.amount_cents) from horsegpt.event_office_payments o where o.event_id = p_event and o.payer_id = p_user), 0)
       - coalesce((select sum(r.card_cents) from horsegpt.entry_requests r where r.event_id = p_event and r.from_user = p_user and r.status = 'yes'), 0)
       - coalesce((select sum(c.amount_cents) from horsegpt.event_credits c where c.event_id = p_event and c.user_id = p_user and c.amount_cents < 0), 0))::bigint
       + coalesce((select sum(n.fee_cents) from horsegpt.entries n where n.event_id = p_event and n.entrant_id = p_user and n.paid_how = 'office' and n.status not in ('scratched', 'cancelled')), 0)::bigint,
         (select count(*)::int from horsegpt.event_payments p where p.event_id = p_event and p.payer_id = p_user and p.status = 'paid');
$$;

-- Everything covered: the entries show as paid. One place for card, office money and credit.
create or replace function horsegpt.event_settle(p_event uuid, p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare o record;
begin
  select * into o from horsegpt.event_owed_by(p_event, p_user);
  if o.paid_cents < o.total_cents then return; end if;
  perform set_config('horsegpt.event_intake', 'on', true);
  update horsegpt.entries n set status = 'paid' where n.event_id = p_event and n.entrant_id = p_user and n.status in ('pending', 'entered');
  perform set_config('horsegpt.event_intake', 'off', true);
end $$;

-- ---------- The office charge ----------
create or replace function horsegpt.event_office_charge(p_event uuid, p_user uuid)
returns void language sql security definer set search_path = '' as $$
  insert into horsegpt.entry_extras (event_id, entrant_id, event_extra_id, qty)
  select p_event, p_user, x.id, 1 from horsegpt.event_extras x
   where x.event_id = p_event and x.kind = 'office_fee' and not exists (select 1 from horsegpt.entry_extras y where y.event_extra_id = x.id and y.entrant_id = p_user);
$$;

-- Once for each member at an event, with the first entry. It goes away again when the last entry is scratched while entries are still open.
create or replace function horsegpt.entry_office_charge()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.entrant_id is null then return null; end if;
  if tg_op = 'INSERT' then
    -- walk-ins carry the office's own account; the office takes their money by hand
    if not horsegpt.can_staff_event(new.event_id) then perform horsegpt.event_office_charge(new.event_id, new.entrant_id); end if;
  elsif new.status in ('scratched', 'cancelled') and old.status not in ('scratched', 'cancelled')
    and not exists (select 1 from horsegpt.entries n where n.event_id = new.event_id and n.entrant_id = new.entrant_id and n.status not in ('scratched', 'cancelled'))
    and exists (select 1 from horsegpt.events e where e.id = new.event_id and e.status = 'published' and (e.entries_close_at is null or e.entries_close_at > now())) then
    delete from horsegpt.entry_extras y using horsegpt.event_extras x where x.id = y.event_extra_id and x.kind = 'office_fee' and y.event_id = new.event_id and y.entrant_id = new.entrant_id;
  end if;
  return null;
end $$;
create trigger entries_office_charge after insert or update of status on horsegpt.entries for each row execute function horsegpt.entry_office_charge();

create or replace function horsegpt.entry_extras_keep()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) = old.entrant_id and not horsegpt.can_run_event(old.event_id)
     and exists (select 1 from horsegpt.event_extras x where x.id = old.event_extra_id and x.kind = 'office_fee')
     and exists (select 1 from horsegpt.entries n where n.event_id = old.event_id and n.entrant_id = old.entrant_id and n.status not in ('scratched', 'cancelled')) then
    raise exception 'HG_OFFICE_ONLY: the office charge goes with your entries' using errcode = '42501';
  end if;
  return old;
end $$;
create trigger entry_extras_keep before delete on horsegpt.entry_extras for each row execute function horsegpt.entry_extras_keep();

-- ---------- Requests ----------
-- An entry can be handed over between an adult and a teen, but it is not a way to write to each other: words go along only when these two may message.
create or replace function horsegpt.entry_words_ok(p_from uuid, p_to uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(horsegpt.youth_message_rule(p_from, p_to) = 'ok', false);
$$;
-- An entry the office brings back in is an entry again: an open ask for its money is closed, and money already given back for it doesn't count as paid.
create or replace function horsegpt.entry_back_in()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.entry_requests r set status = 'taken_back', decided_at = now() where r.entry_id = new.id and r.kind in ('credit', 'refund') and r.status = 'asked';
  if new.status <> 'paid' and exists (select 1 from horsegpt.entry_requests r where r.entry_id = new.id and r.kind in ('credit', 'refund') and r.status = 'yes') then new.paid_how := null; end if;
  return new;
end $$;
create trigger entries_request_back before update of status on horsegpt.entries for each row
  when (old.status in ('scratched', 'cancelled') and new.status not in ('scratched', 'cancelled')) execute function horsegpt.entry_back_in();

-- The office marks an entry paid. When the member's own payments here already cover it, it stays on those payments: written down as new office money, the fee would count twice.
-- An entry that was on them before (scratched and brought back in, say) is still covered unless other entries now stand on that money. Any other entry, also one whose money once went back, has to fit in what is left after everything they owe.
create or replace function horsegpt.entry_already_paid()
returns trigger language plpgsql security definer set search_path = '' as $$
declare o record; v_fees bigint; v_office bigint;
begin
  if new.fee_cents = 0 then return new; end if;
  select * into o from horsegpt.event_owed_by(new.event_id, new.entrant_id);
  if old.paid_how = 'card' and not exists (select 1 from horsegpt.entry_requests r where r.entry_id = new.id and r.from_user = new.entrant_id and r.kind in ('credit', 'refund') and r.status = 'yes') then
    select coalesce(sum(n.fee_cents) filter (where n.paid_how = 'card'), 0), coalesce(sum(n.fee_cents) filter (where n.paid_how = 'office'), 0) into v_fees, v_office
      from horsegpt.entries n where n.event_id = new.event_id and n.entrant_id = new.entrant_id and n.id <> new.id and n.status not in ('scratched', 'cancelled');
    if v_fees + new.fee_cents <= o.paid_cents - v_office then new.paid_how := 'card'; end if;
  elsif o.total_cents + (case when old.status in ('scratched', 'cancelled') then new.fee_cents else 0 end) <= o.paid_cents then new.paid_how := 'card';
  end if;
  return new;
end $$;
-- After entries_paid_how: triggers run in the order of their names.
create trigger entries_paid_how_already before update of status on horsegpt.entries for each row
  when (new.status = 'paid' and old.status <> 'paid' and new.entrant_id is not null and new.paid_how = 'office' and old.paid_how is distinct from 'office') execute function horsegpt.entry_already_paid();

-- How much of a refund can go back on the member's card: what they paid here by card, less what already went back. The rest is the office's own money to hand over.
create or replace function horsegpt.entry_card_back(p_entry uuid)
returns bigint language sql stable security definer set search_path = '' as $$
  select case when n.paid_how = 'card' then least(n.fee_cents, greatest(0,
           coalesce((select sum(p.amount_cents) from horsegpt.event_payments p where p.event_id = n.event_id and p.payer_id = n.entrant_id and p.status = 'paid'), 0)
         - coalesce((select sum(r.card_back_cents) from horsegpt.entry_requests r where r.event_id = n.event_id and r.from_user = n.entrant_id and r.status = 'yes'), 0))) else 0 end::bigint
    from horsegpt.entries n where n.id = p_entry;
$$;
create or replace function horsegpt.entry_request_do(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare r horsegpt.entry_requests%rowtype; n horsegpt.entries%rowtype; v_office uuid; v_name text; v_back bigint; v_to uuid; v_rider text; v_most integer;
begin
  select * into r from horsegpt.entry_requests where id = p_id for update;
  select * into n from horsegpt.entries where id = r.entry_id for update;
  select e.owner_id into v_office from horsegpt.events e where e.id = r.event_id;
  v_name := coalesce(r.to_horse, (select a.name from horsegpt.animals a where a.id = r.to_animal));
  if r.kind in ('credit', 'refund') then
    if n.status not in ('scratched', 'cancelled') then raise exception 'HG_BACK_IN: the entry is in again' using errcode = '22023'; end if;
  else
    -- the same two rules as a new entry: one horse and rider once in a class, and the most horses for one rider
    v_to := case when r.kind = 'pass' then r.to_user else n.entrant_id end;
    v_rider := lower(btrim(case when r.kind = 'pass' then coalesce(r.to_rider, horsegpt.display_name(r.to_user)) else coalesce(n.rider_name, '') end));
    if exists (select 1 from horsegpt.entries x where x.class_id = n.class_id and x.id <> n.id and x.entrant_id = v_to and x.status not in ('scratched', 'cancelled')
               and (x.animal_id = r.to_animal or (r.to_animal is null and lower(x.horse_name) = lower(v_name))) and lower(btrim(coalesce(x.rider_name, ''))) = v_rider) then
      raise exception 'HG_ALREADY_IN: % is already in that class', coalesce(v_name, 'that horse') using errcode = '22023';
    end if;
    select c.max_horses_per_rider into v_most from horsegpt.classes c where c.id = n.class_id;
    if r.kind = 'pass' and (select count(*) from horsegpt.entries x where x.class_id = n.class_id and x.id <> n.id and x.status not in ('scratched', 'cancelled')
         and coalesce(x.rider_profile_id::text, nullif(lower(btrim(x.rider_name)), ''), x.entrant_id::text) = coalesce(nullif(v_rider, ''), v_to::text)) >= v_most then
      raise exception 'HG_MAX_HORSES: % horses per rider in this class', v_most using errcode = '22023';
    end if;
  end if;
  perform set_config('horsegpt.event_intake', 'on', true);
  if r.kind = 'horse' then
    update horsegpt.entries set animal_id = r.to_animal, registry_horse_id = null, horse_name = left(v_name, 120), horse_reg_number = r.to_reg_number where id = n.id;
  elsif r.kind = 'pass' then
    if n.paid_how = 'card' then update horsegpt.entry_requests set card_cents = n.fee_cents where id = r.id; end if;
    update horsegpt.entries set entrant_id = r.to_user, rider_profile_id = null, animal_id = r.to_animal, registry_horse_id = null, horse_name = left(v_name, 120), horse_reg_number = r.to_reg_number,
           rider_name = coalesce(r.to_rider, horsegpt.display_name(r.to_user)), rider_age = r.to_rider_age, terms_agreed_at = r.to_agreed_at, notes = null, division_pick = null, paid_how = case when paid_how is not null then 'office' end where id = n.id;
    perform horsegpt.event_office_charge(r.event_id, r.to_user);
    -- the office charge goes with entries: it leaves with the last one, while entries are still open
    if not exists (select 1 from horsegpt.entries x where x.event_id = r.event_id and x.entrant_id = r.from_user and x.status not in ('scratched', 'cancelled'))
       and exists (select 1 from horsegpt.events e where e.id = r.event_id and e.status = 'published' and (e.entries_close_at is null or e.entries_close_at > now())) then
      delete from horsegpt.entry_extras y using horsegpt.event_extras x where x.id = y.event_extra_id and x.kind = 'office_fee' and y.event_id = r.event_id and y.entrant_id = r.from_user;
    end if;
  else
    v_back := case when r.kind = 'refund' then horsegpt.entry_card_back(n.id) else 0 end;
    if n.paid_how = 'card' then update horsegpt.entry_requests set card_cents = n.fee_cents, card_back_cents = v_back where id = r.id; end if;
    if r.kind = 'credit' then
      insert into horsegpt.event_credits (user_id, office_id, event_id, request_id, amount_cents) values (r.from_user, v_office, r.event_id, r.id, n.fee_cents);
    elsif n.fee_cents > v_back then
      insert into horsegpt.office_ledger (event_id, kind, amount_cents, entry_id, payer_name, note, device_id)
      values (r.event_id, 'refund', v_back - n.fee_cents, n.id, left(horsegpt.display_name(r.from_user), 120), 'Refund for a scratched entry', 'web');
    end if;
  end if;
  perform set_config('horsegpt.event_intake', 'off', true);
end $$;

create or replace function horsegpt.entry_request(p_entry uuid, p_kind text, p jsonb default '{}'::jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); n record; v_id uuid; v_closed boolean; v_animal uuid := nullif(p ->> 'animal_id', '')::uuid; v_horse text := left(nullif(btrim(p ->> 'horse_name'), ''), 120); v_to uuid := nullif(p ->> 'to_user', '')::uuid; v_reason text := left(nullif(btrim(p ->> 'reason'), ''), 500); v_quiet boolean := false;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.flag_on('event_requests') then raise exception 'HG_OFF' using errcode = '22023'; end if;
  if p_kind not in ('horse', 'pass', 'credit', 'refund') then raise exception 'HG_BAD_VALUE' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.entry_requests x where x.from_user = v_me and x.created_at > now() - interval '1 day') >= horsegpt.setting_int('event_requests_per_day') then
    raise exception 'HG_RATE_LIMIT: % a day', horsegpt.setting_int('event_requests_per_day') using errcode = '54000'; end if;
  select x.*, c.name class_name, c.status class_status, e.name event_name, e.slug, e.owner_id office, e.status event_status, e.entries_close_at into n
    from horsegpt.entries x join horsegpt.classes c on c.id = x.class_id join horsegpt.events e on e.id = x.event_id where x.id = p_entry and x.entrant_id = v_me for update of x;
  if not found then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if exists (select 1 from horsegpt.results r where r.entry_id = p_entry) then raise exception 'HG_ALREADY_RAN' using errcode = '22023'; end if;
  v_closed := n.class_status <> 'open' or n.event_status <> 'published' or coalesce(n.entries_close_at < now(), false);
  if p_kind in ('credit', 'refund') then
    if n.status not in ('scratched', 'cancelled') then raise exception 'HG_SCRATCH_FIRST' using errcode = '22023'; end if;
    if n.paid_how is null or n.fee_cents = 0 or (p_kind = 'credit' and n.office is null) or exists (select 1 from horsegpt.entry_requests x where x.entry_id = p_entry and x.status = 'yes' and x.kind in ('credit', 'refund')) then
      raise exception 'HG_NOTHING_PAID' using errcode = '22023'; end if;
  elsif n.status not in ('pending', 'entered', 'paid') then raise exception 'HG_OFFICE_ONLY' using errcode = '42501';
  end if;
  if p_kind = 'horse' then
    if v_animal is not null and not horsegpt.can_enter_animal(v_animal) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
    if v_animal is null and v_horse is null then raise exception 'HG_NO_HORSE' using errcode = '22023'; end if;
  elsif p_kind = 'pass' and not exists (select 1 from horsegpt.event_people(n.event_id) x where x.user_id = v_to) then raise exception 'HG_NOT_FOUND' using errcode = '22023';
  end if;
  if p_kind = 'pass' and v_reason is not null and not horsegpt.entry_words_ok(v_me, v_to) then v_reason := null; v_quiet := true; end if;
  update horsegpt.entry_requests x set status = 'taken_back', decided_at = now() where x.entry_id = p_entry and x.status in ('asked', 'agreed') and (x.kind = p_kind or (x.kind in ('credit', 'refund') and p_kind in ('credit', 'refund')));
  insert into horsegpt.entry_requests (entry_id, event_id, from_user, kind, to_user, to_animal, to_horse, to_reg_number, reason, amount_cents)
  values (p_entry, n.event_id, v_me, p_kind, case when p_kind = 'pass' then v_to end, case when p_kind = 'horse' then v_animal end, case when p_kind = 'horse' then v_horse end,
          case when p_kind = 'horse' then left(nullif(btrim(p ->> 'reg_number'), ''), 60) end, v_reason, case when p_kind in ('credit', 'refund') then n.fee_cents else 0 end) returning id into v_id;
  if p_kind = 'horse' and not v_closed then -- before entries close it is simply the member's own change
    perform horsegpt.entry_request_do(v_id);
    update horsegpt.entry_requests set status = 'yes', decided_at = now() where id = v_id;
    return 'done';
  end if;
  if p_kind = 'pass' then
    perform horsegpt.notify(v_to, 'invites', 'event_entry_pass', horsegpt.display_name(v_me) || ' wants to hand you an entry', n.class_name || ' at ' || n.event_name, '/events/' || n.slug || '#enter', v_me, 'event', n.event_id);
  else
    perform horsegpt.notify(n.office, 'reminders', 'event_entry_request', horsegpt.display_name(v_me) || case p_kind when 'horse' then ' asks to change a horse' when 'credit' then ' asks for credit' else ' asks for a refund' end,
      n.class_name || ' at ' || n.event_name, '/producer/events/' || n.event_id || '?tab=entries', v_me, 'event', n.event_id);
  end if;
  return case when v_quiet then 'asked_no_note' else 'asked' end;
end $$;

-- The person an entry is handed to says yes with their own horse; the office says the last word once entries are closed. Everything else is the office's answer.
create or replace function horsegpt.entry_request_answer(p_id uuid, p_yes boolean, p jsonb default '{}'::jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); r horsegpt.entry_requests%rowtype; n record; v_office boolean; v_next text; v_animal uuid := nullif(p ->> 'animal_id', '')::uuid; v_horse text := left(nullif(btrim(p ->> 'horse_name'), ''), 120); v_note text := left(nullif(btrim(p ->> 'note'), ''), 500);
begin
  select * into r from horsegpt.entry_requests x where x.id = p_id and x.status in ('asked', 'agreed') for update;
  if not found then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  select x.status, x.entrant_id, c.name class_name, c.status class_status, e.name event_name, e.slug, e.owner_id office, e.status event_status, e.entries_close_at, e.entry_terms into n
    from horsegpt.entries x join horsegpt.classes c on c.id = x.class_id join horsegpt.events e on e.id = x.event_id where x.id = r.entry_id;
  if v_me = r.from_user and not p_yes then
    update horsegpt.entry_requests set status = 'taken_back', decided_at = now() where id = p_id;
    return 'taken_back';
  end if;
  v_office := horsegpt.can_run_event(r.event_id);
  if r.kind = 'pass' and r.status = 'asked' then
    if v_me is distinct from r.to_user then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  elsif not v_office then raise exception 'HG_OFFICE_ONLY' using errcode = '42501';
  end if;
  if p_yes and (n.entrant_id is distinct from r.from_user or exists (select 1 from horsegpt.results x where x.entry_id = r.entry_id) or (r.kind in ('horse', 'pass') and n.status in ('scratched', 'cancelled'))) then
    raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if r.kind = 'pass' and r.status = 'asked' and p_yes then
    if v_animal is not null and not horsegpt.can_enter_animal(v_animal) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
    if v_animal is null and v_horse is null then raise exception 'HG_NO_HORSE' using errcode = '22023'; end if;
    if n.entry_terms is not null and coalesce((p ->> 'agreed')::boolean, false) is not true then raise exception 'HG_AGREE' using errcode = '22023'; end if;
    update horsegpt.entry_requests set to_animal = v_animal, to_horse = v_horse, to_rider = left(nullif(btrim(p ->> 'rider_name'), ''), 120), to_reg_number = left(nullif(btrim(p ->> 'reg_number'), ''), 60),
           to_rider_age = nullif(p ->> 'rider_age', '')::int, to_agreed_at = case when (p ->> 'agreed')::boolean then now() end where id = p_id;
  end if;
  if r.kind = 'pass' and r.status = 'asked' and not horsegpt.entry_words_ok(v_me, r.from_user) then v_note := null; end if;
  v_next := case when not p_yes then 'no' when r.kind = 'pass' and r.status = 'asked' and (n.class_status <> 'open' or n.event_status <> 'published' or coalesce(n.entries_close_at < now(), false)) then 'agreed' else 'yes' end;
  if v_next = 'yes' then perform horsegpt.entry_request_do(p_id); end if;
  update horsegpt.entry_requests set status = v_next, answer = v_note, decided_by = v_me, decided_at = now() where id = p_id;
  if v_next = 'agreed' then
    perform horsegpt.notify(n.office, 'reminders', 'event_entry_request', horsegpt.display_name(r.from_user) || ' hands an entry to ' || horsegpt.display_name(r.to_user), n.class_name || ' at ' || n.event_name, '/producer/events/' || r.event_id || '?tab=entries', v_me, 'event', r.event_id);
  else
    perform horsegpt.notify(r.from_user, 'reminders', 'event_entry_answer', case r.kind when 'horse' then 'Horse change' when 'pass' then 'Handing over your entry' when 'credit' then 'Credit' else 'Refund' end || case when p_yes then ': yes' else ': no' end,
      n.class_name || ' at ' || n.event_name, '/events/' || n.slug || '#enter', v_me, 'event', r.event_id);
    if r.kind = 'pass' and r.status = 'agreed' then
      perform horsegpt.notify(r.to_user, 'reminders', 'event_entry_answer', case when p_yes then 'The entry is yours' else 'The office said no to the entry' end, n.class_name || ' at ' || n.event_name, '/events/' || n.slug || '#enter', v_me, 'event', r.event_id);
    end if;
  end if;
  return v_next;
end $$;

create or replace function horsegpt.entry_requests_list(p_event uuid)
returns table (id uuid, entry_id uuid, kind text, status text, class_name text, horse_name text, from_name text, to_name text, to_horse text, reason text, answer text, amount_cents bigint, fee_cents bigint, card_back_cents bigint, mine boolean, to_me boolean, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id, r.entry_id, r.kind, r.status, c.name, case when k.ok or n.entrant_id = (select auth.uid()) then n.horse_name end, horsegpt.display_name(r.from_user), horsegpt.display_name(r.to_user),
         case when k.ok or r.to_user = (select auth.uid()) then coalesce(r.to_horse, (select a.name from horsegpt.animals a where a.id = r.to_animal)) end,
         r.reason, r.answer, r.amount_cents, n.fee_cents, case when r.kind = 'refund' and r.status in ('asked', 'agreed') then horsegpt.entry_card_back(n.id) else r.card_back_cents end, r.from_user = (select auth.uid()), r.to_user = (select auth.uid()), r.created_at
    from horsegpt.entry_requests r join horsegpt.entries n on n.id = r.entry_id join horsegpt.classes c on c.id = n.class_id
    -- the names either of them typed stay between that person and the office when the two may not message
    cross join lateral (select r.kind <> 'pass' or horsegpt.can_staff_event(p_event) or horsegpt.entry_words_ok(r.from_user, r.to_user) ok) k
   where r.event_id = p_event and r.status <> 'taken_back' and ((select auth.uid()) in (r.from_user, r.to_user) or (horsegpt.can_staff_event(p_event) and not (r.kind = 'pass' and r.status = 'asked')))
   order by r.status in ('asked', 'agreed') desc, r.created_at desc limit 300;
$$;

-- ---------- Credit and office money ----------
create or replace function horsegpt.event_credit_left(p_event uuid)
returns bigint language sql stable security definer set search_path = '' as $$
  select coalesce(sum(c.amount_cents), 0)::bigint from horsegpt.event_credits c join horsegpt.events e on e.id = p_event and e.owner_id = c.office_id where c.user_id = (select auth.uid());
$$;
create or replace function horsegpt.event_credit_use(p_event uuid)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_left bigint; v_use bigint; o record;
begin
  if not horsegpt.can_view_event(p_event) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('event_credit:' || v_me::text, 0));
  select * into o from horsegpt.event_owed_by(p_event, v_me);
  v_left := horsegpt.event_credit_left(p_event);
  v_use := least(v_left, greatest(0, o.total_cents - o.paid_cents));
  if v_use <= 0 then raise exception 'HG_NO_CREDIT' using errcode = '22023'; end if;
  insert into horsegpt.event_credits (user_id, office_id, event_id, amount_cents) select v_me, e.owner_id, p_event, -v_use from horsegpt.events e where e.id = p_event;
  perform horsegpt.event_settle(p_event, v_me);
  return v_use;
end $$;

create or replace function horsegpt.event_owed_list(p_event uuid)
returns table (user_id uuid, name text, entries integer, total_cents bigint, paid_cents bigint, credit_cents bigint)
language sql stable security definer set search_path = '' as $$
  select u.uid, horsegpt.display_name(u.uid), (select count(*)::int from horsegpt.entries n where n.event_id = p_event and n.entrant_id = u.uid and n.status not in ('scratched', 'cancelled')), o.total_cents, o.paid_cents,
         (select coalesce(sum(c.amount_cents), 0)::bigint from horsegpt.event_credits c join horsegpt.events e on e.id = p_event and e.owner_id = c.office_id where c.user_id = u.uid)
    from (select n.entrant_id uid from horsegpt.entries n where n.event_id = p_event union select x.entrant_id from horsegpt.entry_extras x where x.event_id = p_event
          union select b.owner_id from horsegpt.stall_bookings b where b.event_id = p_event) u
    cross join lateral horsegpt.event_owed_by(p_event, u.uid) o
   where horsegpt.can_run_event(p_event) and u.uid is not null and (o.total_cents > 0 or o.paid_cents > 0) order by o.total_cents - o.paid_cents desc, 2 limit 2000;
$$;

create or replace function horsegpt.office_take_payment(p_event uuid, p_payer uuid, p_cents bigint, p_how text, p_note text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_ledger uuid; v_left bigint;
begin
  if not horsegpt.can_run_event(p_event) then raise exception 'HG_OFFICE_ONLY' using errcode = '42501'; end if;
  if p_cents is null or p_cents <= 0 or p_how not in ('cash_in', 'check_in', 'card_external') then raise exception 'HG_BAD_VALUE' using errcode = '22023'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('event_office_pay:' || p_event::text || p_payer::text, 0));
  select greatest(0, l.total_cents - l.paid_cents) into v_left from horsegpt.event_owed_list(p_event) l where l.user_id = p_payer;
  if not found then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if p_cents > v_left then raise exception 'HG_MORE_THAN_OWED' using errcode = '22023'; end if; -- also stops the same payment being taken twice
  insert into horsegpt.office_ledger (event_id, kind, amount_cents, payer_name, note, device_id) values (p_event, p_how, p_cents, left(horsegpt.display_name(p_payer), 120), left(nullif(btrim(p_note), ''), 300), 'web') returning id into v_ledger;
  insert into horsegpt.event_office_payments (event_id, payer_id, amount_cents, how, note, ledger_id, taken_by) values (p_event, p_payer, p_cents, p_how, left(nullif(btrim(p_note), ''), 300), v_ledger, (select auth.uid())) returning id into v_id;
  perform horsegpt.event_settle(p_event, p_payer);
  return v_id;
end $$;

-- A card payment the card company gave back in full already left the count: don't take its refund off twice.
create or replace function horsegpt.event_payment_refunded()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.entry_requests r set card_cents = r.card_cents - r.card_back_cents, card_back_cents = 0 where r.event_id = new.event_id and r.from_user = new.payer_id and r.kind = 'refund' and r.status = 'yes';
  return null;
end $$;
create trigger event_payments_refunded after update of status on horsegpt.event_payments for each row when (new.status = 'refunded' and old.status = 'paid') execute function horsegpt.event_payment_refunded();

revoke all on function horsegpt.event_settle(uuid, uuid), horsegpt.event_office_charge(uuid, uuid), horsegpt.entry_office_charge(), horsegpt.entry_extras_keep(), horsegpt.entry_card_back(uuid), horsegpt.entry_words_ok(uuid, uuid), horsegpt.entry_back_in(), horsegpt.entry_already_paid(), horsegpt.entry_request_do(uuid), horsegpt.entry_request(uuid, text, jsonb),
  horsegpt.entry_request_answer(uuid, boolean, jsonb), horsegpt.entry_requests_list(uuid), horsegpt.event_credit_left(uuid), horsegpt.event_credit_use(uuid), horsegpt.event_owed_list(uuid),
  horsegpt.office_take_payment(uuid, uuid, bigint, text, text), horsegpt.event_payment_refunded() from public, anon, authenticated;
grant execute on function horsegpt.entry_request(uuid, text, jsonb), horsegpt.entry_request_answer(uuid, boolean, jsonb), horsegpt.entry_requests_list(uuid), horsegpt.event_credit_left(uuid), horsegpt.event_credit_use(uuid),
  horsegpt.event_owed_list(uuid), horsegpt.office_take_payment(uuid, uuid, bigint, text, text) to authenticated;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('entry_requests', 'id', '{id}', 'entry_run_result', 'entry_request', null, null, 'from_user', 'belongs_to', true, true, 'A change asked for on an entry, made a node when first looked up'),
  ('event_credits', 'id', '{id}', 'financial_ledger_entry', 'event_credit', null, null, 'user_id', 'belongs_to', true, true, 'Credit with a show office, made a node when first looked up'),
  ('event_office_payments', 'id', '{id}', 'financial_ledger_entry', 'event_office_payment', null, null, 'payer_id', 'belongs_to', true, true, 'Money a show office took toward what is owed, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger entry_requests_node after delete on horsegpt.entry_requests for each row execute function core.sync_node_trigger();
create trigger event_credits_node after delete on horsegpt.event_credits for each row execute function core.sync_node_trigger();
create trigger event_office_payments_node after delete on horsegpt.event_office_payments for each row execute function core.sync_node_trigger();
