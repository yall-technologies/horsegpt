-- Homestead: one household, its people, shared lists, meals, chores with allowance, dates and bills, and rides whose pickup details only a child linked parent sees.

alter table horsegpt.homestead_places add column tz text not null default 'America/Chicago' check (char_length(tz) between 1 and 60);

alter table horsegpt.homestead_places add column updated_at timestamptz not null default now();

create trigger homestead_places_guard before insert or update on horsegpt.homestead_places for each row execute function horsegpt.land_row_guard('homestead_rows_per_day');

-- People first: every other household rule asks this table who someone is.

create function horsegpt.home_role(p_place uuid) returns text language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_role text;
begin
  if not horsegpt.is_member() then return null; end if;
  if exists (select 1 from horsegpt.homestead_places p where p.id = p_place and p.owner_id = v_me) then return 'adult'; end if;
  select h.role into v_role from horsegpt.homestead_people h where h.place_id = p_place and h.user_id = v_me and h.status = 'in' limit 1;
  return case when v_role is not null and horsegpt.home_fits(p_place, v_me) then v_role end;
end;
$$;
revoke all on function horsegpt.home_role(uuid) from public, anon, authenticated;
grant execute on function horsegpt.home_role(uuid) to authenticated, service_role;

create table horsegpt.homestead_people (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  place_id uuid not null references horsegpt.homestead_places(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  role text not null default 'adult' check (role in ('adult', 'kid')),
  status text not null default 'in' check (status in ('asked', 'in', 'left')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index homestead_people_owner_idx on horsegpt.homestead_people (owner_id);

create index homestead_people_place_id_idx on horsegpt.homestead_people (place_id);

create index homestead_people_user_id_idx on horsegpt.homestead_people (user_id);

alter table horsegpt.homestead_people enable row level security;
alter table horsegpt.homestead_people force row level security;

create policy homestead_people_see on horsegpt.homestead_people for select to authenticated using (horsegpt.home_role(place_id) is not null or user_id = (select auth.uid()));

create policy homestead_people_add on horsegpt.homestead_people for insert to authenticated with check (owner_id = (select auth.uid()) and horsegpt.home_role(place_id) = 'adult' and user_id is null);

-- Taking a person away takes their rides and allowance too, so only the household's owner or an adult who answers for them can. People leave with home_answer, which keeps the records. The owner's own row stays.

revoke all on horsegpt.homestead_people from public, anon, authenticated;
grant select, insert, delete, update (name) on horsegpt.homestead_people to authenticated;
grant all on horsegpt.homestead_people to service_role;

create trigger homestead_people_guard before insert or update on horsegpt.homestead_people for each row execute function horsegpt.land_row_guard('homestead_rows_per_day');

create trigger homestead_people_node after delete on horsegpt.homestead_people for each row execute function core.sync_node_trigger();

-- Chores, dates, rides and allowance point at a person of the same household, so nobody can put a ride or a chore on someone in a household they aren't in.

create unique index homestead_people_in_place on horsegpt.homestead_people (place_id, id);

create unique index homestead_people_once on horsegpt.homestead_people (place_id, user_id) where user_id is not null;

create policy homestead_places_home_see on horsegpt.homestead_places for select to authenticated using (horsegpt.home_role(id) is not null);

-- Asked on every read and write, not only at joining: someone under 18 shares a household with an adult only while a linked parent of theirs is in it, and an adult is in a teen's household only while a linked parent of that teen is.

create function horsegpt.home_fits(p_place uuid, p_user uuid) returns boolean language sql stable security definer set search_path = '' as $$
  with place as (select p.owner_id from horsegpt.homestead_places p where p.id = p_place),
       who as (select o.owner_id as user_id from place o union select h.user_id from horsegpt.homestead_people h where h.place_id = p_place and h.status = 'in' and h.user_id is not null)
  select case
    when p_user = (select o.owner_id from place o) then true
    when horsegpt.is_minor_account(p_user) then exists (select 1 from who w where horsegpt.is_linked_parent(w.user_id, p_user)) or not exists (select 1 from who w where not horsegpt.is_minor_account(w.user_id))
    else not horsegpt.is_minor_account((select o.owner_id from place o)) or exists (select 1 from who w where horsegpt.is_linked_parent(w.user_id, (select o.owner_id from place o))) end;
$$;
revoke all on function horsegpt.home_fits(uuid, uuid) from public, anon, authenticated;

-- An adult is asked and answers. A child under 13 can only be added by their own linked parent, and is in straight away.

create function horsegpt.home_invite(p_place uuid, p_handle text, p_name text, p_role text) returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_who uuid := horsegpt.land_member_by_handle(p_handle); v_parent boolean; v_status text; v_id uuid; v_was text;
begin
  if coalesce(horsegpt.home_role(p_place), '') <> 'adult' then raise exception 'HG_NOT_YOURS: only an adult of this household can add people' using errcode = '42501'; end if;
  if v_who is null or v_who = v_me then raise exception 'HG_NO_MEMBER: nobody by that name' using errcode = '22023'; end if;
  v_parent := horsegpt.is_linked_parent(v_me, v_who);
  if horsegpt.is_under_13_account(v_who) and not v_parent then raise exception 'HG_PARENT: only their linked parent can add them' using errcode = '42501'; end if;
  -- Someone under 18 shares a household with adults only through their linked parent: the parent asks, or is already in it.
  if horsegpt.is_minor_account(v_who) <> horsegpt.is_minor_account(v_me) and not v_parent and not exists (
      select 1 from horsegpt.homestead_people h where h.place_id = p_place and h.status = 'in' and h.user_id is not null
        and horsegpt.is_linked_parent(h.user_id, case when horsegpt.is_minor_account(v_who) then v_who else v_me end)) then
    raise exception 'HG_PARENT: their linked parent has to be in the household' using errcode = '42501'; end if;
  if horsegpt.is_minor_account(v_who) and p_role <> 'kid' then raise exception 'HG_BAD_VALUE: role' using errcode = '22023'; end if;
  v_status := case when v_parent then 'in' else 'asked' end;
  select h.status into v_was from horsegpt.homestead_people h where h.place_id = p_place and h.user_id = v_who;
  insert into horsegpt.homestead_people (owner_id, place_id, user_id, name, role, status) values (v_me, p_place, v_who, btrim(p_name), p_role, v_status)
    on conflict (place_id, user_id) where user_id is not null do update set status = case when homestead_people.status = 'in' then 'in' else excluded.status end, name = excluded.name
    returning id, status into v_id, v_status;
  -- Asking again while the first ask is still open doesn't tell them twice.
  if v_status = 'asked' and v_was is distinct from 'asked' then
    perform horsegpt.notify(v_who, 'calendar', 'household_ask', horsegpt.display_name(v_me) || ' asked you to join their household', 'You would share lists, meals, chores and dates.', '/homestead', v_me, 'homestead_people', v_id);
  end if;
  return v_status;
end;
$$;
revoke all on function horsegpt.home_invite(uuid, text, text, text) from public, anon, authenticated;
grant execute on function horsegpt.home_invite(uuid, text, text, text) to authenticated, service_role;

create function horsegpt.home_answer(p_person uuid, p_yes boolean) returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_place uuid;
begin
  update horsegpt.homestead_people set status = case when p_yes then 'in' else 'left' end, updated_at = now()
   where id = p_person and user_id = (select auth.uid()) and status in ('asked', 'in')
     and not exists (select 1 from horsegpt.homestead_places p where p.id = place_id and p.owner_id = (select auth.uid())) returning place_id into v_place;
  if v_place is null then raise exception 'HG_NOT_FOUND: ask' using errcode = '22023'; end if;
  if p_yes and not horsegpt.home_fits(v_place, (select auth.uid())) then raise exception 'HG_PARENT: their linked parent has to be in the household' using errcode = '42501'; end if;
end;
$$;
revoke all on function horsegpt.home_answer(uuid, boolean) from public, anon, authenticated;
grant execute on function horsegpt.home_answer(uuid, boolean) to authenticated, service_role;

create table horsegpt.homestead_lists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  place_id uuid not null references horsegpt.homestead_places(id) on delete cascade,
  kind text not null default 'grocery' check (kind in ('grocery', 'todo', 'packing')),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index homestead_lists_owner_idx on horsegpt.homestead_lists (owner_id);

create index homestead_lists_place_id_idx on horsegpt.homestead_lists (place_id);

alter table horsegpt.homestead_lists enable row level security;
alter table horsegpt.homestead_lists force row level security;

create policy homestead_lists_see on horsegpt.homestead_lists for select to authenticated using (horsegpt.home_role(place_id) is not null);

create policy homestead_lists_add on horsegpt.homestead_lists for insert to authenticated with check (owner_id = (select auth.uid()) and horsegpt.home_role(place_id) = 'adult');

create policy homestead_lists_change on horsegpt.homestead_lists for update to authenticated using (horsegpt.home_role(place_id) = 'adult') with check (horsegpt.home_role(place_id) = 'adult');

create policy homestead_lists_remove on horsegpt.homestead_lists for delete to authenticated using (horsegpt.home_role(place_id) = 'adult');

revoke all on horsegpt.homestead_lists from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.homestead_lists to authenticated;
grant all on horsegpt.homestead_lists to service_role;

create trigger homestead_lists_guard before insert or update on horsegpt.homestead_lists for each row execute function horsegpt.land_row_guard('homestead_rows_per_day');

create trigger homestead_lists_node after delete on horsegpt.homestead_lists for each row execute function core.sync_node_trigger();

create table horsegpt.homestead_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  place_id uuid not null references horsegpt.homestead_places(id) on delete cascade,
  list_id uuid not null references horsegpt.homestead_lists(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 160),
  amount text check (char_length(amount) <= 40),
  aisle text check (char_length(aisle) <= 40),
  got_at timestamptz,
  got_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index homestead_items_owner_idx on horsegpt.homestead_items (owner_id);

create index homestead_items_place_id_idx on horsegpt.homestead_items (place_id);

create index homestead_items_list_id_idx on horsegpt.homestead_items (list_id);

create index homestead_items_got_by_idx on horsegpt.homestead_items (got_by);

alter table horsegpt.homestead_items enable row level security;
alter table horsegpt.homestead_items force row level security;

create policy homestead_items_see on horsegpt.homestead_items for select to authenticated using (horsegpt.home_role(place_id) is not null);

create policy homestead_items_add on horsegpt.homestead_items for insert to authenticated with check (owner_id = (select auth.uid()) and horsegpt.home_role(place_id) is not null and exists (select 1 from horsegpt.homestead_lists l where l.id = list_id and l.place_id = homestead_items.place_id));

create policy homestead_items_change on horsegpt.homestead_items for update to authenticated using (horsegpt.home_role(place_id) is not null and exists (select 1 from horsegpt.homestead_lists l where l.id = list_id and l.place_id = homestead_items.place_id)) with check (horsegpt.home_role(place_id) is not null and exists (select 1 from horsegpt.homestead_lists l where l.id = list_id and l.place_id = homestead_items.place_id));

create policy homestead_items_remove on horsegpt.homestead_items for delete to authenticated using (horsegpt.home_role(place_id) is not null and exists (select 1 from horsegpt.homestead_lists l where l.id = list_id and l.place_id = homestead_items.place_id));

revoke all on horsegpt.homestead_items from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.homestead_items to authenticated;
grant all on horsegpt.homestead_items to service_role;

create trigger homestead_items_guard before insert or update on horsegpt.homestead_items for each row execute function horsegpt.land_row_guard('homestead_rows_per_day');

create trigger homestead_items_node after delete on horsegpt.homestead_items for each row execute function core.sync_node_trigger();

create table horsegpt.homestead_meals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  place_id uuid not null references horsegpt.homestead_places(id) on delete cascade,
  on_date date not null,
  meal text not null default 'dinner' check (meal in ('breakfast', 'lunch', 'dinner', 'snack')),
  dish text not null check (char_length(btrim(dish)) between 1 and 160),
  cook text check (char_length(cook) <= 80),
  needs text check (char_length(needs) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index homestead_meals_owner_idx on horsegpt.homestead_meals (owner_id);

create index homestead_meals_place_id_idx on horsegpt.homestead_meals (place_id);

alter table horsegpt.homestead_meals enable row level security;
alter table horsegpt.homestead_meals force row level security;

create policy homestead_meals_see on horsegpt.homestead_meals for select to authenticated using (horsegpt.home_role(place_id) is not null);

create policy homestead_meals_add on horsegpt.homestead_meals for insert to authenticated with check (owner_id = (select auth.uid()) and horsegpt.home_role(place_id) = 'adult');

create policy homestead_meals_change on horsegpt.homestead_meals for update to authenticated using (horsegpt.home_role(place_id) = 'adult') with check (horsegpt.home_role(place_id) = 'adult');

create policy homestead_meals_remove on horsegpt.homestead_meals for delete to authenticated using (horsegpt.home_role(place_id) = 'adult');

revoke all on horsegpt.homestead_meals from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.homestead_meals to authenticated;
grant all on horsegpt.homestead_meals to service_role;

create trigger homestead_meals_guard before insert or update on horsegpt.homestead_meals for each row execute function horsegpt.land_row_guard('homestead_rows_per_day');

create trigger homestead_meals_node after delete on horsegpt.homestead_meals for each row execute function core.sync_node_trigger();

create table horsegpt.homestead_chores (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  place_id uuid not null references horsegpt.homestead_places(id) on delete cascade,
  person_id uuid,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  due_on date not null,
  every_days integer check (every_days between 1 and 365),
  allowance_cents bigint check (allowance_cents between 0 and 100000000000),
  done_at timestamptz,
  done_by uuid references auth.users(id) on delete set null,
  closed_at timestamptz,
  tz text not null default 'America/Chicago' check (char_length(tz) between 1 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (place_id, person_id) references horsegpt.homestead_people (place_id, id) on delete set null (person_id)
);

create index homestead_chores_owner_idx on horsegpt.homestead_chores (owner_id);

create index homestead_chores_place_id_idx on horsegpt.homestead_chores (place_id);

create index homestead_chores_person_id_idx on horsegpt.homestead_chores (person_id, place_id);

create index homestead_chores_done_by_idx on horsegpt.homestead_chores (done_by);

alter table horsegpt.homestead_chores enable row level security;
alter table horsegpt.homestead_chores force row level security;

create policy homestead_chores_see on horsegpt.homestead_chores for select to authenticated using (horsegpt.home_role(place_id) is not null);

create policy homestead_chores_add on horsegpt.homestead_chores for insert to authenticated with check (owner_id = (select auth.uid()) and horsegpt.home_role(place_id) = 'adult');

create policy homestead_chores_change on horsegpt.homestead_chores for update to authenticated using (horsegpt.home_role(place_id) = 'adult') with check (horsegpt.home_role(place_id) = 'adult');

create policy homestead_chores_remove on horsegpt.homestead_chores for delete to authenticated using (horsegpt.home_role(place_id) = 'adult');

revoke all on horsegpt.homestead_chores from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.homestead_chores to authenticated;
grant all on horsegpt.homestead_chores to service_role;

create trigger homestead_chores_guard before insert or update on horsegpt.homestead_chores for each row execute function horsegpt.land_row_guard('homestead_rows_per_day');

create trigger homestead_chores_node after delete on horsegpt.homestead_chores for each row execute function core.sync_node_trigger();

create function horsegpt.home_mine(p_person uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.homestead_people h where h.id = p_person and h.user_id = (select auth.uid()) and h.status = 'in' and horsegpt.home_role(h.place_id) is not null);
$$;
revoke all on function horsegpt.home_mine(uuid) from public, anon, authenticated;
grant execute on function horsegpt.home_mine(uuid) to authenticated, service_role;

-- Who may approve a chore or write in a child allowance: their linked parent when the child has an account, any adult of the household when not.

create function horsegpt.home_answers_for(p_person uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.homestead_people h where h.id = p_person and horsegpt.home_role(h.place_id) = 'adult'
    and (h.user_id is null or h.role = 'adult' or horsegpt.is_linked_parent((select auth.uid()), h.user_id) or not horsegpt.is_minor_account(h.user_id)));
$$;
revoke all on function horsegpt.home_answers_for(uuid) from public, anon, authenticated;
grant execute on function horsegpt.home_answers_for(uuid) to authenticated, service_role;

create policy homestead_people_change on horsegpt.homestead_people for update to authenticated using (horsegpt.home_role(place_id) = 'adult' and horsegpt.home_answers_for(id)) with check (horsegpt.home_role(place_id) = 'adult');

create policy homestead_people_remove on horsegpt.homestead_people for delete to authenticated using (horsegpt.home_role(place_id) = 'adult'
  and exists (select 1 from horsegpt.homestead_places p where p.id = place_id and p.owner_id is distinct from homestead_people.user_id and (p.owner_id = (select auth.uid()) or horsegpt.home_answers_for(homestead_people.id))));

create table horsegpt.homestead_allowance (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  place_id uuid not null references horsegpt.homestead_places(id) on delete cascade,
  person_id uuid not null,
  chore_id uuid references horsegpt.homestead_chores(id) on delete set null,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  amount_cents bigint not null check (amount_cents between -100000000 and 100000000),
  on_date date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (place_id, person_id) references horsegpt.homestead_people (place_id, id) on delete cascade
);

create index homestead_allowance_owner_idx on horsegpt.homestead_allowance (owner_id);

create index homestead_allowance_place_id_idx on horsegpt.homestead_allowance (place_id);

create index homestead_allowance_person_id_idx on horsegpt.homestead_allowance (person_id, place_id);

create index homestead_allowance_chore_id_idx on horsegpt.homestead_allowance (chore_id);

alter table horsegpt.homestead_allowance enable row level security;
alter table horsegpt.homestead_allowance force row level security;

create policy homestead_allowance_see on horsegpt.homestead_allowance for select to authenticated using (horsegpt.home_mine(person_id) or horsegpt.home_answers_for(person_id));

create policy homestead_allowance_add on horsegpt.homestead_allowance for insert to authenticated with check (owner_id = (select auth.uid()) and horsegpt.home_answers_for(person_id) and horsegpt.home_role(place_id) = 'adult');

create policy homestead_allowance_remove on horsegpt.homestead_allowance for delete to authenticated using (horsegpt.home_answers_for(person_id));

revoke all on horsegpt.homestead_allowance from public, anon, authenticated;
grant select, insert, delete on horsegpt.homestead_allowance to authenticated;
grant all on horsegpt.homestead_allowance to service_role;

create trigger homestead_allowance_guard before insert or update on horsegpt.homestead_allowance for each row execute function horsegpt.land_row_guard('homestead_rows_per_day');

create trigger homestead_allowance_node after delete on horsegpt.homestead_allowance for each row execute function core.sync_node_trigger();

create function horsegpt.home_chore_done(p_chore uuid) returns text language plpgsql volatile security definer set search_path = '' as $$
declare c horsegpt.homestead_chores;
begin
  select * into c from horsegpt.homestead_chores where id = p_chore and closed_at is null for update;
  if not found or horsegpt.home_role(c.place_id) is null then raise exception 'HG_NOT_FOUND: chore' using errcode = '22023'; end if;
  if horsegpt.home_role(c.place_id) = 'kid' and c.person_id is not null and not horsegpt.home_mine(c.person_id) then raise exception 'HG_NOT_YOURS: that is someone else job' using errcode = '42501'; end if;
  if c.done_at is not null then return 'waiting'; end if;
  if c.person_id is null or coalesce(c.allowance_cents, 0) = 0 then
    perform horsegpt.home_chore_next(c.id); return 'done';
  end if;
  update horsegpt.homestead_chores set done_at = now(), done_by = (select auth.uid()) where id = c.id;
  return 'waiting';
end;
$$;
revoke all on function horsegpt.home_chore_done(uuid) from public, anon, authenticated;
grant execute on function horsegpt.home_chore_done(uuid) to authenticated, service_role;

create function horsegpt.home_chore_next(p_chore uuid) returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  update horsegpt.homestead_chores set done_at = null, done_by = null, closed_at = case when every_days is null then now() end,
    due_on = case when every_days is null then due_on else greatest(due_on, (now() at time zone tz)::date) + every_days end where id = p_chore;
end;
$$;
revoke all on function horsegpt.home_chore_next(uuid) from public, anon, authenticated;

create function horsegpt.home_chore_ok(p_chore uuid, p_yes boolean) returns void language plpgsql volatile security definer set search_path = '' as $$
declare c horsegpt.homestead_chores;
begin
  select * into c from horsegpt.homestead_chores where id = p_chore and done_at is not null and closed_at is null for update;
  if not found or horsegpt.home_role(c.place_id) is null then raise exception 'HG_NOT_FOUND: chore' using errcode = '22023'; end if;
  if c.person_id is not null and not horsegpt.home_answers_for(c.person_id) then raise exception 'HG_PARENT: only their linked parent can approve this' using errcode = '42501'; end if;
  if c.person_id is null and horsegpt.home_role(c.place_id) <> 'adult' then raise exception 'HG_NOT_YOURS: an adult approves this' using errcode = '42501'; end if;
  if not p_yes then update horsegpt.homestead_chores set done_at = null, done_by = null where id = c.id; return; end if;
  if c.person_id is not null and coalesce(c.allowance_cents, 0) > 0 then
    insert into horsegpt.homestead_allowance (owner_id, place_id, person_id, chore_id, title, amount_cents, on_date) values ((select auth.uid()), c.place_id, c.person_id, c.id, c.title, c.allowance_cents, (now() at time zone c.tz)::date);
  end if;
  perform horsegpt.home_chore_next(c.id);
end;
$$;
revoke all on function horsegpt.home_chore_ok(uuid, boolean) from public, anon, authenticated;
grant execute on function horsegpt.home_chore_ok(uuid, boolean) to authenticated, service_role;

create table horsegpt.homestead_dates (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  place_id uuid not null references horsegpt.homestead_places(id) on delete cascade,
  person_id uuid,
  kind text not null default 'birthday' check (kind in ('birthday', 'anniversary', 'bill', 'repair', 'appointment', 'school', 'other')),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  due_on date not null,
  repeats text not null default 'no' check (repeats in ('no', 'week', 'month', 'year')),
  on_day integer check (on_day between 1 and 31),
  amount_cents bigint check (amount_cents between 0 and 100000000000),
  done_at timestamptz,
  last_done_on date,
  notes text check (char_length(notes) <= 1000),
  tz text not null default 'America/Chicago' check (char_length(tz) between 1 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (place_id, person_id) references horsegpt.homestead_people (place_id, id) on delete set null (person_id)
);

create index homestead_dates_owner_idx on horsegpt.homestead_dates (owner_id);

create index homestead_dates_place_id_idx on horsegpt.homestead_dates (place_id);

create index homestead_dates_person_id_idx on horsegpt.homestead_dates (person_id, place_id);

alter table horsegpt.homestead_dates enable row level security;
alter table horsegpt.homestead_dates force row level security;

create policy homestead_dates_see on horsegpt.homestead_dates for select to authenticated using (horsegpt.home_role(place_id) = 'adult' or (kind <> 'bill' and horsegpt.home_role(place_id) is not null));

create policy homestead_dates_add on horsegpt.homestead_dates for insert to authenticated with check (owner_id = (select auth.uid()) and horsegpt.home_role(place_id) = 'adult');

create policy homestead_dates_change on horsegpt.homestead_dates for update to authenticated using (horsegpt.home_role(place_id) = 'adult') with check (horsegpt.home_role(place_id) = 'adult');

create policy homestead_dates_remove on horsegpt.homestead_dates for delete to authenticated using (horsegpt.home_role(place_id) = 'adult');

revoke all on horsegpt.homestead_dates from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.homestead_dates to authenticated;
grant all on horsegpt.homestead_dates to service_role;

create trigger homestead_dates_guard before insert or update on horsegpt.homestead_dates for each row execute function horsegpt.land_row_guard('homestead_rows_per_day');

create trigger homestead_dates_node after delete on horsegpt.homestead_dates for each row execute function core.sync_node_trigger();

create table horsegpt.homestead_rides (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  place_id uuid not null references horsegpt.homestead_places(id) on delete cascade,
  rider_id uuid not null,
  driver_id uuid,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  on_date date not null,
  pick_up_time text check (char_length(pick_up_time) <= 20),
  pick_up_place text check (char_length(pick_up_place) <= 200),
  drop_off_place text check (char_length(drop_off_place) <= 200),
  notes text check (char_length(notes) <= 500),
  done_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (place_id, rider_id) references horsegpt.homestead_people (place_id, id) on delete cascade,
  foreign key (place_id, driver_id) references horsegpt.homestead_people (place_id, id) on delete set null (driver_id)
);

create index homestead_rides_owner_idx on horsegpt.homestead_rides (owner_id);

create index homestead_rides_place_id_idx on horsegpt.homestead_rides (place_id);

create index homestead_rides_rider_id_idx on horsegpt.homestead_rides (rider_id, place_id);

create index homestead_rides_driver_id_idx on horsegpt.homestead_rides (driver_id, place_id);

alter table horsegpt.homestead_rides enable row level security;
alter table horsegpt.homestead_rides force row level security;

create policy homestead_rides_see on horsegpt.homestead_rides for select to authenticated using (horsegpt.home_mine(rider_id) or horsegpt.home_answers_for(rider_id));

create policy homestead_rides_add on horsegpt.homestead_rides for insert to authenticated with check (owner_id = (select auth.uid()) and horsegpt.home_answers_for(rider_id) and horsegpt.home_role(place_id) = 'adult');

create policy homestead_rides_change on horsegpt.homestead_rides for update to authenticated using (horsegpt.home_answers_for(rider_id)) with check (horsegpt.home_answers_for(rider_id));

create policy homestead_rides_remove on horsegpt.homestead_rides for delete to authenticated using (horsegpt.home_answers_for(rider_id));

revoke all on horsegpt.homestead_rides from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.homestead_rides to authenticated;
grant all on horsegpt.homestead_rides to service_role;

create trigger homestead_rides_guard before insert or update on horsegpt.homestead_rides for each row execute function horsegpt.land_row_guard('homestead_rows_per_day');

create trigger homestead_rides_node after delete on horsegpt.homestead_rides for each row execute function core.sync_node_trigger();

-- A driver who does not answer for the child sees the day and whose ride it is, never the place or the time.

create function horsegpt.home_my_drives() returns table (ride_id uuid, on_date date, title text, rider text, ask_name text) language sql stable security definer set search_path = '' as $$
  select r.id, r.on_date, r.title, p.name, horsegpt.display_name(r.owner_id) from horsegpt.homestead_rides r
    join horsegpt.homestead_people p on p.id = r.rider_id
    join horsegpt.homestead_places h on h.id = r.place_id
   where horsegpt.home_mine(r.driver_id) and r.done_at is null and r.on_date >= (now() at time zone h.tz)::date order by r.on_date;
$$;
revoke all on function horsegpt.home_my_drives() from public, anon, authenticated;
grant execute on function horsegpt.home_my_drives() to authenticated, service_role;

-- One calendar item for each person of the household who should see it: bills for adults, a chore for the person who does it, everything else for everyone.

create function horsegpt.home_due_sync() returns trigger language plpgsql volatile security definer set search_path = '' as $$
declare r jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end; v_id uuid := (r ->> 'id')::uuid; v_place uuid := (r ->> 'place_id')::uuid;
        v_closed boolean := coalesce(r ->> 'closed_at', r ->> 'done_at') is not null; v_chore boolean := tg_table_name = 'homestead_chores'; v_at timestamptz; v_tz text := r ->> 'tz';
begin
  if tg_op = 'DELETE' then
    delete from horsegpt.calendar_events where source_table = tg_table_name and source_id = v_id and status = 'open'; return null;
  end if;
  if v_closed then
    update horsegpt.calendar_events set status = 'done', done_at = now(), done_by = (select auth.uid()) where source_table = tg_table_name and source_id = v_id and status = 'open'; return null;
  end if;
  v_at := (r ->> 'due_on')::date::timestamp at time zone v_tz;
  with who as (
    select p.owner_id as user_id from horsegpt.homestead_places p where p.id = v_place and not (v_chore and r ->> 'person_id' is not null)
    union
    select h.user_id from horsegpt.homestead_people h where h.place_id = v_place and h.status = 'in' and h.user_id is not null and horsegpt.home_fits(v_place, h.user_id)
      and case when v_chore then coalesce(h.id = (r ->> 'person_id')::uuid, h.role = 'adult') when r ->> 'kind' = 'bill' then h.role = 'adult' else true end
  ), gone as (
    delete from horsegpt.calendar_events c where c.source_table = tg_table_name and c.source_id = v_id and c.status = 'open' and c.created_by not in (select w.user_id from who w)
  ), kept as (
    update horsegpt.calendar_events c set title = left(r ->> 'title', 200), starts_at = v_at, tz = v_tz
     where c.source_table = tg_table_name and c.source_id = v_id and c.status = 'open' and c.created_by in (select w.user_id from who w) returning c.created_by
  )
  insert into horsegpt.calendar_events (created_by, area_code, kind, title, starts_at, all_day, tz, visibility, source_table, source_id)
  select w.user_id, 'calendar', 'due', left(r ->> 'title', 200), v_at, true, v_tz, 'private', tg_table_name, v_id from who w where w.user_id not in (select k.created_by from kept k);
  return null;
end;
$$;
revoke all on function horsegpt.home_due_sync() from public, anon, authenticated;

create trigger homestead_chores_due after insert or update or delete on horsegpt.homestead_chores for each row execute function horsegpt.home_due_sync();

create trigger homestead_dates_due after insert or update or delete on horsegpt.homestead_dates for each row execute function horsegpt.home_due_sync();

create function horsegpt.home_date_next(p_date uuid) returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  update horsegpt.homestead_dates set last_done_on = (now() at time zone tz)::date, done_at = case when repeats = 'no' then now() end,
    due_on = case repeats when 'week' then due_on + 7 when 'month' then (date_trunc('month', due_on) + interval '1 month')::date
      + least(coalesce(on_day, extract(day from due_on)::integer), extract(day from date_trunc('month', due_on) + interval '2 months' - interval '1 day')::integer) - 1 when 'year' then (due_on + interval '1 year')::date else due_on end where id = p_date;
end;
$$;
revoke all on function horsegpt.home_date_next(uuid) from public, anon, authenticated;

create function horsegpt.home_date_done(p_date uuid) returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not exists (select 1 from horsegpt.homestead_dates d where d.id = p_date and d.done_at is null and horsegpt.home_role(d.place_id) = 'adult') then raise exception 'HG_NOT_FOUND: date' using errcode = '22023'; end if;
  perform horsegpt.home_date_next(p_date);
end;
$$;
revoke all on function horsegpt.home_date_done(uuid) from public, anon, authenticated;
grant execute on function horsegpt.home_date_done(uuid) to authenticated, service_role;

-- Anyone can make a calendar item that names any row, so ticking one off changes the row only when the member ticking it may change that row by the app's own rule.

create function horsegpt.home_calendar_done() returns trigger language plpgsql volatile security definer set search_path = '' as $$
begin
  if pg_trigger_depth() > 1 then return null; end if;
  if new.source_table = 'homestead_dates' then
    if exists (select 1 from horsegpt.homestead_dates d where d.id = new.source_id and d.done_at is null and horsegpt.home_role(d.place_id) = 'adult') then perform horsegpt.home_date_next(new.source_id); end if;
  elsif exists (select 1 from horsegpt.homestead_chores c where c.id = new.source_id and c.closed_at is null and c.done_at is null
      and (horsegpt.home_role(c.place_id) = 'adult' or (horsegpt.home_role(c.place_id) = 'kid' and (c.person_id is null or horsegpt.home_mine(c.person_id))))) then
    perform horsegpt.home_chore_done(new.source_id);
  end if;
  return null;
end;
$$;
revoke all on function horsegpt.home_calendar_done() from public, anon, authenticated;

create trigger home_calendar_done after update of status on horsegpt.calendar_events for each row
  when (new.status = 'done' and old.status = 'open' and new.source_table in ('homestead_chores', 'homestead_dates')) execute function horsegpt.home_calendar_done();

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('homestead_rows_per_day', '400', false, false, 'Counts lists, items, meals, chores, dates and rides together.', 'integer', 1, 10000, null, false, 'Household records a member can add in a day', 'Homestead', 'rows'),
  ('homestead_people_max', '20', false, false, 'The most people one household can have.', 'integer', 1, 200, null, false, 'People in one household', 'Homestead', 'people'),
  ('homestead_soon_days', '14', false, false, 'How far ahead dates, bills and rides show.', 'integer', 1, 365, null, false, 'Days ahead shown on the household page', 'Homestead', 'days'),
  ('homestead_aisles', '"Produce;Meat;Dairy;Bakery;Frozen;Pantry;Drinks;Household;Pets;Other"', false, false, 'Separated by semicolons, in the order you walk the store.', 'text', null, null, 1000, false, 'Aisles a grocery item can go in', 'Homestead', null)
  on conflict (key) do nothing;

insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
  select key, 'homestead', category, value_kind, jsonb_strip_nulls(jsonb_build_object('min', min_value, 'max', max_value, 'max_length', max_length)), unit, label, description, 'low'
  from horsegpt.system_settings where key in ('homestead_rows_per_day', 'homestead_people_max', 'homestead_soon_days', 'homestead_aisles');

create function horsegpt.home_people_cap() returns trigger language plpgsql volatile security definer set search_path = '' as $$
begin
  if (select count(*) from horsegpt.homestead_people p where p.place_id = new.place_id and p.status <> 'left') >= horsegpt.setting_int('homestead_people_max') then
    raise exception 'HG_TOO_MANY: % people', horsegpt.setting_int('homestead_people_max') using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke all on function horsegpt.home_people_cap() from public, anon, authenticated;

create trigger homestead_people_cap before insert on horsegpt.homestead_people for each row execute function horsegpt.home_people_cap();

insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description) values
  ('homestead_people', 'id', '{id}', 'team_role', 'household_person', null, 'name', 'owner_id', 'belongs_to', true, true, 'A person in a household, with or without an account'),
  ('homestead_lists', 'id', '{id}', 'document_artifact', 'household_list', null, 'name', 'owner_id', 'belongs_to', true, true, 'A shared grocery, to-do or packing list'),
  ('homestead_items', 'id', '{id}', 'document_artifact', 'household_item', null, 'body', 'owner_id', 'belongs_to', true, true, 'One thing on a household list'),
  ('homestead_meals', 'id', '{id}', 'document_artifact', 'household_meal', null, 'dish', 'owner_id', 'belongs_to', true, true, 'A planned meal'),
  ('homestead_chores', 'id', '{id}', 'task_schedule_trip', 'household_chore', null, 'title', 'owner_id', 'belongs_to', true, true, 'A chore, who does it and what it pays'),
  ('homestead_allowance', 'id', '{id}', 'financial_ledger_entry', 'household_allowance', null, 'title', 'owner_id', 'belongs_to', true, true, 'Allowance earned or paid out. A record only: no money moves'),
  ('homestead_dates', 'id', '{id}', 'task_schedule_trip', 'household_date', null, 'title', 'owner_id', 'belongs_to', true, true, 'A birthday, bill, repair or other household date'),
  ('homestead_rides', 'id', '{id}', 'task_schedule_trip', 'household_ride', null, 'title', 'owner_id', 'belongs_to', true, true, 'A ride for someone in the household. Only the rider and whoever answers for them sees where and when')
  on conflict (home_table) do nothing;

-- Whoever starts a household is its first person, so chores and rides can be theirs too.

create function horsegpt.home_owner_in() returns trigger language plpgsql volatile security definer set search_path = '' as $$
begin
  insert into horsegpt.homestead_people (owner_id, place_id, user_id, name, role) values (new.owner_id, new.id, new.owner_id, coalesce(horsegpt.display_name(new.owner_id), 'Owner'), 'adult')
    on conflict (place_id, user_id) where user_id is not null do nothing;
  return null;
end;
$$;
revoke all on function horsegpt.home_owner_in() from public, anon, authenticated;

insert into horsegpt.homestead_people (owner_id, place_id, user_id, name, role)
  select p.owner_id, p.id, p.owner_id, coalesce(nullif(btrim(a.first_name), ''), 'Owner'), 'adult' from horsegpt.homestead_places p left join horsegpt.accounts a on a.user_id = p.owner_id;

create trigger homestead_places_owner_in after insert on horsegpt.homestead_places for each row execute function horsegpt.home_owner_in();

-- Someone who joins gets the household's open dates and chores on their calendar, and someone who leaves loses them. When the last linked parent of someone under 18 goes, they go too.

create function horsegpt.home_people_moved() returns trigger language plpgsql volatile security definer set search_path = '' as $$
declare v_place uuid := case when tg_op = 'DELETE' then old.place_id else new.place_id end; v_user uuid := case when tg_op = 'DELETE' then old.user_id else new.user_id end;
begin
  if v_user is null or not exists (select 1 from horsegpt.homestead_places p where p.id = v_place) then return null; end if;
  update horsegpt.homestead_people h set status = 'left' where h.place_id = v_place and h.status = 'in' and h.user_id is not null and not horsegpt.home_fits(v_place, h.user_id);
  update horsegpt.homestead_dates set updated_at = now() where place_id = v_place and done_at is null;
  update horsegpt.homestead_chores set updated_at = now() where place_id = v_place and closed_at is null and done_at is null;
  return null;
end;
$$;
revoke all on function horsegpt.home_people_moved() from public, anon, authenticated;

create trigger homestead_people_moved after delete or update of status on horsegpt.homestead_people for each row execute function horsegpt.home_people_moved();

create trigger homestead_people_joined after insert on horsegpt.homestead_people for each row when (new.status = 'in') execute function horsegpt.home_people_moved();
