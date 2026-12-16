-- One calendar item can cover several horses (Kinnon, Vercel comment oj9mPP5uWYPD).
-- calendar_events.animal_id stays as the first (lead) horse, so every existing screen and function keeps working.
-- calendar_event_animals lists ALL the horses an item covers (lead horse included). Existing single-horse items are copied in.
-- Nothing is dropped or changed on calendar_events. UNDO: web/supabase/undo/UNDO_20261217303000_horsegpt_calendar_event_horses.sql

create table if not exists horsegpt.calendar_event_animals (
  event_id uuid not null references horsegpt.calendar_events (id) on delete cascade,
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, animal_id)
);
create index if not exists calendar_event_animals_animal_idx on horsegpt.calendar_event_animals (animal_id);

alter table horsegpt.calendar_event_animals enable row level security;
alter table horsegpt.calendar_event_animals force row level security;

-- Read: anyone who can read the item (calendar_events policies apply inside the subquery).
create policy calendar_event_animals_select on horsegpt.calendar_event_animals for select to authenticated
  using (exists (select 1 from horsegpt.calendar_events e where e.id = event_id));
-- Write: only the person who made the item, and only for horses they can edit.
create policy calendar_event_animals_insert on horsegpt.calendar_event_animals for insert to authenticated
  with check (exists (select 1 from horsegpt.calendar_events e where e.id = event_id and e.created_by = (select auth.uid()))
              and horsegpt.can_edit_horse(animal_id, null));
create policy calendar_event_animals_delete on horsegpt.calendar_event_animals for delete to authenticated
  using (exists (select 1 from horsegpt.calendar_events e where e.id = event_id and e.created_by = (select auth.uid())));

grant select, insert, delete on horsegpt.calendar_event_animals to authenticated;

-- Copy what exists today.
insert into horsegpt.calendar_event_animals (event_id, animal_id)
select id, animal_id from horsegpt.calendar_events where animal_id is not null
on conflict do nothing;
