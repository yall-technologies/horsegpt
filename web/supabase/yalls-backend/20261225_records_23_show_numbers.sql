-- An event number belongs to one site. The Italian site counts its events 1, 2, 3 and so do two American ones, so 110 event pages showed an Italian
-- show and an American show as one (44,657 lines), and the names, dates and producer of one stood over the results of the other.
-- The Italian numbers now start with "bpit-", as other sites' numbers already do. The number the site prints is what follows the dash, so nothing is lost.
-- Changes one column (source_event_id) of 24,697 results. Runs after 20261225_records_22_event_counts.sql, inside one transaction.
-- Undo: UNDO_20261225_records_23_show_numbers.sql.
set local statement_timeout = 0;

create function horsegpt_read.shared_event_numbers() returns table(event_ref text, platforms text[]) language sql stable security definer set search_path to '' as $f$
  select r.source_event_id, array_agg(distinct r.source_platform) from barrel_db.results r
  where r.source_event_id is not null group by 1 having count(distinct r.source_platform) > 1 $f$;
comment on function horsegpt_read.shared_event_numbers() is 'Event numbers two sites both use. Must be empty: each one puts two shows on one page.';
revoke all on function horsegpt_read.shared_event_numbers() from public, anon, authenticated;

-- the one place that writes the event list for a few numbers; the nightly job writes all of it the same way
create function horsegpt_read.count_events(p_refs text[]) returns integer language plpgsql security definer set search_path to '' as $f$
declare n integer;
begin
  delete from horsegpt_read.barrel_events where event_ref = any (p_refs);
  insert into horsegpt_read.barrel_events (event_ref, name, start_date, city, state, platform, results, money, source_url)
  select r.source_event_id, max(r.event_name), min(horsegpt_read.d(r.event_date)), max(r.city), max(r.state), max(r.source_platform), count(*),
    sum(r.payout) filter (where not horsegpt_read.barrel_dupe(r.source_platform, r.rider_key, r.event_date, r.payout)), max(r.source_url)
  from barrel_db.results_money r where r.source_event_id = any (p_refs) and r.source_platform is distinct from 'PRCA' group by 1;
  get diagnostics n = row_count; return n;
end $f$;
revoke all on function horsegpt_read.count_events(text[]) from public, anon, authenticated;

do $do$
declare refs text[] := (select array_agg(distinct source_event_id) from barrel_db.results where source_platform = 'bpitaly' and source_event_id ~ '^[0-9]+$');
begin
  update barrel_db.results set source_event_id = 'bpit-' || source_event_id where source_platform = 'bpitaly' and source_event_id ~ '^[0-9]+$';
  perform horsegpt_read.count_events(refs || (select array_agg('bpit-' || x) from unnest(refs) x));
  if exists (select 1 from horsegpt_read.shared_event_numbers() s where 'bpitaly' = any (s.platforms)) then raise exception 'the Italian site still shares an event number'; end if;
end $do$;
