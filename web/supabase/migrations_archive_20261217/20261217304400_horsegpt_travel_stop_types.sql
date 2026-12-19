-- Travel stops grow up: a type (overnight stay, pull-over/rest stop, arena, vet, feed store, fuel with trailer room),
-- an optional map link, and "we stayed here" with a date. New stops still wait for review like before.
-- Undo: web/supabase/undo/UNDO_20261217304400_horsegpt_travel_stop_types.sql
alter table horsegpt.travel_stops add column if not exists stop_type text not null default 'overnight'
  check (stop_type in ('overnight', 'pullover', 'arena', 'vet', 'feed', 'fuel'));
alter table horsegpt.travel_stops add column if not exists map_url text
  check (map_url is null or (map_url ~ '^https://[^ ]+$' and char_length(map_url) between 11 and 400));
create index if not exists travel_stops_type_idx on horsegpt.travel_stops (state, stop_type) where status = 'listed';

create table horsegpt.travel_stop_stays (
  id uuid primary key default gen_random_uuid(),
  stop_id uuid not null references horsegpt.travel_stops (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  stayed_on date not null check (stayed_on <= current_date + 1),
  note text check (note is null or char_length(note) <= 300),
  created_at timestamptz not null default now(),
  unique (stop_id, user_id, stayed_on)
);
create index travel_stop_stays_stop_idx on horsegpt.travel_stop_stays (stop_id);
alter table horsegpt.travel_stop_stays enable row level security;
alter table horsegpt.travel_stop_stays force row level security;
create policy travel_stays_select on horsegpt.travel_stop_stays for select to authenticated using (user_id = (select auth.uid()));
create policy travel_stays_insert on horsegpt.travel_stop_stays for insert to authenticated
  with check (user_id = (select auth.uid()) and horsegpt.is_member()
    and exists (select 1 from horsegpt.travel_stops s where s.id = stop_id));
create policy travel_stays_delete on horsegpt.travel_stop_stays for delete to authenticated using (user_id = (select auth.uid()));
grant select, insert, delete on horsegpt.travel_stop_stays to authenticated;

-- How many members stayed, the latest date, and whether I did, for stops I may see.
create or replace function horsegpt.travel_stop_stats(p_ids uuid[])
returns table (stop_id uuid, stays int, last_on date, mine boolean)
language sql stable security definer set search_path = '' as $$
  select y.stop_id, count(distinct y.user_id)::int, max(y.stayed_on), bool_or(y.user_id = (select auth.uid()))
  from horsegpt.travel_stop_stays y
  join horsegpt.travel_stops s on s.id = y.stop_id
  where horsegpt.is_member() and y.stop_id = any (p_ids)
    and (s.status = 'listed' or s.created_by = (select auth.uid()))
  group by y.stop_id;
$$;
revoke all on function horsegpt.travel_stop_stats(uuid[]) from public, anon;
grant execute on function horsegpt.travel_stop_stats(uuid[]) to authenticated;
