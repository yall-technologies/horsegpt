-- Wave 3 (rules area): members' saved show patterns (#185) and racing partnerships on a member's horse (#171).
-- New objects only. RLS forced on every table. Writes to partnerships go through one function that checks the
-- shares add up to 100 and that exactly one partner is the managing partner.

-- ===========================================================================
-- 1. SAVED PATTERNS: a member's own pattern (photo/PDF in their private records folder, or a link), private to them.
-- ===========================================================================
create table horsegpt.saved_patterns (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 2 and 120),
  discipline text check (discipline is null or char_length(discipline) <= 60),
  link_url text check (link_url is null or (link_url ~ '^https?://[^ ]+$' and char_length(link_url) <= 500)),
  file_path text check (file_path is null or char_length(file_path) <= 400),
  file_name text check (file_name is null or char_length(file_name) <= 200),
  note text check (note is null or char_length(note) <= 1000),
  created_at timestamptz not null default now(),
  check (link_url is not null or file_path is not null),
  -- a stored file must sit in the owner's own folder of the records bucket
  check (file_path is null or file_path like (owner_id::text || '/%'))
);
create index saved_patterns_owner_idx on horsegpt.saved_patterns (owner_id, created_at desc);
alter table horsegpt.saved_patterns enable row level security;
alter table horsegpt.saved_patterns force row level security;
create policy saved_patterns_select on horsegpt.saved_patterns for select to authenticated
  using (owner_id = (select auth.uid()));
create policy saved_patterns_insert on horsegpt.saved_patterns for insert to authenticated
  with check (owner_id = (select auth.uid()) and horsegpt.is_member());
create policy saved_patterns_delete on horsegpt.saved_patterns for delete to authenticated
  using (owner_id = (select auth.uid()));
grant select, insert (title, discipline, link_url, file_path, file_name, note), delete on horsegpt.saved_patterns to authenticated;
grant all on horsegpt.saved_patterns to service_role;

-- ===========================================================================
-- 2. RACING PARTNERSHIPS on a member's horse (horsegpt.animals). The horse's owner edits; the owner and people
--    the horse is shared with who may see money (horse_shares.can_see_money) can read.
-- ===========================================================================
create table horsegpt.racing_partnerships (
  animal_id uuid primary key references horsegpt.animals (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 120),
  expense_note text check (expense_note is null or char_length(expense_note) <= 1000),
  updated_by uuid default auth.uid() references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);
create index racing_partnerships_updated_by_idx on horsegpt.racing_partnerships (updated_by);
create table horsegpt.racing_partners (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null references horsegpt.racing_partnerships (animal_id) on delete cascade,
  seq int not null check (seq between 0 and 49),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  share_pct numeric(6,3) not null check (share_pct > 0 and share_pct <= 100),
  is_managing boolean not null default false,
  unique (animal_id, seq)
);
create unique index racing_partners_one_manager on horsegpt.racing_partners (animal_id) where is_managing;

create or replace function horsegpt.racing_can_read(p_animal uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and (
    exists (select 1 from horsegpt.animals a where a.id = p_animal and a.owner_id = (select auth.uid()))
    or exists (select 1 from horsegpt.horse_shares s where s.animal_id = p_animal and s.user_id = (select auth.uid())
               and s.revoked_at is null and (s.expires_at is null or s.expires_at > now()) and s.can_see_money));
$$;
create or replace function horsegpt.racing_can_edit(p_animal uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and exists (select 1 from horsegpt.animals a where a.id = p_animal and a.owner_id = (select auth.uid()));
$$;

alter table horsegpt.racing_partnerships enable row level security;
alter table horsegpt.racing_partnerships force row level security;
alter table horsegpt.racing_partners enable row level security;
alter table horsegpt.racing_partners force row level security;
create policy racing_partnerships_select on horsegpt.racing_partnerships for select to authenticated
  using (horsegpt.racing_can_read(animal_id));
create policy racing_partnerships_delete on horsegpt.racing_partnerships for delete to authenticated
  using (horsegpt.racing_can_edit(animal_id));
create policy racing_partners_select on horsegpt.racing_partners for select to authenticated
  using (horsegpt.racing_can_read(animal_id));

-- Save the whole partnership at once. p_partners: [{"name": "...", "share_pct": 50, "is_managing": true}, ...]
create or replace function horsegpt.racing_partnership_save(p_animal uuid, p_name text, p_expense_note text, p_partners jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  n int;
  total numeric;
  managers int;
begin
  if not horsegpt.racing_can_edit(p_animal) then
    raise exception 'Only the horse''s owner can change its racing partnership' using errcode = '42501';
  end if;
  if jsonb_typeof(p_partners) <> 'array' then raise exception 'partners must be a list' using errcode = '22023'; end if;
  n := jsonb_array_length(p_partners);
  if n < 1 or n > 50 then raise exception 'Add between 1 and 50 partners' using errcode = '22023'; end if;
  select coalesce(sum((x->>'share_pct')::numeric), 0), count(*) filter (where coalesce((x->>'is_managing')::boolean, false))
    into total, managers from jsonb_array_elements(p_partners) x;
  if total <> 100 then raise exception 'Shares must add up to 100' using errcode = '22023'; end if;
  if managers <> 1 then raise exception 'Pick one managing partner' using errcode = '22023'; end if;

  insert into horsegpt.racing_partnerships (animal_id, name, expense_note, updated_by, updated_at)
  values (p_animal, btrim(p_name), nullif(btrim(coalesce(p_expense_note, '')), ''), (select auth.uid()), now())
  on conflict (animal_id) do update set name = excluded.name, expense_note = excluded.expense_note,
    updated_by = excluded.updated_by, updated_at = now();
  delete from horsegpt.racing_partners where animal_id = p_animal;
  insert into horsegpt.racing_partners (animal_id, seq, name, share_pct, is_managing)
  select p_animal, (o - 1)::int, btrim(x->>'name'), (x->>'share_pct')::numeric, coalesce((x->>'is_managing')::boolean, false)
  from jsonb_array_elements(p_partners) with ordinality as t(x, o);
end;
$$;

grant select, delete on horsegpt.racing_partnerships to authenticated;
grant select on horsegpt.racing_partners to authenticated;
grant all on horsegpt.racing_partnerships, horsegpt.racing_partners to service_role;
revoke all on function horsegpt.racing_can_read(uuid), horsegpt.racing_can_edit(uuid),
  horsegpt.racing_partnership_save(uuid, text, text, jsonb) from public, anon;
grant execute on function horsegpt.racing_can_read(uuid), horsegpt.racing_can_edit(uuid),
  horsegpt.racing_partnership_save(uuid, text, text, jsonb) to authenticated;
