-- Test copy only. A live show: one finished class with 150 results, five open classes, and :riders members with a horse each.
select format('alter database %I set jit = off', current_database()) \gexec
-- The live database runs with jit off, so the copy does too.
begin;
set local session_replication_role = replica; -- people are made straight in, without the invite steps
insert into auth.users (id) select ('10000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid from generate_series(0, :riders) n;
insert into horsegpt.accounts (user_id, first_name, last_name, is_test, setup_done_at)
  select ('10000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 'Sample', 'Rider ' || n, true, now() from generate_series(0, :riders) n;
insert into horsegpt.animals (id, owner_id, name) select ('20000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid,
  ('10000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 'Sample Horse ' || n from generate_series(1, :riders) n;
insert into horsegpt.events (id, name, slug, kind, starts_on, ends_on, status, owner_id, show_public) values
  ('30000000-0000-4000-8000-000000000001', 'Sample Load Show', 'sample-load-show', 'show', current_date, current_date, 'live', '10000000-0000-4000-8000-000000000000', true);
insert into horsegpt.classes (id, event_id, name, entry_fee_cents, sort, status, show_on_horsegpt)
  select ('40000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, '30000000-0000-4000-8000-000000000001', 'Sample Class ' || n, 5000, n,
         case n when 1 then 'results_in' else 'open' end, true from generate_series(1, 6) n;
insert into horsegpt.entries (id, event_id, class_id, entrant_id, rider_name, horse_name, status, draw_position)
  select ('50000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, '30000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001',
         '10000000-0000-4000-8000-000000000000', 'Sample Rider ' || n, 'Sample Horse ' || n, 'checked_in', n from generate_series(1, 150) n;
insert into horsegpt.results (event_id, class_id, entry_id, rider_name, horse_name, place, time_seconds, status)
  select '30000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', ('50000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid,
         'Sample Rider ' || n, 'Sample Horse ' || n, n, 15 + n / 100.0, 'official' from generate_series(1, 150) n;
commit;
analyze;
