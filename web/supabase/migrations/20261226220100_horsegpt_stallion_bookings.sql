-- A stallion's seasons, his page and rules, booking requests with an answer, places and a waiting list, breeding rights and rebreeds. Additive.
-- Undo: web/supabase/undo/UNDO_20261226220100_horsegpt_stallion_bookings.sql
alter table horsegpt.stallion_details
  add column if not exists about text check (char_length(about) <= 3000),
  add column if not exists mare_needs text check (char_length(mare_needs) <= 1000),
  add column if not exists shipping_note text check (char_length(shipping_note) <= 1000),
  add column if not exists collection_days text[] not null default '{}' check (collection_days <@ array['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']),
  add column if not exists order_cutoff_hour int check (order_cutoff_hour between 0 and 23),
  add column if not exists instant_booking boolean not null default false,
  add column if not exists needs_contract boolean not null default false,
  add column if not exists offspring_tag_rule text not null default 'anyone' check (offspring_tag_rule in ('anyone', 'approve', 'nobody'));

create table if not exists horsegpt.stallion_seasons (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  season_year int not null check (season_year between 1950 and 2100),
  fee_cents bigint check (fee_cents between 0 and 10000000000),
  booking_fee_cents bigint check (booking_fee_cents between 0 and 10000000000),
  chute_fee_cents bigint check (chute_fee_cents between 0 and 10000000000),
  live_foal boolean not null default false,
  places int check (places between 0 and 10000),
  is_open boolean not null default true,
  note text check (char_length(note) <= 600),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (animal_id, season_year)
);
create index if not exists idx_stallion_seasons_by on horsegpt.stallion_seasons (created_by);

create table if not exists horsegpt.breeding_rights (
  id uuid primary key default gen_random_uuid(),
  stallion_animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  holder_name text not null check (char_length(btrim(holder_name)) between 2 and 120),
  a_year int not null default 1 check (a_year between 1 and 500),
  from_year int not null check (from_year between 1950 and 2100),
  to_year int check (to_year between 1950 and 2100),
  note text check (char_length(note) <= 600),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (to_year is null or to_year >= from_year)
);
create index if not exists idx_breeding_rights_stallion on horsegpt.breeding_rights (stallion_animal_id);
create index if not exists idx_breeding_rights_by on horsegpt.breeding_rights (created_by);

-- asked_at is set only on a request from the mare's side, so older and hand-typed breedings have no answer to wait for.
alter table horsegpt.breedings
  add column if not exists asked_at timestamptz,
  add column if not exists booking_state text check (booking_state in ('waiting', 'accepted', 'declined', 'waitlisted', 'withdrawn')),
  add column if not exists booking_answer text check (char_length(booking_answer) <= 600),
  add column if not exists answered_at timestamptz,
  add column if not exists answered_by uuid references auth.users (id) on delete set null,
  add column if not exists mare_reg_number text check (char_length(mare_reg_number) <= 80),
  add column if not exists rebreed_of uuid references horsegpt.breedings (id) on delete set null,
  add column if not exists breeding_right_id uuid references horsegpt.breeding_rights (id) on delete set null;
create index if not exists idx_breedings_answered_by on horsegpt.breedings (answered_by);
create index if not exists idx_breedings_rebreed on horsegpt.breedings (rebreed_of);
create index if not exists idx_breedings_right on horsegpt.breedings (breeding_right_id);
create index if not exists idx_breedings_booking on horsegpt.breedings (stallion_animal_id, booking_state) where booking_state is not null;

-- Whoever works for the stallion: his owner and editors, his manager, and the farm he stands at.
create or replace function horsegpt.stallion_side(p_animal uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.can_edit_animal(p_animal) or horsegpt.has_animal_tie(p_animal, array['stallion_manager', 'standing_location']);
$$;
-- Everyone who sits on either side of one breeding. A linked parent counts for their child.
create or replace function horsegpt.breeding_party(p_breeding uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case when b.stallion_animal_id is not null and (horsegpt.stallion_side(b.stallion_animal_id) or horsegpt.horse_owner_or_parent(b.stallion_animal_id)) then 'stallion'
              when b.created_by = (select auth.uid()) or horsegpt.is_linked_parent((select auth.uid()), b.created_by)
                or (b.mare_animal_id is not null and (horsegpt.can_edit_animal(b.mare_animal_id) or horsegpt.horse_owner_or_parent(b.mare_animal_id))) then 'mare' end
    from horsegpt.breedings b where b.id = p_breeding and (select auth.uid()) is not null;
$$;

-- Whether I may write a note to the other side. No when one of us is under 18 and the youth message rule says no.
-- Real registration numbers, never the record id a registry lookup keeps. Read inside other functions, or by a breeding's sides: each side its own horse's, and the other's once a booking was asked for and accepted.
create or replace function horsegpt.reg_number(p_animal uuid)
returns text language sql stable security definer set search_path = '' as $$
  select i.value from horsegpt_lockbox.animal_identifiers i where i.animal_id = p_animal and i.kind = 'registration' order by i.created_at limit 1;
$$;
create or replace function horsegpt.breeding_reg_numbers(p_breedings uuid[])
returns table (id uuid, mare text, stallion text) language sql stable security definer set search_path = '' as $$
  select b.id,
         coalesce(case when k.booked or horsegpt.can_edit_animal(b.mare_animal_id) or horsegpt.horse_owner_or_parent(b.mare_animal_id) then horsegpt.reg_number(b.mare_animal_id) end, b.mare_reg_number),
         case when k.booked or horsegpt.stallion_side(b.stallion_animal_id) or horsegpt.horse_owner_or_parent(b.stallion_animal_id) then horsegpt.reg_number(b.stallion_animal_id) end
    from horsegpt.breedings b cross join lateral (select b.asked_at is not null and b.booking_state is not distinct from 'accepted' as booked) k
   where b.id = any (p_breedings) and horsegpt.breeding_party(b.id) is not null;
$$;
-- A horse I may name in a breeding: one I work for, or one I can see whose owner and I haven't blocked each other.
create or replace function horsegpt.breeding_horse_ok(p_animal uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.stallion_side(p_animal) or (horsegpt.can_view_animal(p_animal)
     and not horsegpt.blocked_either((select a.owner_id from horsegpt.animals a where a.id = p_animal)));
$$;
-- Horses I may already see that carry one of these numbers, so a report read in can point at the mare.
create or replace function horsegpt.horses_by_reg_number(p_numbers text[])
returns table (number text, name text) language sql stable security definer set search_path = '' as $$
  select n.v, a.name from (select distinct x as v from unnest(p_numbers[1:2000]) x) n
    join horsegpt_lockbox.animal_identifiers i on i.kind = 'registration' and i.value_norm = upper(regexp_replace(n.v, '[^A-Za-z0-9]', '', 'g')) and i.value_norm <> ''
    join horsegpt.animals a on a.id = i.animal_id where horsegpt.is_member() and horsegpt.can_view_animal(a.id);
$$;
create or replace function horsegpt.breeding_note_ok(p_breeding uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select o.other = (select auth.uid()) or horsegpt.youth_message_rule((select auth.uid()), o.other) = 'ok'
    from (select case horsegpt.breeding_party(b.id) when 'stallion' then b.created_by when 'mare' then s.owner_id end as other
            from horsegpt.breedings b join horsegpt.animals s on s.id = b.stallion_animal_id where b.id = p_breeding) o), false);
$$;

-- Only the functions below may write the answer to a request. A direct write by a member is refused.
create or replace function horsegpt.guard_breeding_answer()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if tg_op = 'INSERT' then
    if num_nonnulls(new.asked_at, new.booking_state, new.booking_answer, new.answered_at, new.answered_by, new.rebreed_of) > 0 then
      raise exception 'HG_NOT_ALLOWED: a booking is asked for on the stallion''s page' using errcode = '42501';
    end if;
  elsif (new.asked_at, new.booking_state, new.booking_answer, new.answered_at, new.answered_by, new.rebreed_of)
        is distinct from (old.asked_at, old.booking_state, old.booking_answer, old.answered_at, old.answered_by, old.rebreed_of)
     or (old.asked_at is not null and (new.stallion_animal_id is distinct from old.stallion_animal_id or new.season_year is distinct from old.season_year or new.created_by is distinct from old.created_by)) then
    raise exception 'HG_NOT_ALLOWED: only the stallion''s side answers a booking' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and old.asked_at is not null and (new.fee_cents, new.fee_paid_cents) is distinct from (old.fee_cents, old.fee_paid_cents)
     and not (old.stallion_animal_id is not null and horsegpt.stallion_side(old.stallion_animal_id)) then
    raise exception 'HG_NOT_ALLOWED: the stallion''s side sets the fee and marks it paid' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and old.booking_state in ('declined', 'withdrawn') and new.status is distinct from old.status then
    raise exception 'HG_NOT_ALLOWED: that request is closed; send a new one' using errcode = '42501';
  end if;
  -- No record of a horse the writer can't see, and an existing breeding only moves to a mare the writer edits.
  if (new.mare_animal_id is not null and ((tg_op = 'INSERT' and not horsegpt.breeding_horse_ok(new.mare_animal_id))
        or (tg_op = 'UPDATE' and new.mare_animal_id is distinct from old.mare_animal_id and not horsegpt.can_edit_animal(new.mare_animal_id))))
     or (new.stallion_animal_id is not null and (tg_op = 'INSERT' or new.stallion_animal_id is distinct from old.stallion_animal_id) and not horsegpt.breeding_horse_ok(new.stallion_animal_id)) then
    raise exception 'HG_NOT_FOUND: that horse isn''t one you can add; type the name instead' using errcode = '42501';
  end if;
  if new.breeding_right_id is not null and (tg_op = 'INSERT' or new.breeding_right_id is distinct from old.breeding_right_id)
     and not (horsegpt.stallion_side(new.stallion_animal_id) and exists (select 1 from horsegpt.breeding_rights r where r.id = new.breeding_right_id and r.stallion_animal_id = new.stallion_animal_id)) then
    raise exception 'HG_NOT_FOUND: that breeding right is not this stallion''s' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger breedings_answer_guard before insert or update on horsegpt.breedings for each row execute function horsegpt.guard_breeding_answer();

-- Mares booked to him from one season to another. A breeding somebody else typed on their own mare's page is not a booking, so it can't fill his season. A rebreed in the same season keeps the first one's place.
create or replace function horsegpt.stallion_booked(p_stallion uuid, p_from int, p_to int)
returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from horsegpt.breedings b
   where b.stallion_animal_id = p_stallion and b.season_year between p_from and p_to and b.status <> 'cancelled'
     and not exists (select 1 from horsegpt.breedings r where r.rebreed_of = b.id and r.season_year = b.season_year and r.status <> 'cancelled' and coalesce(r.booking_state, 'accepted') = 'accepted')
     and (b.booking_state = 'accepted' or (b.booking_state is null and (
          b.created_by = (select a.owner_id from horsegpt.animals a where a.id = p_stallion)
          or exists (select 1 from horsegpt.animal_ties t left join horsegpt.profiles p on p.id = t.party_profile_id
                      where t.animal_id = p_stallion and t.status = 'active' and b.created_by in (t.party_user_id, p.owner_id)))));
$$;
create or replace function horsegpt.stallion_places_left(p_stallion uuid, p_year int)
returns int language sql stable security definer set search_path = '' as $$
  select greatest(0, s.places - horsegpt.stallion_booked(p_stallion, p_year, p_year))
    from horsegpt.stallion_seasons s where s.animal_id = p_stallion and s.season_year = p_year and s.places is not null;
$$;

-- Tells the owner and the people who manage the stallion.
create or replace function horsegpt.stallion_side_tell(p_stallion uuid, p_kind text, p_title text, p_body text, p_link text, p_ref uuid)
returns void language sql security definer set search_path = '' as $$
  select horsegpt.notify(w.who, 'messages', p_kind, p_title, p_body, p_link, (select auth.uid()), 'breeding', p_ref)
    from (select a.owner_id as who from horsegpt.animals a where a.id = p_stallion
          union select coalesce(t.party_user_id, p.owner_id) from horsegpt.animal_ties t left join horsegpt.profiles p on p.id = t.party_profile_id
           where t.animal_id = p_stallion and t.status = 'active' and (t.end_date is null or t.end_date >= current_date) and t.role = 'stallion_manager') w
   where w.who is not null;
$$;

-- The request as it was, now with the season's rules: closed seasons refuse, full ones go to the waiting list, and instant booking answers itself.
create or replace function horsegpt.stallion_booking_request(p_stallion uuid, p_mare_animal uuid default null, p_mare_name text default null, p_mare_registry_id text default null, p_method text default null, p_season_year integer default null, p_note text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_owner uuid; v_name text; v_methods text[]; v_mare text; v_id uuid; v_instant boolean;
  v_year int := coalesce(p_season_year, extract(year from now())::int); v_season horsegpt.stallion_seasons; v_left int; v_state text; v_note text := nullif(left(btrim(coalesce(p_note, '')), 2000), '');
begin
  if v_me is null or not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select a.owner_id, a.name, sd.methods, sd.instant_booking into v_owner, v_name, v_methods, v_instant
  from horsegpt.stallion_details sd join horsegpt.animals a on a.id = sd.animal_id
  where sd.animal_id = p_stallion and sd.accepting_bookings and a.visibility = 'members' and a.hidden_at is null
    and horsegpt.account_active(a.owner_id) and not horsegpt.blocked_either(a.owner_id)
  for update of sd;
  if v_owner is null then raise exception 'HG_NOT_FOUND: this stallion is not taking bookings' using errcode = '22023'; end if;
  if v_owner = v_me then raise exception 'HG_OWN_STALLION: add bookings to your own stallion from his page' using errcode = '22023'; end if;
  if v_note is not null and horsegpt.youth_message_rule(v_me, v_owner) <> 'ok' then
    raise exception 'HG_YOUTH: leave the note empty; a parent can write to them' using errcode = '22023';
  end if;
  if p_mare_animal is not null then
    if not horsegpt.can_edit_animal(p_mare_animal) then
      raise exception 'HG_NOT_FOUND: mare not found' using errcode = '42501';
    end if;
    select a.name into v_mare from horsegpt.animals a where a.id = p_mare_animal;
  else
    v_mare := nullif(left(btrim(coalesce(p_mare_name, '')), 120), '');
    if v_mare is null then raise exception 'HG_BAD_MARE: pick your mare or type her name' using errcode = '22023'; end if;
  end if;
  if p_method is not null and (p_method not in ('live_cover', 'fresh_cooled', 'frozen', 'ai_on_farm', 'embryo_transfer', 'icsi')
       or (cardinality(v_methods) > 0 and not p_method = any (v_methods))) then
    raise exception 'HG_BAD_METHOD: this stallion does not offer that method' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.breedings b where b.created_by = v_me and b.created_at > now() - interval '1 day') >= horsegpt.setting_int('stallion_bookings_per_day', 20) then
    raise exception 'HG_RATE_LIMIT: % booking requests a day; try again tomorrow', horsegpt.setting_int('stallion_bookings_per_day', 20) using errcode = '54000';
  end if;
  if p_mare_animal is not null and exists (select 1 from horsegpt.breedings b where b.stallion_animal_id = p_stallion and b.season_year = v_year and b.mare_animal_id = p_mare_animal and b.booking_state in ('waiting', 'waitlisted')) then
    raise exception 'HG_TWICE: you already asked for this mare' using errcode = '22023';
  end if;
  select * into v_season from horsegpt.stallion_seasons s where s.animal_id = p_stallion and s.season_year = v_year;
  if v_season.id is not null and not v_season.is_open then raise exception 'HG_CLOSED: that season is not open' using errcode = '22023'; end if;
  v_left := horsegpt.stallion_places_left(p_stallion, v_year);
  v_state := case when v_left = 0 then 'waitlisted' when v_instant and horsegpt.horse_switch('booking_instant_on') then 'accepted' else 'waiting' end;
  insert into horsegpt.breedings (season_year, mare_animal_id, mare_registry_id, mare_name, stallion_animal_id, stallion_name,
    method, status, notes, created_by, asked_at, booking_state, answered_at, fee_cents)
  values (v_year, p_mare_animal, nullif(left(btrim(coalesce(p_mare_registry_id, '')), 80), ''), v_mare, p_stallion, v_name, p_method, 'booked',
          v_note, v_me, now(), v_state, case when v_state = 'accepted' then now() end, v_season.fee_cents)
  returning id into v_id;
  perform horsegpt.stallion_side_tell(p_stallion, 'breeding_request',
    case v_state when 'accepted' then 'New booking for ' when 'waitlisted' then 'New on the waiting list for ' else 'New breeding request for ' end || v_name,
    coalesce(v_mare, 'A mare'), '/breeding/bookings', v_id);
  return v_id;
end $$;

-- The answer. Accepting past the last place is refused, so two people answering at once can't overbook.
create or replace function horsegpt.breeding_booking_answer(p_breeding uuid, p_answer text, p_note text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); b horsegpt.breedings; v_name text; v_note text := nullif(btrim(coalesce(p_note, '')), ''); v_left int;
begin
  select * into b from horsegpt.breedings x where x.id = p_breeding;
  if b.id is null or b.stallion_animal_id is null or not horsegpt.stallion_side(b.stallion_animal_id) then raise exception 'HG_NOT_FOUND: that request is not yours to answer' using errcode = '42501'; end if;
  perform 1 from horsegpt.stallion_details d where d.animal_id = b.stallion_animal_id for update;
  select * into b from horsegpt.breedings x where x.id = p_breeding for update;
  if p_answer is null or p_answer not in ('accepted', 'declined', 'waitlisted') then raise exception 'HG_BAD_ANSWER: pick an answer' using errcode = '22023'; end if;
  if b.booking_state is null or b.booking_state in ('declined', 'withdrawn') or b.booking_state = p_answer then raise exception 'HG_DONE: that request was already answered' using errcode = '22023'; end if;
  if b.booking_state = 'accepted' and b.status <> 'booked' then raise exception 'HG_DONE: she is already past booking' using errcode = '22023'; end if;
  if v_note is not null and horsegpt.youth_message_rule(v_me, b.created_by) <> 'ok' then raise exception 'HG_YOUTH: leave the note empty; write to a parent' using errcode = '22023'; end if;
  if p_answer = 'accepted' then
    v_left := horsegpt.stallion_places_left(b.stallion_animal_id, b.season_year)
      + (select count(*)::int from horsegpt.breedings f where f.id = b.rebreed_of and f.season_year = b.season_year and f.status <> 'cancelled' and f.booking_state = 'accepted');
    if v_left = 0 then raise exception 'HG_FULL: the season is full; raise the places or keep her on the waiting list' using errcode = '22023'; end if;
  end if;
  update horsegpt.breedings set booking_state = p_answer, booking_answer = left(v_note, 600), answered_at = now(), answered_by = v_me,
         status = case when p_answer = 'declined' and status = 'booked' then 'cancelled' else status end where id = p_breeding;
  select a.name into v_name from horsegpt.animals a where a.id = b.stallion_animal_id;
  perform horsegpt.notify(b.created_by, 'messages', 'breeding_answer',
    case p_answer when 'accepted' then 'Booked: ' || coalesce(b.mare_name, 'your mare') || ' to ' || v_name when 'declined' then v_name || ': the request was turned down' else coalesce(b.mare_name, 'Your mare') || ' is on the waiting list for ' || v_name end,
    left(v_note, 600), '/breeding/' || p_breeding::text, v_me, 'breeding', p_breeding);
  return p_answer;
end $$;

create or replace function horsegpt.breeding_booking_withdraw(p_breeding uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); b horsegpt.breedings;
begin
  select * into b from horsegpt.breedings x where x.id = p_breeding for update;
  if b.id is null or v_me is null or (b.created_by <> v_me and not horsegpt.is_linked_parent(v_me, b.created_by)) then raise exception 'HG_NOT_FOUND: that request is not yours' using errcode = '42501'; end if;
  if b.booking_state is null or b.booking_state not in ('waiting', 'waitlisted', 'accepted') or (b.booking_state = 'accepted' and b.status <> 'booked') then raise exception 'HG_DONE: that request can''t be taken back now' using errcode = '22023'; end if;
  update horsegpt.breedings set booking_state = 'withdrawn', status = case when status = 'booked' then 'cancelled' else status end where id = p_breeding;
  perform horsegpt.stallion_side_tell(b.stallion_animal_id, 'breeding_withdrawn', coalesce(b.mare_name, 'A mare') || ': the booking was taken back', null, '/breeding/bookings', p_breeding);
end $$;

-- The same mare again, no new fee. The stallion's side books it. The mare's side gets it at once only with a live foal guarantee that season, a breeding date,
-- the fee marked paid, an open season and a place left; anything else waits for the stallion's side. A breeding nobody asked for stays the typed note it was.
create or replace function horsegpt.breeding_rebreed(p_breeding uuid, p_year int)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); b horsegpt.breedings; v_side text := horsegpt.breeding_party(p_breeding); v_sure boolean; v_state text; v_id uuid; v_left int; v_open boolean;
begin
  perform 1 from horsegpt.stallion_details d join horsegpt.breedings x on x.stallion_animal_id = d.animal_id where x.id = p_breeding for update of d;
  select * into b from horsegpt.breedings x where x.id = p_breeding for update;
  if v_side is null or b.stallion_animal_id is null then raise exception 'HG_NOT_FOUND: that breeding is not yours' using errcode = '42501'; end if;
  if v_side = 'mare' and (b.booking_state is distinct from 'accepted' or horsegpt.blocked_either((select a.owner_id from horsegpt.animals a where a.id = b.stallion_animal_id))) then
    raise exception 'HG_NOT_BOOKED: ask for a booking on his page' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.breedings x where x.created_by = b.created_by and x.asked_at > now() - interval '1 day') >= horsegpt.setting_int('stallion_bookings_per_day', 20) then
    raise exception 'HG_RATE_LIMIT: too many booking requests today; try again tomorrow' using errcode = '54000';
  end if;
  if b.status not in ('open', 'lost') then raise exception 'HG_NOT_LOST: a rebreed is for a mare that came up open or lost her foal' using errcode = '22023'; end if;
  if p_year is null or p_year < b.season_year or p_year > b.season_year + 2 then raise exception 'HG_BAD_YEAR: pick this season or the next two' using errcode = '22023'; end if;
  if exists (select 1 from horsegpt.breedings x where x.rebreed_of = p_breeding and x.status <> 'cancelled') then raise exception 'HG_TWICE: her rebreed is already booked' using errcode = '22023'; end if;
  -- In the same season she keeps the place she had.
  v_left := horsegpt.stallion_places_left(b.stallion_animal_id, p_year) + case when p_year = b.season_year and b.booking_state = 'accepted' then 1 else 0 end;
  v_open := coalesce((select s.is_open from horsegpt.stallion_seasons s where s.animal_id = b.stallion_animal_id and s.season_year = p_year), true);
  if v_side = 'stallion' and v_left = 0 then raise exception 'HG_FULL: the season is full; raise the places first' using errcode = '22023'; end if;
  v_sure := v_side = 'stallion' or (v_open and coalesce(v_left, 1) > 0 and cardinality(b.bred_dates) > 0 and b.fee_cents is not null and coalesce(b.fee_paid_cents, 0) >= b.fee_cents
    and exists (select 1 from horsegpt.stallion_seasons s where s.animal_id = b.stallion_animal_id and s.season_year = b.season_year and s.live_foal));
  v_state := case when b.asked_at is null then null when v_sure then 'accepted' when v_left = 0 then 'waitlisted' else 'waiting' end;
  insert into horsegpt.breedings (season_year, mare_animal_id, mare_registry_id, mare_reg_number, mare_name, stallion_animal_id, stallion_name, method, status, created_by, asked_at, booking_state, answered_at, answered_by, rebreed_of, fee_cents)
  values (p_year, b.mare_animal_id, b.mare_registry_id, b.mare_reg_number, b.mare_name, b.stallion_animal_id, b.stallion_name, b.method, 'booked', case when b.asked_at is null then v_me else b.created_by end, case when b.asked_at is not null then now() end, v_state,
          case when v_state = 'accepted' then now() end, case when v_state = 'accepted' and v_side = 'stallion' then v_me end, b.id, 0)
  returning id into v_id;
  if v_side = 'mare' then
    perform horsegpt.stallion_side_tell(b.stallion_animal_id, 'breeding_request', case when v_sure then 'Rebreed booked: ' else 'Rebreed asked for: ' end || coalesce(b.mare_name, 'a mare'), null, '/breeding/bookings', v_id);
  elsif b.asked_at is not null then
    perform horsegpt.notify(b.created_by, 'messages', 'breeding_answer', 'Rebreed booked for ' || coalesce(b.mare_name, 'your mare'), null, '/breeding/' || v_id::text, v_me, 'breeding', v_id);
  end if;
  return v_id;
end $$;

-- Every request to the stallions I work for, newest wait first. The name shown is the member's own display name.
create or replace function horsegpt.breeding_bookings(p_stallion uuid default null)
returns table (id uuid, season_year int, stallion_animal_id uuid, stallion_name text, mare_animal_id uuid, mare_name text, mare_registry_id text, method text, note text, state text, answer text, asked_at timestamptz, answered_at timestamptz,
  asker_id uuid, asker text, asker_minor boolean, status text, fee_cents bigint, fee_paid_cents bigint, rebreed boolean, places_left int, late boolean)
language sql stable security definer set search_path = '' as $$
  select b.id, b.season_year, b.stallion_animal_id, s.name, case when b.mare_animal_id is not null and horsegpt.can_view_animal(b.mare_animal_id) then b.mare_animal_id end, coalesce(m.name, b.mare_name), b.mare_registry_id, b.method, b.notes, b.booking_state, b.booking_answer, b.asked_at, b.answered_at,
         b.created_by, horsegpt.display_name_safe(b.created_by), horsegpt.is_minor_account(b.created_by), b.status, b.fee_cents, b.fee_paid_cents, b.rebreed_of is not null,
         horsegpt.stallion_places_left(b.stallion_animal_id, b.season_year),
         b.booking_state = 'waiting' and b.asked_at < now() - make_interval(hours => horsegpt.setting_int('booking_reply_hours', 24))
    from horsegpt.breedings b join horsegpt.animals s on s.id = b.stallion_animal_id left join horsegpt.animals m on m.id = b.mare_animal_id
   where b.asked_at is not null and (p_stallion is null or b.stallion_animal_id = p_stallion) and horsegpt.stallion_side(b.stallion_animal_id)
   order by (b.booking_state = 'waiting') desc, b.asked_at desc limit 500;
$$;

-- The stallions I work for, mine or somebody else's. The older list showed only my own.
create or replace function horsegpt.my_stallions()
returns table (id uuid, name text, barn_name text, is_mine boolean, can_edit boolean, waiting int, booked int)
language sql stable security definer set search_path = '' as $$
  select a.id, a.name, a.barn_name, a.owner_id = (select auth.uid()),
         horsegpt.can_edit_animal(a.id) or horsegpt.has_animal_tie(a.id, array['stallion_manager']),
         (select count(*)::int from horsegpt.breedings b where b.stallion_animal_id = a.id and b.booking_state = 'waiting'),
         horsegpt.stallion_booked(a.id, extract(year from now())::int, 9999)
    from horsegpt.animals a
   where horsegpt.is_member() and a.hidden_at is null and a.sex = 'stallion'
     and a.id in (select x.id from horsegpt.animals x where x.owner_id = (select auth.uid())
                  union select t.animal_id from horsegpt.animal_ties t left join horsegpt.profiles p on p.id = t.party_profile_id
                   where t.status = 'active' and (select auth.uid()) in (t.party_user_id, p.owner_id))
     and horsegpt.stallion_side(a.id)
   order by a.name limit 200;
$$;

-- A linked parent reads the bookings their child asked for, so they can follow what they sign.
create or replace function horsegpt.my_linked_children()
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(l.user_id), '{}') from horsegpt_lockbox.guardian_links g join horsegpt_lockbox.links l on l.link_id = g.minor_link
   where g.guardian_link = horsegpt_lockbox.my_link() and g.approved_at is not null and g.ended_at is null and l.user_id is not null and horsegpt.is_linked_parent((select auth.uid()), l.user_id);
$$;
create or replace function horsegpt.my_children_horses()
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(a.id), '{}') from horsegpt.animals a where a.owner_id = any (horsegpt.my_linked_children());
$$;
create policy breedings_parent_select on horsegpt.breedings for select to authenticated using (asked_at is not null and (created_by = any ((select horsegpt.my_linked_children())::uuid[]) or stallion_animal_id = any ((select horsegpt.my_children_horses())::uuid[])));
-- His manager and the farm he stands at keep his collection log too. The rows stay his owner's.
create policy stallion_semen_log_side_select on horsegpt.stallion_semen_log for select to authenticated using (horsegpt.stallion_side(animal_id));
create policy stallion_semen_log_side_insert on horsegpt.stallion_semen_log for insert to authenticated
  with check (horsegpt.is_member() and horsegpt.stallion_side(animal_id) and owner_id = (select a.owner_id from horsegpt.animals a where a.id = animal_id));

alter table horsegpt.stallion_seasons enable row level security;
alter table horsegpt.stallion_seasons force row level security;
alter table horsegpt.breeding_rights enable row level security;
alter table horsegpt.breeding_rights force row level security;
create policy stallion_seasons_select on horsegpt.stallion_seasons for select to authenticated using (horsegpt.can_view_animal(animal_id));
create policy stallion_seasons_insert on horsegpt.stallion_seasons for insert to authenticated with check (created_by = (select auth.uid()) and horsegpt.is_member() and horsegpt.stallion_side(animal_id));
create policy stallion_seasons_update on horsegpt.stallion_seasons for update to authenticated using (horsegpt.stallion_side(animal_id)) with check (horsegpt.stallion_side(animal_id));
create policy stallion_seasons_delete on horsegpt.stallion_seasons for delete to authenticated using (horsegpt.stallion_side(animal_id));
create policy breeding_rights_select on horsegpt.breeding_rights for select to authenticated using (horsegpt.stallion_side(stallion_animal_id));
create policy breeding_rights_insert on horsegpt.breeding_rights for insert to authenticated with check (created_by = (select auth.uid()) and horsegpt.is_member() and horsegpt.stallion_side(stallion_animal_id));
create policy breeding_rights_update on horsegpt.breeding_rights for update to authenticated using (horsegpt.stallion_side(stallion_animal_id)) with check (horsegpt.stallion_side(stallion_animal_id));
create policy breeding_rights_delete on horsegpt.breeding_rights for delete to authenticated using (horsegpt.stallion_side(stallion_animal_id));
revoke all on horsegpt.stallion_seasons, horsegpt.breeding_rights from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.stallion_seasons, horsegpt.breeding_rights to authenticated, service_role;
-- Both older tables let members write only the columns named to them, so the new ones are named too. The answer's columns are left out on purpose.
grant insert (about, mare_needs, shipping_note, collection_days, order_cutoff_hour, instant_booking, needs_contract, offspring_tag_rule),
  update (about, mare_needs, shipping_note, collection_days, order_cutoff_hour, instant_booking, needs_contract, offspring_tag_rule) on horsegpt.stallion_details to authenticated;
grant insert (mare_reg_number, breeding_right_id), update (mare_reg_number, breeding_right_id) on horsegpt.breedings to authenticated;

revoke all on function horsegpt.reg_number(uuid), horsegpt.horses_by_reg_number(text[]), horsegpt.breeding_reg_numbers(uuid[]), horsegpt.breeding_horse_ok(uuid), horsegpt.stallion_side(uuid), horsegpt.breeding_party(uuid), horsegpt.breeding_note_ok(uuid), horsegpt.my_linked_children(), horsegpt.my_children_horses(), horsegpt.guard_breeding_answer(), horsegpt.stallion_booked(uuid, int, int), horsegpt.stallion_places_left(uuid, int), horsegpt.stallion_side_tell(uuid, text, text, text, text, uuid),
  horsegpt.breeding_booking_answer(uuid, text, text), horsegpt.breeding_booking_withdraw(uuid), horsegpt.breeding_rebreed(uuid, int), horsegpt.breeding_bookings(uuid), horsegpt.my_stallions() from public, anon, authenticated;
grant execute on function horsegpt.horses_by_reg_number(text[]), horsegpt.breeding_reg_numbers(uuid[]), horsegpt.breeding_horse_ok(uuid), horsegpt.stallion_side(uuid), horsegpt.breeding_party(uuid), horsegpt.breeding_note_ok(uuid), horsegpt.my_linked_children(), horsegpt.my_children_horses(), horsegpt.stallion_places_left(uuid, int), horsegpt.breeding_booking_answer(uuid, text, text), horsegpt.breeding_booking_withdraw(uuid),
  horsegpt.breeding_rebreed(uuid, int), horsegpt.breeding_bookings(uuid), horsegpt.my_stallions() to authenticated;

insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description) values
  ('stallion_seasons', 'id', '{id}', 'document_artifact', 'stallion_season', null, null, 'created_by', 'created_by', true, false, 'One breeding season of a stallion'),
  ('breeding_rights', 'id', '{id}', 'document_artifact', 'breeding_right', null, null, 'created_by', 'created_by', true, false, 'A right to breed to a stallion')
on conflict (home_table) do nothing;
insert into core.graph_pathways (pathway_key, source_app, source_event, source_node_type, target_app, target_node_type, relation_type, enabled, min_confidence, privacy_gate, description, source_table, from_column, to_columns, to_table)
select t.name || '__about', p.source_app, p.source_event, 'document_artifact', p.target_app, p.target_node_type, p.relation_type, p.enabled, p.min_confidence, p.privacy_gate, t.words, t.name, 'id', t.col, p.to_table
  from core.graph_pathways p
  cross join (values ('stallion_seasons', '{animal_id}'::text[], 'A season is about a stallion'), ('breeding_rights', '{stallion_animal_id}'::text[], 'A breeding right is about a stallion')) t (name, col, words)
 where p.pathway_key = 'animal_photos__about'
on conflict (pathway_key) do nothing;
create trigger stallion_seasons_touch before update on horsegpt.stallion_seasons for each row execute function horsegpt.touch_updated_at();
create trigger stallion_seasons_node after insert or delete or update of animal_id, created_by on horsegpt.stallion_seasons for each row execute function core.sync_node_trigger();
create trigger breeding_rights_node after insert or delete or update of stallion_animal_id, created_by on horsegpt.breeding_rights for each row execute function core.sync_node_trigger();
