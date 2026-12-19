-- Stallion collection and semen log (Kinnon, calendar comment: collection dates, where he is collected, straws on hand, bills).
-- One row per thing that happened: a collection (straws made), a shipment or breeding (straws used), a discard, or a plain bill.
-- Straws on hand = collected straws minus shipped, used and discarded. The owner of the stallion reads and writes their own rows only.
begin;

create table horsegpt.stallion_semen_log (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  entry_kind text not null check (entry_kind in ('collection', 'shipped', 'used', 'discarded', 'bill')),
  on_date date not null,
  facility text check (facility is null or char_length(facility) <= 120),
  straws integer check (straws is null or (straws >= 0 and straws <= 100000)),
  cost_cents bigint check (cost_cents is null or (cost_cents >= 0 and cost_cents <= 10000000000)),
  mare_name text check (mare_name is null or char_length(mare_name) <= 120),
  breeding_id uuid references horsegpt.breedings (id) on delete set null,
  note text check (note is null or char_length(note) <= 1000),
  created_at timestamptz not null default now()
);
create index stallion_semen_log_animal_idx on horsegpt.stallion_semen_log (animal_id, on_date desc);
create index stallion_semen_log_owner_idx on horsegpt.stallion_semen_log (owner_id);

alter table horsegpt.stallion_semen_log enable row level security;
create policy stallion_semen_log_all on horsegpt.stallion_semen_log for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()) and horsegpt.is_member()
    and exists (select 1 from horsegpt.animals a where a.id = animal_id and a.owner_id = (select auth.uid())));

grant select, insert, update, delete on horsegpt.stallion_semen_log to authenticated;

commit;
