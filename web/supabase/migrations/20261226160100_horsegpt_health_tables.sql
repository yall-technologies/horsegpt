-- The tables behind the health record: lists Admin keeps, what a record said before, links with who opened them, asks to see records, and horses being watched.
-- Undo: supabase/undo/UNDO_20261226160100_horsegpt_health_tables.sql
alter table horsegpt.care_records add column if not exists only_me boolean not null default false;
alter table horsegpt.medication_plans
  add column if not exists course_id uuid,
  add column if not exists stage smallint check (stage between 1 and 10),
  add column if not exists supply_doses integer check (supply_doses between 0 and 100000);
-- When a yes to see health records ends by itself. Empty: health access lasts as long as the share does.
alter table horsegpt.horse_shares add column if not exists health_until timestamptz;
create index if not exists medication_plans_course_idx on horsegpt.medication_plans (course_id) where course_id is not null;
alter table horsegpt.outbreak_alerts
  add column if not exists lat double precision check (lat between -90 and 90),
  add column if not exists lng double precision check (lng between -180 and 180);

-- One home for every list the app goes by. Admin edits it on the health lists screen.
create table horsegpt.health_lists (
  id uuid primary key default gen_random_uuid(),
  list text not null check (list in ('kind', 'vaccine', 'withdrawal', 'medicine', 'drug_group', 'vital', 'travel_rule', 'body_spot')),
  key text not null check (key ~ '^[a-z][a-z0-9_]{1,39}$'),
  label text not null check (char_length(btrim(label)) between 1 and 120),
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object' and pg_column_size(data) <= 8000),
  source_label text check (char_length(source_label) <= 200),
  source_url text check (source_url ~ '^https://[^ ]+$' and char_length(source_url) <= 500),
  checked_on date,
  active boolean not null default true,
  sort integer not null default 0,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (list, key)
);
create index health_lists_updated_by_idx on horsegpt.health_lists (updated_by);

-- What a record said before each change, and a record that was taken off, so it can be put back.
create table horsegpt.care_record_history (
  id uuid primary key default gen_random_uuid(),
  record_id uuid not null,
  animal_id uuid references horsegpt.animals(id) on delete cascade,
  area_code text not null,
  action text not null check (action in ('changed', 'removed')),
  reason text check (char_length(reason) <= 300),
  before jsonb not null,
  linked jsonb not null default '{}'::jsonb,
  written_by uuid references auth.users(id) on delete cascade,
  changed_by uuid references auth.users(id) on delete set null,
  changed_at timestamptz not null default now(),
  put_back_at timestamptz
);
create index care_record_history_record_idx on horsegpt.care_record_history (record_id, changed_at desc);
create index care_record_history_animal_idx on horsegpt.care_record_history (animal_id, action, changed_at desc);
create index care_record_history_written_idx on horsegpt.care_record_history (written_by);
create index care_record_history_changed_idx on horsegpt.care_record_history (changed_by);

-- A link to a copy of a horse's records. The copy is a file in the maker's own folder; this row says who made it, how long it lasts and what goes with it.
create table horsegpt.health_shares (
  id uuid primary key default gen_random_uuid(),
  maker_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  animal_id uuid not null references horsegpt.animals(id) on delete cascade,
  path text not null unique check (char_length(path) <= 300 and horsegpt.plain_path(path)),
  label text check (char_length(label) <= 80),
  files text[] not null default '{}' check (cardinality(files) <= 60 and horsegpt.plain_paths(files)),
  notes_open boolean not null default false,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index health_shares_maker_idx on horsegpt.health_shares (maker_id, expires_at desc);
create index health_shares_animal_idx on horsegpt.health_shares (animal_id);

create table horsegpt.health_share_views (
  id uuid primary key default gen_random_uuid(),
  share_id uuid not null references horsegpt.health_shares(id) on delete cascade,
  what text not null default 'opened' check (what in ('opened', 'file')),
  seen_at timestamptz not null default now()
);
create index health_share_views_share_idx on horsegpt.health_share_views (share_id, seen_at desc);

create table horsegpt.health_share_notes (
  id uuid primary key default gen_random_uuid(),
  share_id uuid not null references horsegpt.health_shares(id) on delete cascade,
  writer_name text not null check (char_length(btrim(writer_name)) between 2 and 80),
  clinic text check (char_length(clinic) <= 120),
  body text not null check (char_length(btrim(body)) between 2 and 3000),
  saved_record_id uuid references horsegpt.care_records(id) on delete set null,
  created_at timestamptz not null default now()
);
create index health_share_notes_share_idx on horsegpt.health_share_notes (share_id, created_at desc);
create index health_share_notes_record_idx on horsegpt.health_share_notes (saved_record_id);

-- Somebody asks an owner to see a horse's health records. A yes makes the same share the owner can make by hand.
create table horsegpt.health_asks (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null references horsegpt.animals(id) on delete cascade,
  asker_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  why text not null check (why in ('buying', 'vet', 'trainer', 'breeding', 'other')),
  status text not null default 'waiting' check (status in ('waiting', 'yes', 'no')),
  days integer check (days between 1 and 3650),
  decided_by uuid references auth.users(id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index health_asks_open_idx on horsegpt.health_asks (animal_id, asker_id) where status = 'waiting';
create index health_asks_asker_idx on horsegpt.health_asks (asker_id, created_at desc);
create index health_asks_decided_by_idx on horsegpt.health_asks (decided_by);

-- A horse that may have been near a sick one, with temperature checks on the calendar until the days are up.
create table horsegpt.health_watches (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null references horsegpt.animals(id) on delete cascade,
  alert_id uuid references horsegpt.outbreak_alerts(id) on delete set null,
  reason text check (char_length(reason) <= 200),
  starts_on date not null,
  ends_on date not null check (ends_on >= starts_on),
  checks_a_day smallint not null check (checks_a_day between 1 and 6),
  calendar_event_id uuid references horsegpt.calendar_events(id) on delete set null,
  ended_at timestamptz,
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create unique index health_watches_open_idx on horsegpt.health_watches (animal_id) where ended_at is null;
create index health_watches_alert_idx on horsegpt.health_watches (alert_id);
create index health_watches_event_idx on horsegpt.health_watches (calendar_event_id);
create index health_watches_created_by_idx on horsegpt.health_watches (created_by);

alter table horsegpt.health_lists enable row level security;
alter table horsegpt.health_lists force row level security;
alter table horsegpt.care_record_history enable row level security;
alter table horsegpt.care_record_history force row level security;
alter table horsegpt.health_shares enable row level security;
alter table horsegpt.health_shares force row level security;
alter table horsegpt.health_share_views enable row level security;
alter table horsegpt.health_share_views force row level security;
alter table horsegpt.health_share_notes enable row level security;
alter table horsegpt.health_share_notes force row level security;
alter table horsegpt.health_asks enable row level security;
alter table horsegpt.health_asks force row level security;
alter table horsegpt.health_watches enable row level security;
alter table horsegpt.health_watches force row level security;

create policy health_lists_read on horsegpt.health_lists for select to authenticated using (horsegpt.is_member());
create policy health_lists_add on horsegpt.health_lists for insert to authenticated with check (horsegpt.is_admin());
create policy health_lists_change on horsegpt.health_lists for update to authenticated using (horsegpt.is_admin()) with check (horsegpt.is_admin());
create policy care_record_history_read on horsegpt.care_record_history for select to authenticated
  using (written_by = (select auth.uid()) or (animal_id is not null and horsegpt.can_edit_horse(animal_id, area_code)));
-- Whose links an owner sees besides their own: only somebody who can still see the horse's records.
create function horsegpt.health_link_mine(p_maker uuid, p_animal uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_maker = (select auth.uid()) or (horsegpt.horse_owner_or_parent(p_animal) and horsegpt._horse_can(p_maker, p_animal, 'health', false));
$$;
revoke all on function horsegpt.health_link_mine(uuid, uuid) from public, anon;
grant execute on function horsegpt.health_link_mine(uuid, uuid) to authenticated, service_role;
create policy health_shares_read on horsegpt.health_shares for select to authenticated using (horsegpt.health_link_mine(maker_id, animal_id));
create policy health_share_views_read on horsegpt.health_share_views for select to authenticated
  using (exists (select 1 from horsegpt.health_shares s where s.id = share_id and horsegpt.health_link_mine(s.maker_id, s.animal_id)));
create policy health_share_notes_read on horsegpt.health_share_notes for select to authenticated
  using (exists (select 1 from horsegpt.health_shares s where s.id = share_id and s.maker_id = (select auth.uid())));
create policy health_asks_read on horsegpt.health_asks for select to authenticated
  using (asker_id = (select auth.uid()) or horsegpt.horse_owner_or_parent(animal_id));
create policy health_watches_read on horsegpt.health_watches for select to authenticated using (horsegpt.can_see_horse(animal_id, 'health'));

revoke all on horsegpt.health_lists, horsegpt.care_record_history, horsegpt.health_shares, horsegpt.health_share_views, horsegpt.health_share_notes, horsegpt.health_asks, horsegpt.health_watches from anon, authenticated;
grant select, insert, update on horsegpt.health_lists to authenticated;
grant select on horsegpt.care_record_history, horsegpt.health_shares, horsegpt.health_share_views, horsegpt.health_share_notes, horsegpt.health_asks, horsegpt.health_watches to authenticated;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('health_lists', 'id', '{id}', 'health_compliance_cert', 'health_list', 'list', 'label', null, 'belongs_to', true, true, 'A line on a list the health app goes by, made a node when first looked up'),
  ('care_record_history', 'id', '{id}', 'health_compliance_cert', 'care_record_history', null, null, 'written_by', 'belongs_to', true, true, 'What a health record said before, made a node when first looked up'),
  ('health_shares', 'id', '{id}', 'health_compliance_cert', 'health_share', null, null, 'maker_id', 'belongs_to', true, true, 'A link to a horse''s records, made a node when first looked up'),
  ('health_share_views', 'id', '{id}', 'health_compliance_cert', 'health_share_view', null, null, null, 'belongs_to', true, true, 'A time a link to records was opened, made a node when first looked up'),
  ('health_share_notes', 'id', '{id}', 'health_compliance_cert', 'health_share_note', null, null, null, 'belongs_to', true, true, 'A note left through a link to records, made a node when first looked up'),
  ('health_asks', 'id', '{id}', 'health_compliance_cert', 'health_ask', null, null, 'asker_id', 'belongs_to', true, true, 'An ask to see a horse''s records, made a node when first looked up'),
  ('health_watches', 'id', '{id}', 'health_compliance_cert', 'health_watch', null, null, 'created_by', 'belongs_to', true, true, 'A horse being watched after exposure, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger health_lists_node after delete on horsegpt.health_lists for each row execute function core.sync_node_trigger();
create trigger care_record_history_node after delete on horsegpt.care_record_history for each row execute function core.sync_node_trigger();
create trigger health_shares_node after delete on horsegpt.health_shares for each row execute function core.sync_node_trigger();
create trigger health_share_views_node after delete on horsegpt.health_share_views for each row execute function core.sync_node_trigger();
create trigger health_share_notes_node after delete on horsegpt.health_share_notes for each row execute function core.sync_node_trigger();
create trigger health_asks_node after delete on horsegpt.health_asks for each row execute function core.sync_node_trigger();
create trigger health_watches_node after delete on horsegpt.health_watches for each row execute function core.sync_node_trigger();

-- The lists as the app has them today, so nothing changes on the day this lands. State travel rules were read from the page beside each on the day shown.
insert into horsegpt.health_lists (list, key, label, data, source_label, source_url, checked_on, sort) values
  ('kind', 'vet_visit', 'Vet visit', '{"area":"health","kind":"vet_visit","tab":"vet","next_days":null,"next_weeks":null,"next_months":null,"fields":["givenBy","cause","findings"]}'::jsonb, null, null, null, 10),
  ('kind', 'illness', 'Illness', '{"area":"health","kind":"illness","tab":"vet","next_days":null,"next_weeks":null,"next_months":null,"fields":["findings"]}'::jsonb, null, null, null, 20),
  ('kind', 'injury', 'Injury or lameness', '{"area":"health","kind":"injury","tab":"vet","next_days":null,"next_weeks":null,"next_months":null,"fields":["spots","side","grade","findings"]}'::jsonb, null, null, null, 30),
  ('kind', 'medication', 'Medication', '{"area":"health","kind":"medication_dose","tab":"vet","next_days":null,"next_weeks":null,"next_months":null,"fields":["product","dose","until"]}'::jsonb, null, null, null, 40),
  ('kind', 'therapy', 'Therapy (chiro, massage, laser)', '{"area":"health","kind":"therapy","tab":"vet","next_days":null,"next_weeks":null,"next_months":null,"fields":["givenBy","spots","side","response","findings"]}'::jsonb, null, null, null, 50),
  ('kind', 'weight', 'Weight or body score', '{"area":"health","kind":"weight","tab":"vet","next_days":null,"next_weeks":null,"next_months":null,"fields":["result"]}'::jsonb, null, null, null, 60),
  ('kind', 'vitals', 'Temperature, pulse, breathing', '{"area":"health","kind":"measurement","tab":"vet","next_days":null,"next_weeks":null,"next_months":null,"fields":["result"]}'::jsonb, null, null, null, 70),
  ('kind', 'xray', 'X-ray or image', '{"area":"health","kind":"xray","tab":"vet","next_days":null,"next_weeks":null,"next_months":null,"fields":["givenBy","spots","side","findings"]}'::jsonb, null, null, null, 80),
  ('kind', 'vaccine', 'Vaccine', '{"area":"vaccines","kind":"vaccine","tab":"vaccines","next_days":null,"next_weeks":null,"next_months":12,"fields":["product","givenBy","lot","maker","vial_expires","route","site","reaction"]}'::jsonb, null, null, null, 90),
  ('kind', 'coggins', 'Coggins test', '{"area":"travel","kind":"coggins","tab":"vaccines","next_days":null,"next_weeks":null,"next_months":12,"fields":["givenBy","result","lab","accession_no"]}'::jsonb, null, null, null, 100),
  ('kind', 'health_certificate', 'Health certificate (CVI)', '{"area":"travel","kind":"health_certificate","tab":"vaccines","next_days":null,"next_weeks":null,"next_months":null,"fields":["givenBy","accession_no"]}'::jsonb, null, null, null, 110),
  ('kind', 'deworm', 'Deworming', '{"area":"vaccines","kind":"deworm","tab":"deworming","next_days":null,"next_weeks":null,"next_months":6,"fields":["product","dose","reaction"]}'::jsonb, null, null, null, 120),
  ('kind', 'fecal_count', 'Fecal egg count', '{"area":"vaccines","kind":"fecal_count","tab":"deworming","next_days":null,"next_weeks":null,"next_months":6,"fields":["result","givenBy"]}'::jsonb, null, null, null, 130),
  ('kind', 'trim', 'Trim', '{"area":"farrier","kind":"farrier","tab":"farrier","next_days":null,"next_weeks":6,"next_months":null,"fields":["givenBy","shoe","findings"]}'::jsonb, null, null, null, 140),
  ('kind', 'reset', 'Reset', '{"area":"farrier","kind":"farrier","tab":"farrier","next_days":null,"next_weeks":6,"next_months":null,"fields":["givenBy","shoe","findings"]}'::jsonb, null, null, null, 150),
  ('kind', 'new_shoes', 'New shoes', '{"area":"farrier","kind":"farrier","tab":"farrier","next_days":null,"next_weeks":6,"next_months":null,"fields":["givenBy","shoe","findings"]}'::jsonb, null, null, null, 160),
  ('kind', 'lost_shoe', 'Lost shoe', '{"area":"farrier","kind":"lost_shoe","tab":"farrier","next_days":null,"next_weeks":null,"next_months":null,"fields":["findings"]}'::jsonb, null, null, null, 170),
  ('kind', 'float', 'Teeth floated', '{"area":"dental","kind":"dental","tab":"dental","next_days":null,"next_weeks":null,"next_months":12,"fields":["givenBy","findings"]}'::jsonb, null, null, null, 180),
  ('kind', 'dental_exam', 'Dental exam', '{"area":"dental","kind":"dental","tab":"dental","next_days":null,"next_weeks":null,"next_months":12,"fields":["givenBy","findings"]}'::jsonb, null, null, null, 190),
  ('kind', 'feed_plan', 'Feeding (what and how much)', '{"area":"feed","kind":"feed_note","tab":"feed","next_days":null,"next_weeks":null,"next_months":null,"fields":["product","amount"]}'::jsonb, null, null, null, 200),
  ('kind', 'supplement', 'Supplement', '{"area":"feed","kind":"supplement_change","tab":"feed","next_days":null,"next_weeks":null,"next_months":null,"fields":["product","amount","until"]}'::jsonb, null, null, null, 210),
  ('kind', 'feed_change', 'Feed change', '{"area":"feed","kind":"feed_change","tab":"feed","next_days":null,"next_weeks":null,"next_months":null,"fields":["product","until"]}'::jsonb, null, null, null, 220),
  ('kind', 'document', 'Paper or file', '{"area":"documents","kind":"document","tab":"files","next_days":null,"next_weeks":null,"next_months":null,"fields":["findings"]}'::jsonb, null, null, null, 230),
  ('kind', 'note', 'Note', '{"area":"health","kind":"note","tab":null,"next_days":null,"next_weeks":null,"next_months":null,"fields":["findings"]}'::jsonb, null, null, null, 240),
  ('kind', 'surgery', 'Surgery', '{"area":"health","kind":"surgery","tab":"vet","next_days":null,"next_weeks":null,"next_months":null,"fields":["cause","givenBy","hospital","findings"]}'::jsonb, null, null, null, 250),
  ('kind', 'lab_result', 'Lab result', '{"area":"health","kind":"lab_result","tab":"vet","next_days":null,"next_weeks":null,"next_months":null,"fields":["result","lab","givenBy","findings"]}'::jsonb, null, null, null, 260),
  ('kind', 'equine_passport', 'Equine passport', '{"area":"travel","kind":"equine_passport","tab":"vaccines","next_days":null,"next_weeks":null,"next_months":6,"fields":["givenBy","accession_no"]}'::jsonb, null, null, null, 270),
  ('vaccine', 'tetanus', 'Tetanus', '{"core":true,"booster_months":12,"short_months":null,"short_why":null,"series":"2 doses 4 to 6 weeks apart. Booster after a deep wound, or before surgery if the last dose was over 6 months ago."}'::jsonb, 'AAEP Adult Horse Vaccine Chart (2023 guidelines, 2026 revision)', 'https://aaep.org/wp-content/uploads/2020/05/Revised-Adult-Horse-Vaccine-Chart-FINAL-2026.pdf', '2026-12-16', 10),
  ('vaccine', 'eee_wee', 'Eastern and Western sleeping sickness (EEE/WEE)', '{"core":true,"booster_months":12,"short_months":6,"short_why":"horses under 5, or where mosquito season is long","series":"2 doses 4 to 6 weeks apart. Booster each year before mosquito season."}'::jsonb, 'AAEP Adult Horse Vaccine Chart (2023 guidelines, 2026 revision)', 'https://aaep.org/wp-content/uploads/2020/05/Revised-Adult-Horse-Vaccine-Chart-FINAL-2026.pdf', '2026-12-16', 20),
  ('vaccine', 'wnv', 'West Nile', '{"core":true,"booster_months":12,"short_months":6,"short_why":"where mosquito season is long","series":"2 doses 4 to 6 weeks apart. Booster each year before mosquito season."}'::jsonb, 'AAEP Adult Horse Vaccine Chart (2023 guidelines, 2026 revision)', 'https://aaep.org/wp-content/uploads/2020/05/Revised-Adult-Horse-Vaccine-Chart-FINAL-2026.pdf', '2026-12-16', 30),
  ('vaccine', 'rabies', 'Rabies', '{"core":true,"booster_months":12,"short_months":null,"short_why":null,"series":"1 dose, then every year."}'::jsonb, 'AAEP Adult Horse Vaccine Chart (2023 guidelines, 2026 revision)', 'https://aaep.org/wp-content/uploads/2020/05/Revised-Adult-Horse-Vaccine-Chart-FINAL-2026.pdf', '2026-12-16', 40),
  ('vaccine', 'influenza', 'Flu (influenza)', '{"core":false,"booster_months":12,"short_months":6,"short_why":"horses under 5, or horses that travel and mix with others","series":"Killed vaccine: 2 or 3 doses 3 to 4 weeks apart. Nasal vaccine: 1 dose."}'::jsonb, 'AAEP Adult Horse Vaccine Chart (2023 guidelines, 2026 revision)', 'https://aaep.org/wp-content/uploads/2020/05/Revised-Adult-Horse-Vaccine-Chart-FINAL-2026.pdf', '2026-12-16', 50),
  ('vaccine', 'ehv', 'Rhino (EHV-1 and EHV-4)', '{"core":false,"booster_months":12,"short_months":6,"short_why":"horses under 5, breeding farms, busy show horses","series":"2 or 3 doses 3 to 4 weeks apart. Mares: 5th, 7th and 9th month of pregnancy."}'::jsonb, 'AAEP Adult Horse Vaccine Chart (2023 guidelines, 2026 revision)', 'https://aaep.org/wp-content/uploads/2020/05/Revised-Adult-Horse-Vaccine-Chart-FINAL-2026.pdf', '2026-12-16', 60),
  ('vaccine', 'strangles', 'Strangles', '{"core":false,"booster_months":12,"short_months":null,"short_why":null,"series":"Killed: 3 doses 3 weeks apart. Nasal: 2 doses 2 to 3 weeks apart. Booster yearly or before a likely exposure."}'::jsonb, 'AAEP Adult Horse Vaccine Chart (2023 guidelines, 2026 revision)', 'https://aaep.org/wp-content/uploads/2020/05/Revised-Adult-Horse-Vaccine-Chart-FINAL-2026.pdf', '2026-12-16', 70),
  ('vaccine', 'botulism', 'Botulism', '{"core":false,"booster_months":12,"short_months":null,"short_why":null,"series":"3 doses 4 weeks apart, then every year."}'::jsonb, 'AAEP Adult Horse Vaccine Chart (2023 guidelines, 2026 revision)', 'https://aaep.org/wp-content/uploads/2020/05/Revised-Adult-Horse-Vaccine-Chart-FINAL-2026.pdf', '2026-12-16', 80),
  ('vaccine', 'phf', 'Potomac horse fever', '{"core":false,"booster_months":6,"short_months":4,"short_why":"high-risk areas (3 to 4 months)","series":"2 doses 3 to 4 weeks apart, then every 6 to 12 months."}'::jsonb, 'AAEP Adult Horse Vaccine Chart (2023 guidelines, 2026 revision)', 'https://aaep.org/wp-content/uploads/2020/05/Revised-Adult-Horse-Vaccine-Chart-FINAL-2026.pdf', '2026-12-16', 90),
  ('vaccine', 'eva', 'Equine viral arteritis (EVA)', '{"core":false,"booster_months":12,"short_months":null,"short_why":null,"series":"Only when risk is high. Test stallions first. Breeding stallions get a yearly booster at least 3 to 4 weeks before breeding."}'::jsonb, 'AAEP Adult Horse Vaccine Chart (2023 guidelines, 2026 revision)', 'https://aaep.org/wp-content/uploads/2020/05/Revised-Adult-Horse-Vaccine-Chart-FINAL-2026.pdf', '2026-12-16', 100),
  ('vaccine', 'anthrax', 'Anthrax', '{"core":false,"booster_months":12,"short_months":null,"short_why":null,"series":"2 doses 3 to 4 weeks apart, then yearly. Only where anthrax is a risk."}'::jsonb, 'AAEP Adult Horse Vaccine Chart (2023 guidelines, 2026 revision)', 'https://aaep.org/wp-content/uploads/2020/05/Revised-Adult-Horse-Vaccine-Chart-FINAL-2026.pdf', '2026-12-16', 110),
  ('withdrawal', 'phenylbutazone', 'Phenylbutazone (bute)', '{"days":3,"match":["phenylbutazone","bute","butazolidin","pributazone"],"note":null}'::jsonb, 'USEF Drugs and Medications Guidelines: How Long Drugs Remain Detectable', 'https://usef.org/forms-pubs/2Zp2C_YKs4s/drugs-medications-guidelines', '2026-12-04', 10),
  ('withdrawal', 'flunixin', 'Flunixin (Banamine)', '{"days":3,"match":["flunixin","banamine","prevail"],"note":null}'::jsonb, 'USEF Drugs and Medications Guidelines: How Long Drugs Remain Detectable', 'https://usef.org/forms-pubs/2Zp2C_YKs4s/drugs-medications-guidelines', '2026-12-04', 20),
  ('withdrawal', 'acepromazine', 'Acepromazine', '{"days":7,"match":["acepromazine","ace"],"note":null}'::jsonb, 'USEF Drugs and Medications Guidelines: How Long Drugs Remain Detectable', 'https://usef.org/forms-pubs/2Zp2C_YKs4s/drugs-medications-guidelines', '2026-12-04', 30),
  ('withdrawal', 'xylazine', 'Xylazine', '{"days":7,"match":["xylazine","rompun","anased"],"note":null}'::jsonb, 'USEF Drugs and Medications Guidelines: How Long Drugs Remain Detectable', 'https://usef.org/forms-pubs/2Zp2C_YKs4s/drugs-medications-guidelines', '2026-12-04', 40),
  ('withdrawal', 'detomidine', 'Detomidine (Dormosedan)', '{"days":2,"match":["detomidine","dormosedan"],"note":"48 hours, depends on dose"}'::jsonb, 'USEF Drugs and Medications Guidelines: How Long Drugs Remain Detectable', 'https://usef.org/forms-pubs/2Zp2C_YKs4s/drugs-medications-guidelines', '2026-12-04', 50),
  ('withdrawal', 'gabapentin', 'Gabapentin', '{"days":14,"match":["gabapentin"],"note":null}'::jsonb, 'USEF Drugs and Medications Guidelines: How Long Drugs Remain Detectable', 'https://usef.org/forms-pubs/2Zp2C_YKs4s/drugs-medications-guidelines', '2026-12-04', 60),
  ('withdrawal', 'lidocaine', 'Lidocaine, mepivacaine and similar numbing drugs', '{"days":7,"match":["lidocaine","mepivacaine","carbocaine","bupivacaine"],"note":null}'::jsonb, 'USEF Drugs and Medications Guidelines: How Long Drugs Remain Detectable', 'https://usef.org/forms-pubs/2Zp2C_YKs4s/drugs-medications-guidelines', '2026-12-04', 70),
  ('withdrawal', 'procaine', 'Procaine and procaine penicillin', '{"days":14,"match":["procaine"],"note":null}'::jsonb, 'USEF Drugs and Medications Guidelines: How Long Drugs Remain Detectable', 'https://usef.org/forms-pubs/2Zp2C_YKs4s/drugs-medications-guidelines', '2026-12-04', 80),
  ('withdrawal', 'methylpred', 'Methylprednisolone (Depo-Medrol)', '{"days":14,"match":["methylprednisolone","depo-medrol","depomedrol","depo medrol"],"note":null}'::jsonb, 'USEF Drugs and Medications Guidelines: How Long Drugs Remain Detectable', 'https://usef.org/forms-pubs/2Zp2C_YKs4s/drugs-medications-guidelines', '2026-12-04', 90),
  ('withdrawal', 'triamcinolone', 'Triamcinolone and betamethasone', '{"days":7,"match":["triamcinolone","vetalog","kenalog","betamethasone","betavet"],"note":null}'::jsonb, 'USEF Drugs and Medications Guidelines: How Long Drugs Remain Detectable', 'https://usef.org/forms-pubs/2Zp2C_YKs4s/drugs-medications-guidelines', '2026-12-04', 100),
  ('withdrawal', 'bisphosphonate', 'Osphos and Tildren (clodronate, tiludronate)', '{"days":28,"match":["osphos","tildren","clodronate","tiludronate"],"note":null}'::jsonb, 'USEF Drugs and Medications Guidelines: How Long Drugs Remain Detectable', 'https://usef.org/forms-pubs/2Zp2C_YKs4s/drugs-medications-guidelines', '2026-12-04', 110),
  ('withdrawal', 'antihistamine', 'Antihistamines (cyproheptadine, pyrilamine)', '{"days":7,"match":["cyproheptadine","pyrilamine"],"note":null}'::jsonb, 'USEF Drugs and Medications Guidelines: How Long Drugs Remain Detectable', 'https://usef.org/forms-pubs/2Zp2C_YKs4s/drugs-medications-guidelines', '2026-12-04', 120),
  ('withdrawal', 'hydroxyzine', 'Hydroxyzine', '{"days":10,"match":["hydroxyzine","atarax"],"note":null}'::jsonb, 'USEF Drugs and Medications Guidelines: How Long Drugs Remain Detectable', 'https://usef.org/forms-pubs/2Zp2C_YKs4s/drugs-medications-guidelines', '2026-12-04', 130),
  ('withdrawal', 'cetirizine', 'Cetirizine (Zyrtec)', '{"days":0,"match":["cetirizine","zyrtec"],"note":"USEF has allowed it in competition since July 27, 2026, on a vet''s order. FEI events and endurance go by FEI''s list, where it is still controlled."}'::jsonb, 'USEF Equine Drugs and Medications, important update effective July 27, 2026 (cetirizine)', 'https://www.usef.org/forms-pubs/2Zp2C_YKs4s/2026-equine-drugs-medications', '2026-12-27', 135),
  ('withdrawal', 'albuterol', 'Albuterol (breathing drugs)', '{"days":7,"match":["albuterol"],"note":null}'::jsonb, 'USEF Drugs and Medications Guidelines: How Long Drugs Remain Detectable', 'https://usef.org/forms-pubs/2Zp2C_YKs4s/drugs-medications-guidelines', '2026-12-04', 140),
  ('withdrawal', 'depo_provera', 'Medroxyprogesterone (Depo-Provera)', '{"days":90,"match":["medroxyprogesterone","depo-provera","depo provera"],"note":null}'::jsonb, 'USEF Drugs and Medications Guidelines: How Long Drugs Remain Detectable', 'https://usef.org/forms-pubs/2Zp2C_YKs4s/drugs-medications-guidelines', '2026-12-04', 150),
  ('medicine', 'adequan', 'Adequan i.m. series', '{"drug":"Adequan i.m.","route":"im","dose":500,"unit":"mg","doses":7,"every_hours":96,"words":"Label: 500 mg into the muscle every 4 days, 7 doses (28 days).","warning":null}'::jsonb, 'FDA approval summary, Adequan i.m. (polysulfated glycosaminoglycan)', 'https://animaldrugsatfda.fda.gov/adafda/app/search/public/document/downloadFoi/2487', '2026-12-16', 10),
  ('medicine', 'legend', 'Legend series', '{"drug":"Legend","route":"iv","dose":40,"unit":"mg","doses":3,"every_hours":168,"words":"Label: 40 mg (4 mL) into the vein, once a week, 3 treatments in all. Given by a vet.","warning":null}'::jsonb, 'Legend injection label (hyaluronate sodium), Drugs.com Vet', 'https://www.drugs.com/vet/legend-injection-can.html', '2026-12-16', 20),
  ('medicine', 'pentosan', 'Pentosan series', '{"drug":"Pentosan (Zycosan)","route":"im","dose":null,"unit":"mg","doses":4,"every_hours":168,"words":"Label: 3 mg per kg of body weight (1.4 mg per lb) into the muscle once a week, 4 doses. Work out the amount with your vet.","warning":null}'::jsonb, '21 CFR 522.1704 pentosan polysulfate sodium (FDA, Cornell LII)', 'https://www.law.cornell.edu/cfr/text/21/522.1704', '2026-12-16', 30),
  ('medicine', 'regumate', 'Regu-Mate course', '{"drug":"Regu-Mate (altrenogest)","route":"oral","dose":null,"unit":"mL","doses":15,"every_hours":24,"words":"Label: 1 mL per 110 lb of body weight by mouth once a day for 15 days in a row.","warning":"Not for people. Pregnant women should not handle it. It soaks through skin: wear nitrile, vinyl or neoprene gloves (latex does not protect)."}'::jsonb, 'Regu-Mate (altrenogest) label, Drugs.com Vet', 'https://www.drugs.com/vet/regu-mate-altrenogest.html', '2026-12-16', 40),
  ('medicine', 'equioxx', 'Equioxx paste course', '{"drug":"Equioxx (firocoxib)","route":"oral","dose":null,"unit":"mg","doses":14,"every_hours":24,"words":"Label: 0.1 mg per kg (0.045 mg per lb) by mouth once a day, up to 14 days. Past 30 days it can be toxic.","warning":null}'::jsonb, 'Equioxx oral paste (firocoxib) label, Drugs.com Vet', 'https://drugs.com/vet/equioxx-oral-paste.html', '2026-12-16', 50),
  ('medicine', 'bute', 'Bute paste: first 5 days', '{"drug":"Bute (phenylbutazone)","route":"oral","dose":null,"unit":"g","doses":5,"every_hours":24,"words":"Label: 1 to 2 g per 500 lb a day, never over 4 g a day. Higher for the first 48 hours, then lower. Re-evaluate after 5 days. The label has no fixed taper, so your vet sets the amounts: change the amount on each day after you save.","warning":null}'::jsonb, 'Phenylbutazone paste for horses label, Drugs.com Vet', 'https://drugs.com/vet/phenylbutazone-paste-for-horses.html', '2026-12-16', 60),
  ('drug_group', 'nsaid', 'Pain and swelling medicines (NSAIDs)', '{"match":["phenylbutazone","bute","flunixin","banamine","prevail","firocoxib","equioxx","ketoprofen","ketofen","meloxicam","diclofenac","surpass"],"words":"Two of these at once can hurt the stomach, gut and kidneys. Ask your vet before giving both."}'::jsonb, null, null, null, 10),
  ('drug_group', 'sedative', 'Calming medicines', '{"match":["acepromazine","xylazine","rompun","detomidine","dormosedan","romifidine"],"words":"Two of these at once can lower a horse''s blood pressure too far. Ask your vet before giving both."}'::jsonb, null, null, null, 20),
  ('drug_group', 'steroid', 'Steroids', '{"match":["dexamethasone","prednisolone","methylprednisolone","depo-medrol","triamcinolone","vetalog","kenalog","betamethasone"],"words":"Two steroids at once raise the risk of founder. Ask your vet before giving both."}'::jsonb, null, null, null, 30),
  ('vital', 'temp', 'Temperature', '{"low":99,"high":101.5,"urgent_low":97,"urgent_high":103}'::jsonb, null, null, null, 10),
  ('vital', 'pulse', 'Pulse', '{"low":28,"high":44,"urgent_low":20,"urgent_high":60}'::jsonb, null, null, null, 20),
  ('vital', 'resp', 'Breathing', '{"low":8,"high":16,"urgent_low":4,"urgent_high":30}'::jsonb, null, null, null, 30),
  ('vital', 'weight', 'Weight', '{"low":null,"high":null,"urgent_low":null,"urgent_high":null}'::jsonb, null, null, null, 40),
  ('vital', 'bcs', 'Body condition score', '{"low":4,"high":6,"urgent_low":2,"urgent_high":8}'::jsonb, null, null, null, 50),
  ('travel_rule', 'ak', 'Alaska', '{"state":"AK","coggins_months":6,"cvi_days":30,"permit":true,"note":"The test must be within 180 days. An Alaska import permit is needed, and its number goes on the health certificate."}'::jsonb, 'Alaska Office of the State Veterinarian', 'https://dec.alaska.gov/eh/vet/import/horses', '2026-12-26', 10),
  ('travel_rule', 'co', 'Colorado', '{"state":"CO","coggins_months":12,"cvi_days":30,"permit":false,"note":"Foals under 6 months with a dam that tested negative don''t need a test. Colorado does not take the equine passport (EECVI)."}'::jsonb, 'Colorado Department of Agriculture', 'https://ag.colorado.gov/donkeys-horses-and-mules', '2026-12-26', 20),
  ('travel_rule', 'in', 'Indiana', '{"state":"IN","coggins_months":12,"cvi_days":30,"permit":false,"note":"Nursing foals with a dam that tested negative don''t need a test."}'::jsonb, 'Indiana Board of Animal Health', 'https://www.in.gov/boah/species-information/equinehorses/equine-entry-requirements/', '2026-12-26', 30),
  ('travel_rule', 'ne', 'Nebraska', '{"state":"NE","coggins_months":12,"cvi_days":30,"permit":false,"note":"Foals under 6 months with their dam don''t need a test."}'::jsonb, 'Nebraska Department of Agriculture', 'https://nda.nebraska.gov/animal/imports/equine', '2026-12-26', 40),
  ('travel_rule', 'ok', 'Oklahoma', '{"state":"OK","coggins_months":12,"cvi_days":30,"permit":false,"note":"Foals under 6 months with a dam that tested negative don''t need a test. This comes from a paperwork company, not the state, so check with the state."}'::jsonb, 'GlobalVetLink', 'https://www.globalvetlink.com/blog/oklahoma-equine-travel-requirements', '2026-12-26', 50),
  ('travel_rule', 'tx', 'Texas', '{"state":"TX","coggins_months":12,"cvi_days":30,"permit":false,"note":"Nursing foals under 8 months with a dam that tested negative don''t need a test. From a state with vesicular stomatitis, the certificate must be 14 days old or less."}'::jsonb, 'Texas Animal Health Commission', 'https://www.tahc.texas.gov/regs/pdf/MovementRequirements_Equine.pdf', '2026-12-26', 60),
  ('body_spot', 'poll', 'Poll', '{"x":76,"y":13}'::jsonb, null, null, null, 10),
  ('body_spot', 'face', 'Face', '{"x":88,"y":24}'::jsonb, null, null, null, 20),
  ('body_spot', 'neck', 'Neck', '{"x":69,"y":27}'::jsonb, null, null, null, 30),
  ('body_spot', 'withers', 'Withers', '{"x":57,"y":30}'::jsonb, null, null, null, 40),
  ('body_spot', 'shoulder', 'Shoulder', '{"x":63,"y":43}'::jsonb, null, null, null, 50),
  ('body_spot', 'back', 'Back', '{"x":45,"y":33}'::jsonb, null, null, null, 60),
  ('body_spot', 'ribs', 'Ribs', '{"x":48,"y":46}'::jsonb, null, null, null, 70),
  ('body_spot', 'belly', 'Belly', '{"x":46,"y":57}'::jsonb, null, null, null, 80),
  ('body_spot', 'loin', 'Loin', '{"x":34,"y":31}'::jsonb, null, null, null, 90),
  ('body_spot', 'croup', 'Croup', '{"x":24,"y":31}'::jsonb, null, null, null, 100),
  ('body_spot', 'hip', 'Hip', '{"x":26,"y":40}'::jsonb, null, null, null, 110),
  ('body_spot', 'stifle', 'Stifle', '{"x":30,"y":54}'::jsonb, null, null, null, 120),
  ('body_spot', 'hock', 'Hock', '{"x":20,"y":69}'::jsonb, null, null, null, 130),
  ('body_spot', 'hind_fetlock', 'Hind fetlock', '{"x":20,"y":84}'::jsonb, null, null, null, 140),
  ('body_spot', 'hind_hoof', 'Hind hoof', '{"x":22,"y":93}'::jsonb, null, null, null, 150),
  ('body_spot', 'forearm', 'Forearm', '{"x":62,"y":60}'::jsonb, null, null, null, 160),
  ('body_spot', 'knee', 'Knee', '{"x":62,"y":70}'::jsonb, null, null, null, 170),
  ('body_spot', 'front_fetlock', 'Front fetlock', '{"x":62,"y":85}'::jsonb, null, null, null, 180),
  ('body_spot', 'front_hoof', 'Front hoof', '{"x":64,"y":93}'::jsonb, null, null, null, 190)
on conflict (list, key) do nothing;
