-- Rides you do for other people: who you rode for, your rate, and whether it is billable. Extra horses on a ride go in record_links.
alter table horsegpt.training_logs
  add column if not exists riding_for text check (riding_for is null or char_length(btrim(riding_for)) between 1 and 120),
  add column if not exists rate_cents integer check (rate_cents is null or rate_cents between 0 and 10000000),
  add column if not exists rate_per text check (rate_per is null or rate_per in ('ride', 'hour')),
  add column if not exists billable boolean not null default false;
create index if not exists training_logs_billable_idx on horsegpt.training_logs (rider_id, on_date desc) where billable;
grant insert (riding_for, rate_cents, rate_per, billable), update (riding_for, rate_cents, rate_per, billable) on horsegpt.training_logs to authenticated;
