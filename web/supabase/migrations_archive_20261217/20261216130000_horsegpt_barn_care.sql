-- HorseGPT: Barn and horse care (2026-12-16). Target: Supabase project "HorseGPT APP", schemas horsegpt and
-- horsegpt_lockbox, plus one private storage bucket ("care-files") and one scheduled job. Nothing here touches
-- fleet_ops, mail or public.
--
-- WHAT THIS ADDS (plain English)
--   * The 21 management areas (health, vaccines, farrier, feed, barn, breeding, training, money and the rest) as a
--     reference list, each with its own AI helper settings and the helper's starter questions.
--   * Barn teams: a barn is a farm or business page. The barn owner invites people with a role (manager, staff,
--     client owner, vet, farrier, trainer) by a one-time link that expires in 7 days. Each person gets switches:
--     sees health, sees money (off unless the owner turns it on), can edit, which horses. A horse owner can also
--     invite a vet or farrier to ONE horse only. A manager can be set to act for the owner.
--   * Care records for every area in one typed table (vet visits, shots, deworming, farrier, dental, therapy,
--     weight, injuries, breeding checks, Coggins and more), plus their own tables where the screens need them:
--     medication plans, feed plans and the feed board, stalls/pastures/arena and turnout groups, daily checklists,
--     feed and supply stock, tack and trailers, training and ride logs with coach comments, lessons and arena
--     bookings, my pros (vets, farriers ...), trips, expenses, client invoices, board billing, contracts, sales
--     leads, barn messages, hauling posts, disease outbreak alerts, staff time clock.
--   * ONE calendar for every horse and every area: repeating items (every N weeks, yearly, daily, series that end),
--     done / skip / move per date, "done" writes the care record and books the next one, reminders by app and email
--     (text stays off until Kinnon says yes), a subscription feed for Google/Apple Calendar, Today and Due-soon
--     lists, and a job every 5 minutes that marks reminders due and invoices overdue.
--   * Rider safety check-ins (live location) kept in the lockbox, readable only by the rider and the people they pick.
--   * area_helper_context(area, horse): a summary of what is on file, for the chat's area helpers.
--   * Who sees what: the horse owner sees everything; barn staff see barn horses by their switches; a client owner
--     sees only their own horses; a vet or farrier invited to one horse sees only that horse; nobody sees money
--     without the money switch; signed-out visitors see nothing; admins manage the area and helper lists but do
--     not read people's care records.
--   * Changes to existing objects: two extra read rules (animals: people with care access can read the horse;
--     profiles: barn members can read their barn's page), so team members can see names of private horses/barns.
--
-- UNDO (run as postgres; removes everything this file adds)
--   do $$ begin if exists (select 1 from pg_extension where extname = 'pg_cron') then
--     perform cron.unschedule(jobid) from cron.job where jobname = 'horsegpt-care-tick'; end if; end $$;
--   drop policy if exists horsegpt_care_files_select on storage.objects;
--   drop policy if exists horsegpt_care_files_insert on storage.objects;
--   drop policy if exists horsegpt_care_files_update on storage.objects;
--   drop policy if exists horsegpt_care_files_delete on storage.objects;
--   delete from storage.objects where bucket_id = 'care-files'; delete from storage.buckets where id = 'care-files';
--   drop policy if exists animals_select_care on horsegpt.animals;
--   drop policy if exists profiles_select_barn on horsegpt.profiles;
--   drop table if exists horsegpt_lockbox.safety_checkins cascade;
--   drop table if exists horsegpt.care_notifications, horsegpt.event_reminders, horsegpt.calendar_occurrences,
--     horsegpt.calendar_feeds, horsegpt.care_notification_prefs, horsegpt.care_helper_asks, horsegpt.invoice_lines,
--     horsegpt.client_invoices, horsegpt.board_plans, horsegpt.expense_splits, horsegpt.expenses,
--     horsegpt.client_contracts, horsegpt.sales_leads, horsegpt.barn_messages, horsegpt.haul_posts,
--     horsegpt.outbreak_alerts, horsegpt.video_comments, horsegpt.training_logs, horsegpt.bookings,
--     horsegpt.booking_slots, horsegpt.time_entries, horsegpt.checklist_ticks, horsegpt.checklists,
--     horsegpt.feed_ticks, horsegpt.feed_items, horsegpt.feed_plans, horsegpt.medication_plans,
--     horsegpt.provider_horses, horsegpt.trips, horsegpt.equipment, horsegpt.inventory_items,
--     horsegpt.turnout_groups, horsegpt.place_assignments, horsegpt.calendar_events, horsegpt.care_records,
--     horsegpt.providers, horsegpt.barn_places, horsegpt.horse_shares, horsegpt.barn_horses, horsegpt.care_invites,
--     horsegpt.barn_members, horsegpt.helper_rules, horsegpt.area_helpers, horsegpt.care_record_kinds,
--     horsegpt.management_areas cascade;
--   do $$ declare r record; begin
--     for r in select p.oid::regprocedure as f from pg_proc p
--       where p.pronamespace = 'horsegpt'::regnamespace and p.proname = any (array[
--         '_active','_barn_access','_horse_can','_event_can','_occurrences','_area_sens','care_file_can',
--         'barn_can','can_see_horse','can_edit_horse','event_can','animal_in_barn','keep_created_by','bump_version','guard_contract_signature','guard_haul_limit','check_client_on_team',
--         'check_assignees','check_barn_horse','check_rider_profile','check_place_barn','booking_no_overlap',
--         'my_barns','my_care_horses','barn_team','care_invite_create','care_invite_peek','care_invite_accept',
--         'barn_member_update','barn_member_remove','horse_share_revoke','care_record_add','care_record_patch',
--         'medication_plan_create','feed_change_create','calendar_range','care_today','care_due_soon',
--         'care_horse_status','areas_overview','calendar_complete','calendar_set_reminders','my_reminders',
--         'reminder_dismiss','care_tick','reminders_email_batch','reminders_mark_sent','calendar_feed_create',
--         'calendar_feed_revoke','calendar_feed_events','checklist_tick','checklist_all_done','checklist_progress',
--         'feed_board','feed_tick','inventory_low','clock_in','clock_out','hours_summary','book_slot',
--         'booking_cancel','training_summary','contract_sign','board_billing_run','invoice_send','invoice_mark_paid',
--         'money_report','breeding_report','care_report','my_client_horses','outbreak_alerts_near',
--         'helper_next_question','helper_answer','helper_skip','area_helper_context','safety_start','safety_ping',
--         'safety_done','safety_alert_now','safety_watching','barn_message_send']) loop
--       execute 'drop function if exists ' || r.f || ' cascade';
--     end loop; end $$;
--   drop function if exists horsegpt_lockbox.safety_tick() cascade;

-- ===========================================================================
-- 1. REFERENCE LISTS: the 21 areas, care record kinds, helper settings and questions
-- ===========================================================================
create table horsegpt.management_areas (
  code text primary key check (code ~ '^[a-z]{2,20}$'),
  name text not null check (char_length(btrim(name)) between 2 and 80),
  sort int not null unique,
  icon text not null check (char_length(icon) <= 30),
  color text not null check (color ~ '^#[0-9A-Fa-f]{6}$'),
  -- general: anyone with care access to the horse; health: needs the "sees health" switch; money: needs "sees money"
  sensitivity text not null default 'general' check (sensitivity in ('general', 'health', 'money')),
  what_it_covers text not null check (char_length(what_it_covers) <= 600),
  calendar_items text[] not null default '{}',
  active boolean not null default true
);

-- Every kind of care record, and which area it belongs to (care_records.kind must match its area).
create table horsegpt.care_record_kinds (
  kind text primary key check (kind ~ '^[a-z_]{2,30}$'),
  area_code text not null references horsegpt.management_areas (code) on update cascade,
  name text not null check (char_length(btrim(name)) between 2 and 60),
  unique (kind, area_code)
);
create index care_record_kinds_area_idx on horsegpt.care_record_kinds (area_code);

-- One AI helper per area (21 rows). The chat agent reads prompt_key / prompt_text.
create table horsegpt.area_helpers (
  area_code text primary key references horsegpt.management_areas (code) on update cascade on delete cascade,
  helper_name text not null check (char_length(btrim(helper_name)) between 2 and 60),
  prompt_key text not null unique check (prompt_key ~ '^[a-z0-9_.]{2,60}$'),
  prompt_text text not null check (char_length(prompt_text) <= 6000),
  sample_question text check (sample_question is null or char_length(sample_question) <= 300),
  version int not null default 1 check (version >= 1),
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

-- The questions each helper may ask. Texts use the labelled sample names (Dash, Rio, Lacey, Cedar Draw);
-- the chat swaps in the real horse and barn. ask_when is left for the chat to fill (null = the helper decides).
create table horsegpt.helper_rules (
  id uuid primary key default gen_random_uuid(),
  area_code text not null references horsegpt.management_areas (code) on update cascade on delete cascade,
  question_key text not null unique check (question_key ~ '^[a-z0-9_.]{2,60}$'),
  question_text text not null check (char_length(btrim(question_text)) between 2 and 300),
  chips jsonb not null default '[]'::jsonb check (jsonb_typeof(chips) = 'array'),
  ask_when text check (ask_when is null or char_length(ask_when) <= 500),
  sort int not null default 100,
  version int not null default 1,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);
create index helper_rules_area_idx on horsegpt.helper_rules (area_code, sort);

insert into horsegpt.management_areas (code, name, sort, icon, color, sensitivity, what_it_covers, calendar_items) values
('horses', 'Horse profiles', 1, 'horse', '#0B6E66', 'general', 'One page per horse: call name and registered name, breed, color, year, sex, markings, photos and videos, microchip, where the horse lives, and who owns it.', array['Birthdays (foaling dates)', 'Photo and video reminders (for example, a new sale photo every spring)']::text[]),
('health', 'Health and vet records', 2, 'health', '#B4412F', 'health', 'Vet visits, illness and injury logs, lameness checks, medications and how long to give them, X-rays and images, therapy (chiro, massage, laser), weight and body condition, and outbreak alerts near you.', array['Vet visits and rechecks', 'Each medication dose until the last day', 'Stall rest and hand-walk days', 'Therapy sessions', 'Weigh-in or body score checks']::text[]),
('vaccines', 'Vaccines and deworming', 3, 'syringe', '#6A4C93', 'health', 'Shot records with dates, products and lot numbers, when the next one is due, deworming and fecal egg counts, and a reminder before each due date.', array['Each vaccine due date (West Nile, rabies, flu/rhino, tetanus, strangles and others the vet gives)', 'Deworming days', 'Fecal egg count sample days']::text[]),
('farrier', 'Farrier and hoof care', 4, 'shoe', '#5B6770', 'health', 'Shoeing and trim schedule, what was done each visit (reset, new shoes, pads), hoof notes and photos, and the farrier''s contact and bill.', array['Farrier visits', 'Next trim or reset (every few weeks, your choice)', 'Lost-shoe follow-ups']::text[]),
('dental', 'Dental', 5, 'tooth', '#3D7A8A', 'health', 'Floats and dental exams, who did them, what they found, and when the next one is due.', array['Dental exam or float due']::text[]),
('feed', 'Feed and supplements', 6, 'bucket', '#8A6415', 'general', 'What each horse eats at each feeding (hay, grain, supplements, amounts), feed changes over several days, the feed room stock, and when to reorder.', array['Feed change steps (day 1 to day 10, your plan)', 'Reorder hay, grain or supplements', 'Supplement start and stop dates']::text[]),
('barn', 'Barn, stalls and daily care', 7, 'barn', '#6B5B3E', 'general', 'Stall and pasture assignments, turnout groups, the daily care checklist (feed, water, stalls, blankets), the arena schedule, tack, and barn upkeep.', array['Daily chores (morning and evening)', 'Turnout groups by day', 'Arena bookings', 'Barn upkeep (fly system, water heaters, fence checks)']::text[]),
('breeding', 'Breeding and foaling', 8, 'foal', '#A0466E', 'health', 'Mare cycles and breeding dates, stallion bookings and semen orders, pregnancy checks, due dates, foaling records, and foal care (first shots, registration).', array['Breeding dates', 'Pregnancy checks (14, 30, 60 days, or your vet''s plan)', 'Pre-foaling vaccines', 'Foaling due date', 'Foal checks and first shots']::text[]),
('pedigree', 'Pedigree and bloodlines', 9, 'tree', '#2F6B4F', 'general', 'Sire and dam lines for each horse, a family tree, bloodline notes, and finding the right horse by name.', array['Nothing on its own (registration deadlines go under Documents)']::text[]),
('training', 'Training and riding logs', 10, 'stopwatch', '#1F5F8B', 'general', 'Rides and workouts (what you did, how long, how it went), GPS trail rides, run times at home, patterns and drills, wearables, rider safety check-ins, and videos for your coach.', array['Riding plan by day (for example: Mon slow work, Wed pattern, Fri rest)', 'Rest days', 'Lessons and clinics']::text[]),
('lessons', 'Lessons and appointments', 11, 'clock', '#4E6A2E', 'general', 'Booking lessons, clinics and training rides, arena time, and visits from vets, farriers and other pros, with reminders to everyone involved.', array['Lessons and clinics', 'Appointments with vets, farriers, dentists, chiropractors', 'Arena times']::text[]),
('entries', 'Competition entries and show days', 12, 'flag', '#C25B12', 'general', 'Finding events, entering online, nominations for futurities and incentives, stall and RV spots, rulebooks and medication rules, and a show-day plan worked back from your run time.', array['Entry closing dates', 'Event days and your run or draw times', 'Nomination and futurity payment deadlines', 'Stall and RV check-in']::text[]),
('results', 'Results, earnings and standings', 13, 'ribbon', '#9A7B1C', 'general', 'Run times and placings for each horse and rider, money won, points and standings, and live results from the show.', array['Results posted (follow-up after each event)', 'Standings cut-off dates']::text[]),
('travel', 'Travel and hauling', 14, 'trailer', '#3E5C76', 'general', 'Coggins and health papers for each trip, a packing and hauling checklist, trailer upkeep, finding a hauler with room, overnight stops and stalls on the road, and roadside help.', array['Trips (leave and return)', 'Coggins expiry dates', 'Health certificate (CVI) dates before crossing state lines', 'Trailer service (tires, brakes, floor)']::text[]),
('staff', 'Staff and tasks', 15, 'clipboard', '#55606E', 'general', 'Who does what and when: chore lists, task assignments, staff schedules and hours, who can see or change what, and barn messages.', array['Staff shifts', 'Assigned chores with due times', 'Days off']::text[]),
('clients', 'Boarders and clients', 16, 'users', '#2E6F73', 'general', 'Boarder and client horse owners, their horses, contracts and waivers, an owner view where they see their horse''s updates, and messages to them.', array['Contract renewals', 'Owner update days (for example, a photo and note every Friday)', 'Client visits']::text[]),
('money', 'Money: expenses, invoices and billing', 17, 'dollar', '#2D6A2E', 'money', 'Expenses per horse (vet, farrier, feed, entries, fuel), invoices to owners and clients, monthly board billing, online payments, overdue reminders, reports, and a link to QuickBooks or Xero.', array['Invoice due dates', 'Monthly board billing day', 'Overdue reminders', 'Bills to pay (feed store, vet, farrier)']::text[]),
('sales', 'Sales and marketplace', 18, 'tag', '#7A4E2D', 'general', 'Listing horses for sale or lease, sale photos and videos, buyer questions and leads, auctions and sale catalogs, and trailers, tack or property for sale.', array['Buyer visits and test rides', 'Pre-purchase exams', 'Auction and sale dates', 'Listing renewals']::text[]),
('documents', 'Documents and registrations', 19, 'doc', '#4A5553', 'general', 'Registration papers, transfers, Coggins and health papers, membership cards, insurance papers, contracts, bills of sale, and any photo of a paper you want to keep and find again.', array['Membership renewals (NBHA, WPRA, AQHA and others)', 'Registration and transfer deadlines', 'Document expiry dates']::text[]),
('providers', 'Vets, farriers and other pros', 20, 'phone', '#5E4B8B', 'general', 'Your own list of vets, farriers, dentists, trainers, haulers and feed stores, with phone numbers, who serves which horse, and finding someone new near you.', array['Their visits show up under each area']::text[]),
('calendar', 'Calendar and reminders (all areas)', 21, 'calendar', '#0B6E66', 'general', 'One shared calendar for every horse and every area, a due-soon list, reminders by app, text or email, and sharing with your barn team, owners and family.', array['Everything from the other areas, filtered by horse and area']::text[]);

insert into horsegpt.area_helpers (area_code, helper_name, prompt_key, prompt_text, sample_question) values
('horses', 'Horse profile helper', 'helper.horses', 'You are the Horse profile helper for the Horse profiles area. This area covers: One page per horse: call name and registered name, breed, color, year, sex, markings, photos and videos, microchip, where the horse lives, and who owns it. Each area has its own helper inside the same chat. A helper looks at what is on file, asks one short question at a time with big tap answers (and a box to type), offers to put the answer on the shared calendar, and never needs an answer: every question can be skipped.', 'What do you call ACRES OF DOCSANNA around the barn?'),
('health', 'Health helper', 'helper.health', 'You are the Health helper for the Health and vet records area. This area covers: Vet visits, illness and injury logs, lameness checks, medications and how long to give them, X-rays and images, therapy (chiro, massage, laser), weight and body condition, and outbreak alerts near you. Each area has its own helper inside the same chat. A helper looks at what is on file, asks one short question at a time with big tap answers (and a box to type), offers to put the answer on the shared calendar, and never needs an answer: every question can be skipped.', 'Is Dash on any medication right now?'),
('vaccines', 'Vaccine and deworming helper', 'helper.vaccines', 'You are the Vaccine and deworming helper for the Vaccines and deworming area. This area covers: Shot records with dates, products and lot numbers, when the next one is due, deworming and fecal egg counts, and a reminder before each due date. Each area has its own helper inside the same chat. A helper looks at what is on file, asks one short question at a time with big tap answers (and a box to type), offers to put the answer on the shared calendar, and never needs an answer: every question can be skipped.', 'When was Dash''s last West Nile shot?'),
('farrier', 'Farrier helper', 'helper.farrier', 'You are the Farrier helper for the Farrier and hoof care area. This area covers: Shoeing and trim schedule, what was done each visit (reset, new shoes, pads), hoof notes and photos, and the farrier''s contact and bill. Each area has its own helper inside the same chat. A helper looks at what is on file, asks one short question at a time with big tap answers (and a box to type), offers to put the answer on the shared calendar, and never needs an answer: every question can be skipped.', 'How many weeks between Dash''s resets?'),
('dental', 'Dental helper', 'helper.dental', 'You are the Dental helper for the Dental area. This area covers: Floats and dental exams, who did them, what they found, and when the next one is due. Each area has its own helper inside the same chat. A helper looks at what is on file, asks one short question at a time with big tap answers (and a box to type), offers to put the answer on the shared calendar, and never needs an answer: every question can be skipped.', 'When were Dash''s teeth last floated?'),
('feed', 'Feed helper', 'helper.feed', 'You are the Feed helper for the Feed and supplements area. This area covers: What each horse eats at each feeding (hay, grain, supplements, amounts), feed changes over several days, the feed room stock, and when to reorder. Each area has its own helper inside the same chat. A helper looks at what is on file, asks one short question at a time with big tap answers (and a box to type), offers to put the answer on the shared calendar, and never needs an answer: every question can be skipped.', 'Is Blue eating all of the new hay?'),
('barn', 'Barn helper', 'helper.barn', 'You are the Barn helper for the Barn, stalls and daily care area. This area covers: Stall and pasture assignments, turnout groups, the daily care checklist (feed, water, stalls, blankets), the arena schedule, tack, and barn upkeep. Each area has its own helper inside the same chat. A helper looks at what is on file, asks one short question at a time with big tap answers (and a box to type), offers to put the answer on the shared calendar, and never needs an answer: every question can be skipped.', 'It''s going down to 25 tonight. Blankets on for anyone?'),
('breeding', 'Breeding helper', 'helper.breeding', 'You are the Breeding helper for the Breeding and foaling area. This area covers: Mare cycles and breeding dates, stallion bookings and semen orders, pregnancy checks, due dates, foaling records, and foal care (first shots, registration). Each area has its own helper inside the same chat. A helper looks at what is on file, asks one short question at a time with big tap answers (and a box to type), offers to put the answer on the shared calendar, and never needs an answer: every question can be skipped.', 'Lacey is about 60 days out. Want foal-watch reminders?'),
('pedigree', 'Pedigree helper', 'helper.pedigree', 'You are the Pedigree helper for the Pedigree and bloodlines area. This area covers: Sire and dam lines for each horse, a family tree, bloodline notes, and finding the right horse by name. Each area has its own helper inside the same chat. A helper looks at what is on file, asks one short question at a time with big tap answers (and a box to type), offers to put the answer on the shared calendar, and never needs an answer: every question can be skipped.', 'Is this the right horse: ACRES OF DOCSANNA, sorrel, foaled 2010?'),
('training', 'Training helper', 'helper.training', 'You are the Training helper for the Training and riding logs area. This area covers: Rides and workouts (what you did, how long, how it went), GPS trail rides, run times at home, patterns and drills, wearables, rider safety check-ins, and videos for your coach. Each area has its own helper inside the same chat. A helper looks at what is on file, asks one short question at a time with big tap answers (and a box to type), offers to put the answer on the shared calendar, and never needs an answer: every question can be skipped.', 'What did you work on with Pepper today?'),
('lessons', 'Lessons helper', 'helper.lessons', 'You are the Lessons helper for the Lessons and appointments area. This area covers: Booking lessons, clinics and training rides, arena time, and visits from vets, farriers and other pros, with reminders to everyone involved. Each area has its own helper inside the same chat. A helper looks at what is on file, asks one short question at a time with big tap answers (and a box to type), offers to put the answer on the shared calendar, and never needs an answer: every question can be skipped.', 'Who is coming out this week: vet, farrier, chiropractor?'),
('entries', 'Entries helper', 'helper.entries', 'You are the Entries helper for the Competition entries and show days area. This area covers: Finding events, entering online, nominations for futurities and incentives, stall and RV spots, rulebooks and medication rules, and a show-day plan worked back from your run time. Each area has its own helper inside the same chat. A helper looks at what is on file, asks one short question at a time with big tap answers (and a box to type), offers to put the answer on the shared calendar, and never needs an answer: every question can be skipped.', 'Entries for the Jan 9 race close Wednesday. Enter Pepper?'),
('results', 'Results helper', 'helper.results', 'You are the Results helper for the Results, earnings and standings area. This area covers: Run times and placings for each horse and rider, money won, points and standings, and live results from the show. Each area has its own helper inside the same chat. A helper looks at what is on file, asks one short question at a time with big tap answers (and a box to type), offers to put the answer on the shared calendar, and never needs an answer: every question can be skipped.', 'How did Pepper run this weekend? Time and placing?'),
('travel', 'Travel helper', 'helper.travel', 'You are the Travel helper for the Travel and hauling area. This area covers: Coggins and health papers for each trip, a packing and hauling checklist, trailer upkeep, finding a hauler with room, overnight stops and stalls on the road, and roadside help. Each area has its own helper inside the same chat. A helper looks at what is on file, asks one short question at a time with big tap answers (and a box to type), offers to put the answer on the shared calendar, and never needs an answer: every question can be skipped.', 'Dash''s Coggins expires in 12 days. Book the vet?'),
('staff', 'Barn team helper', 'helper.staff', 'You are the Barn team helper for the Staff and tasks area. This area covers: Who does what and when: chore lists, task assignments, staff schedules and hours, who can see or change what, and barn messages. Each area has its own helper inside the same chat. A helper looks at what is on file, asks one short question at a time with big tap answers (and a box to type), offers to put the answer on the shared calendar, and never needs an answer: every question can be skipped.', 'Who feeds on weekends?'),
('clients', 'Client helper', 'helper.clients', 'You are the Client helper for the Boarders and clients area. This area covers: Boarder and client horse owners, their horses, contracts and waivers, an owner view where they see their horse''s updates, and messages to them. Each area has its own helper inside the same chat. A helper looks at what is on file, asks one short question at a time with big tap answers (and a box to type), offers to put the answer on the shared calendar, and never needs an answer: every question can be skipped.', 'Should I send Tuff''s owner a photo and an update on Fridays?'),
('money', 'Money helper', 'helper.money', 'You are the Money helper for the Money: expenses, invoices and billing area. This area covers: Expenses per horse (vet, farrier, feed, entries, fuel), invoices to owners and clients, monthly board billing, online payments, overdue reminders, reports, and a link to QuickBooks or Xero. Each area has its own helper inside the same chat. A helper looks at what is on file, asks one short question at a time with big tap answers (and a box to type), offers to put the answer on the shared calendar, and never needs an answer: every question can be skipped.', 'Tuff''s December board is 12 days overdue. Send a reminder?'),
('sales', 'Sales helper', 'helper.sales', 'You are the Sales helper for the Sales and marketplace area. This area covers: Listing horses for sale or lease, sale photos and videos, buyer questions and leads, auctions and sale catalogs, and trailers, tack or property for sale. Each area has its own helper inside the same chat. A helper looks at what is on file, asks one short question at a time with big tap answers (and a box to type), offers to put the answer on the shared calendar, and never needs an answer: every question can be skipped.', 'Want me to write a sale ad for Blue from his record?'),
('documents', 'Documents helper', 'helper.documents', 'You are the Documents helper for the Documents and registrations area. This area covers: Registration papers, transfers, Coggins and health papers, membership cards, insurance papers, contracts, bills of sale, and any photo of a paper you want to keep and find again. Each area has its own helper inside the same chat. A helper looks at what is on file, asks one short question at a time with big tap answers (and a box to type), offers to put the answer on the shared calendar, and never needs an answer: every question can be skipped.', 'Can you snap a photo of Dash''s registration papers?'),
('providers', 'Contacts helper', 'helper.providers', 'You are the Contacts helper for the Vets, farriers and other pros area. This area covers: Your own list of vets, farriers, dentists, trainers, haulers and feed stores, with phone numbers, who serves which horse, and finding someone new near you. Each area has its own helper inside the same chat. A helper looks at what is on file, asks one short question at a time with big tap answers (and a box to type), offers to put the answer on the shared calendar, and never needs an answer: every question can be skipped.', 'Who do you call for an emergency after hours?'),
('calendar', 'Calendar helper', 'helper.calendar', 'You are the Calendar helper for the Calendar and reminders (all areas) area. This area covers: One shared calendar for every horse and every area, a due-soon list, reminders by app, text or email, and sharing with your barn team, owners and family. Each area has its own helper inside the same chat. A helper looks at what is on file, asks one short question at a time with big tap answers (and a box to type), offers to put the answer on the shared calendar, and never needs an answer: every question can be skipped.', 'How early do you want reminders: the day before, a week before, or both?');

insert into horsegpt.helper_rules (area_code, question_key, question_text, sort) values
('horses', 'horses.q01', 'What do you call ACRES OF DOCSANNA around the barn?', 1),
('horses', 'horses.q02', 'Is Dash a mare, a gelding or a stallion?', 2),
('horses', 'horses.q03', 'Where does Dash live right now: at Cedar Draw, with a trainer, or somewhere else?', 3),
('horses', 'horses.q04', 'Who owns Dash? Just you, or a partner or client too?', 4),
('horses', 'horses.q05', 'Want to add a photo of Dash? A side view works best.', 5),
('horses', 'horses.q06', 'Does Dash have a microchip number you want to keep on file?', 6),
('horses', 'horses.q07', 'What does Dash do: barrels, breakaway, ranch riding, retired, something else?', 7),
('health', 'health.q01', 'Who is Dash''s regular vet?', 1),
('health', 'health.q02', 'Is Dash on any medication right now?', 2),
('health', 'health.q03', 'How many more days of stall rest did the vet say for Rio?', 3),
('health', 'health.q04', 'Want a reminder for Rio''s evening dose?', 4),
('health', 'health.q05', 'Any allergies or bad reactions I should keep on Dash''s record?', 5),
('health', 'health.q06', 'When did the vet last see Dash, and what for?', 6),
('health', 'health.q07', 'Want me to add the vet''s recheck to the calendar?', 7),
('health', 'health.q08', 'Can you snap a photo of the vet''s notes? I''ll file it under Dash.', 8),
('vaccines', 'vaccines.q01', 'When was Dash''s last West Nile shot?', 1),
('vaccines', 'vaccines.q02', 'Want a reminder 2 weeks before it''s due?', 2),
('vaccines', 'vaccines.q03', 'Does your vet give the spring shots, or do you give some yourself?', 3),
('vaccines', 'vaccines.q04', 'Do you deworm on a schedule, or after a fecal egg count?', 4),
('vaccines', 'vaccines.q05', 'When was the last fecal egg count for the barn?', 5),
('vaccines', 'vaccines.q06', 'Should I put all six horses on the same spring vaccine day?', 6),
('vaccines', 'vaccines.q07', 'Can you take a photo of the vaccine record? I''ll read the dates in for you.', 7),
('farrier', 'farrier.q01', 'How many weeks between Dash''s resets?', 1),
('farrier', 'farrier.q02', 'Is Dash shod all the way around, fronts only, or barefoot?', 2),
('farrier', 'farrier.q03', 'Who is your farrier, and how do they like to be booked: text or call?', 3),
('farrier', 'farrier.q04', 'Want me to text the farrier the list for today''s visit?', 4),
('farrier', 'farrier.q05', 'Did Rio keep both front shoes after this weekend?', 5),
('farrier', 'farrier.q06', 'Any hoof notes from today: pads, a crack, a sore spot?', 6),
('dental', 'dental.q01', 'When were Dash''s teeth last floated?', 1),
('dental', 'dental.q02', 'Who does your dental work: your vet or an equine dentist?', 2),
('dental', 'dental.q03', 'Is anyone dropping feed or slow to eat?', 3),
('dental', 'dental.q04', 'Want a yearly reminder for dental checks on all horses?', 4),
('dental', 'dental.q05', 'Any notes from the last float, like a wolf tooth or a sharp point?', 5),
('feed', 'feed.q01', 'What does Dash get in the morning: hay, grain, supplements?', 1),
('feed', 'feed.q02', 'How much hay does each horse get, roughly?', 2),
('feed', 'feed.q03', 'Is Blue eating all of the new hay?', 3),
('feed', 'feed.q04', 'Want me to write out a 10-day switch for the new feed?', 4),
('feed', 'feed.q05', 'How many bags of grain are left in the feed room?', 5),
('feed', 'feed.q06', 'Want a reminder when you''re down to a week of hay?', 6),
('feed', 'feed.q07', 'Any horse that needs soaked hay or no sugar?', 7),
('barn', 'barn.q01', 'How many stalls and pastures does Cedar Draw have?', 1),
('barn', 'barn.q02', 'Who turns out with who?', 2),
('barn', 'barn.q03', 'It''s going down to 25 tonight. Blankets on for anyone?', 3),
('barn', 'barn.q04', 'Who checks water in the evening?', 4),
('barn', 'barn.q05', 'Want a daily checklist for morning and night chores?', 5),
('barn', 'barn.q06', 'Is the arena drag on a set day?', 6),
('breeding', 'breeding.q01', 'Which mares are you breeding this year?', 1),
('breeding', 'breeding.q02', 'Who is Lacey bred to, and on what date?', 2),
('breeding', 'breeding.q03', 'Was it live cover, fresh or frozen semen?', 3),
('breeding', 'breeding.q04', 'When is Lacey''s next pregnancy check?', 4),
('breeding', 'breeding.q05', 'Lacey is about 60 days out. Want foal-watch reminders?', 5),
('breeding', 'breeding.q06', 'Do you register foals with AQHA, APHA or someone else?', 6),
('pedigree', 'pedigree.q01', 'Is this the right horse: ACRES OF DOCSANNA, sorrel, foaled 2010?', 1),
('pedigree', 'pedigree.q02', 'Want to see Dash''s pedigree back three generations?', 2),
('pedigree', 'pedigree.q03', 'Which bloodlines are you breeding for?', 3),
('pedigree', 'pedigree.q04', 'Should I keep an eye out for horses with Doc Bar or Peppy San lines for sale?', 4),
('pedigree', 'pedigree.q05', 'Want a pedigree page you can share with a buyer?', 5),
('training', 'training.q01', 'What did you work on with Pepper today?', 1),
('training', 'training.q02', 'How did Rio feel on the left lead?', 2),
('training', 'training.q03', 'Want a weekly plan for Pepper before the Jan 9 race?', 3),
('training', 'training.q04', 'Do you want to log a time from today''s practice run?', 4),
('training', 'training.q05', 'Can you upload today''s run video for your trainer?', 5),
('training', 'training.q06', 'Want a check-in text if you''re not back from a trail ride by a set time?', 6),
('lessons', 'lessons.q01', 'Do you give lessons, take lessons, or both?', 1),
('lessons', 'lessons.q02', 'Which days and times are open for lessons this week?', 2),
('lessons', 'lessons.q03', 'Want me to send a reminder the day before each lesson?', 3),
('lessons', 'lessons.q04', 'Should lesson riders be able to pick a time themselves?', 4),
('lessons', 'lessons.q05', 'Who is coming out this week: vet, farrier, chiropractor?', 5),
('entries', 'entries.q01', 'Which events are you looking at for January?', 1),
('entries', 'entries.q02', 'Entries for the Jan 9 race close Wednesday. Enter Pepper?', 2),
('entries', 'entries.q03', 'Which division: 1D, 2D, 3D or 4D?', 3),
('entries', 'entries.q04', 'Need a stall or an RV spot?', 4),
('entries', 'entries.q05', 'Is Pepper nominated for any futurity or incentive?', 5),
('entries', 'entries.q06', 'Want a show-day plan from your run time: feed, tack up, warm up?', 6),
('results', 'results.q01', 'How did Pepper run this weekend? Time and placing?', 1),
('results', 'results.q02', 'Did you win money? I''ll add it to Pepper''s total.', 2),
('results', 'results.q03', 'Want me to pull your results from the event''s results page?', 3),
('results', 'results.q04', 'Which standings do you care about: NBHA district, WPRA, a local series?', 4),
('results', 'results.q05', 'Want a heads-up when results are posted?', 5),
('travel', 'travel.q01', 'Dash''s Coggins expires in 12 days. Book the vet?', 1),
('travel', 'travel.q02', 'Is the Jan 9 race in Texas or out of state?', 2),
('travel', 'travel.q03', 'Do you need a health certificate for this trip?', 3),
('travel', 'travel.q04', 'Want my packing list for a 2-night haul?', 4),
('travel', 'travel.q05', 'When were the trailer tires and floor last checked?', 5),
('travel', 'travel.q06', 'Want me to find an overnight stop with stalls on the way?', 6),
('staff', 'staff.q01', 'Who helps at the barn, and what does each person do?', 1),
('staff', 'staff.q02', 'Who feeds on weekends?', 2),
('staff', 'staff.q03', 'Want to send today''s task list to the barn team?', 3),
('staff', 'staff.q04', 'Should helpers see horse health notes, or just chores?', 4),
('staff', 'staff.q05', 'Want a weekly hours summary for each helper?', 5),
('clients', 'clients.q01', 'Do you board or train horses for other people?', 1),
('clients', 'clients.q02', 'Who owns Tuff, and who pays his bills?', 2),
('clients', 'clients.q03', 'Want owners to see their horse''s vet and farrier visits?', 3),
('clients', 'clients.q04', 'Should I send Tuff''s owner a photo and an update on Fridays?', 4),
('clients', 'clients.q05', 'Does each boarder have a signed boarding contract on file?', 5),
('money', 'money.q01', 'Want to split today''s farrier bill between Dash and Rio?', 1),
('money', 'money.q02', 'Tuff''s December board is 12 days overdue. Send a reminder?', 2),
('money', 'money.q03', 'Which day of the month do you bill board?', 3),
('money', 'money.q04', 'Should I add today''s vet charge to the owner''s next invoice?', 4),
('money', 'money.q05', 'Do you use QuickBooks, Xero or neither?', 5),
('money', 'money.q06', 'Want a monthly cost-per-horse report?', 6),
('sales', 'sales.q01', 'Are any horses for sale or lease right now?', 1),
('sales', 'sales.q02', 'Want me to write a sale ad for Blue from his record?', 2),
('sales', 'sales.q03', 'Which price should I show, or ''call for price''?', 3),
('sales', 'sales.q04', 'A buyer asked about Blue''s vet records. Share them?', 4),
('sales', 'sales.q05', 'Want a reminder to take new sale photos when his winter coat is out?', 5),
('documents', 'documents.q01', 'Can you snap a photo of Dash''s registration papers?', 1),
('documents', 'documents.q02', 'Has Dash been transferred into your name?', 2),
('documents', 'documents.q03', 'Which memberships do you need to renew this year?', 3),
('documents', 'documents.q04', 'Want a reminder 30 days before each membership runs out?', 4),
('documents', 'documents.q05', 'Do you have insurance on any horse? I can keep the papers here.', 5),
('providers', 'providers.q01', 'Who do you call for an emergency after hours?', 1),
('providers', 'providers.q02', 'Is the same farrier used for every horse?', 2),
('providers', 'providers.q03', 'Want me to find an equine dentist near Weatherford?', 3),
('providers', 'providers.q04', 'Which feed store do you buy from?', 4),
('providers', 'providers.q05', 'Want to save your hauler''s number?', 5),
('calendar', 'calendar.q01', 'How early do you want reminders: the day before, a week before, or both?', 1),
('calendar', 'calendar.q02', 'Text, email or app notifications?', 2),
('calendar', 'calendar.q03', 'Who else should see the barn calendar?', 3),
('calendar', 'calendar.q04', 'Want your Google or Apple calendar to show these too?', 4),
('calendar', 'calendar.q05', 'Want a short list of what''s due every morning?', 5);

insert into horsegpt.care_record_kinds (kind, area_code, name) values
('profile_note', 'horses', 'Profile note'), ('photo', 'horses', 'Photo or video'), ('microchip', 'horses', 'Microchip'),
('vet_visit', 'health', 'Vet visit'), ('illness', 'health', 'Illness'), ('injury', 'health', 'Injury'),
('lameness_check', 'health', 'Lameness check'), ('medication_dose', 'health', 'Medication dose'),
('therapy', 'health', 'Therapy (chiro, massage, PEMF, laser)'), ('weight', 'health', 'Weight'),
('body_condition', 'health', 'Body condition score'), ('measurement', 'health', 'Measurement'),
('xray', 'health', 'X-ray or image'), ('digital_pulse', 'health', 'Digital pulse check'),
('stall_rest', 'health', 'Stall rest or hand-walk'), ('allergy', 'health', 'Allergy or reaction'),
('vaccine', 'vaccines', 'Vaccine'), ('deworm', 'vaccines', 'Deworming'), ('fecal_count', 'vaccines', 'Fecal egg count'),
('farrier', 'farrier', 'Farrier visit'), ('lost_shoe', 'farrier', 'Lost shoe'), ('hoof_photo', 'farrier', 'Hoof photo'),
('saddle_fit', 'farrier', 'Saddle-fit photo'),
('dental', 'dental', 'Dental exam or float'),
('feed_change', 'feed', 'Feed change step'), ('supplement_change', 'feed', 'Supplement start or stop'),
('feed_note', 'feed', 'Feed note'),
('blanket', 'barn', 'Blanket on or off'), ('turnout_note', 'barn', 'Turnout note'), ('daily_care_note', 'barn', 'Daily care note'),
('heat_cycle', 'breeding', 'Heat cycle'), ('breeding', 'breeding', 'Breeding'), ('ultrasound', 'breeding', 'Ultrasound'),
('pregnancy_check', 'breeding', 'Pregnancy check'), ('foaling', 'breeding', 'Foaling'), ('foal_check', 'breeding', 'Foal check'),
('foal_registration', 'breeding', 'Foal registration'), ('stallion_booking', 'breeding', 'Stallion booking'),
('collection', 'breeding', 'Semen collection'), ('semen_shipment', 'breeding', 'Semen shipment'),
('semen_order', 'breeding', 'Semen order'),
('bloodline_note', 'pedigree', 'Bloodline note'),
('training_note', 'training', 'Training note'),
('lesson_note', 'lessons', 'Lesson or appointment note'),
('entry', 'entries', 'Entry'), ('result', 'results', 'Result'),
('coggins', 'travel', 'Coggins test'), ('health_certificate', 'travel', 'Health certificate (CVI)'),
('trip_note', 'travel', 'Trip note'),
('staff_note', 'staff', 'Staff note'),
('owner_update', 'clients', 'Owner update (photo and note)'),
('sale_ad', 'sales', 'Sale ad'), ('buyer_visit', 'sales', 'Buyer visit or test ride'),
('pre_purchase_exam', 'sales', 'Pre-purchase exam'),
('document', 'documents', 'Document'),
('provider_note', 'providers', 'Note about a pro');

-- ===========================================================================
-- 2. BARNS: team members, invites, which horses are in a barn, per-horse shares
--    A barn is a horsegpt.profiles row of kind farm or business; its owner_id is the barn owner.
-- ===========================================================================
create table horsegpt.barn_members (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('manager', 'staff', 'client', 'vet', 'farrier', 'trainer')),
  can_see_health boolean not null default true,
  can_see_money boolean not null default false,   -- PRD pick: owner only until the owner turns it on
  can_edit boolean not null default false,
  all_horses boolean not null default true,       -- false: only horse_ids (vets/farriers per horse)
  horse_ids uuid[] not null default '{}' check (cardinality(horse_ids) <= 500),
  acts_for_owner boolean not null default false,  -- delegated access (BARN-21); only the barn owner sets it
  invited_by uuid references auth.users (id) on delete set null,
  invited_at timestamptz not null default now(),
  accepted_at timestamptz,
  removed_at timestamptz,
  unique (barn_id, user_id)
);
create index barn_members_user_idx on horsegpt.barn_members (user_id);
create index barn_members_invited_by_idx on horsegpt.barn_members (invited_by);

-- One-time invite links (7 days). Either a barn invite (barn_id) or a one-horse invite (animal_id).
-- Only a hash of the invitee's email is kept; the link works only for that email.
create table horsegpt.care_invites (
  id uuid primary key default gen_random_uuid(),
  code text not null unique
    default translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/=', '-_')
    check (code ~ '^[A-Za-z0-9_-]{16,40}$'),
  barn_id uuid references horsegpt.profiles (id) on delete cascade,
  animal_id uuid references horsegpt.animals (id) on delete cascade,
  role text not null check (role in ('manager', 'staff', 'client', 'vet', 'farrier', 'trainer', 'family', 'other')),
  can_see_health boolean not null default true,
  can_see_money boolean not null default false,
  can_edit boolean not null default false,
  all_horses boolean not null default true,
  horse_ids uuid[] not null default '{}' check (cardinality(horse_ids) <= 500),
  label text check (label is null or char_length(label) <= 80),
  invitee_email_hash text not null check (invitee_email_hash ~ '^[0-9a-f]{64}$'),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  used_by uuid references auth.users (id) on delete set null,
  used_at timestamptz,
  revoked_at timestamptz,
  constraint care_invites_one_target check ((barn_id is null) <> (animal_id is null)),
  constraint care_invites_barn_roles check (barn_id is null or role in ('manager', 'staff', 'client', 'vet', 'farrier', 'trainer'))
);
create index care_invites_barn_idx on horsegpt.care_invites (barn_id);
create index care_invites_animal_idx on horsegpt.care_invites (animal_id);
create index care_invites_created_by_idx on horsegpt.care_invites (created_by, created_at desc);
create index care_invites_used_by_idx on horsegpt.care_invites (used_by);

-- Which horses live at (or are cared for by) a barn. A horse whose animals.farm_id is the barn counts too.
-- client_user_id / billpayer_user_id: the client owner who sees this horse, and who pays its bills.
create table horsegpt.barn_horses (
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  client_user_id uuid references auth.users (id) on delete set null,
  billpayer_user_id uuid references auth.users (id) on delete set null,
  added_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  started_on date not null default current_date,
  ended_on date,
  created_at timestamptz not null default now(),
  primary key (barn_id, animal_id)
);
create index barn_horses_animal_idx on horsegpt.barn_horses (animal_id);
create index barn_horses_client_idx on horsegpt.barn_horses (client_user_id);
create index barn_horses_billpayer_idx on horsegpt.barn_horses (billpayer_user_id);
create index barn_horses_added_by_idx on horsegpt.barn_horses (added_by);

-- A horse owner shares ONE horse with a person (vet, farrier, trainer, family) without a barn.
create table horsegpt.horse_shares (
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('vet', 'farrier', 'trainer', 'family', 'staff', 'client', 'manager', 'other')),
  can_see_health boolean not null default true,
  can_see_money boolean not null default false,
  can_edit boolean not null default false,
  granted_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  revoked_at timestamptz,
  primary key (animal_id, user_id)
);
create index horse_shares_user_idx on horsegpt.horse_shares (user_id);
create index horse_shares_granted_by_idx on horsegpt.horse_shares (granted_by);

-- ===========================================================================
-- 3. WHO-CAN-SEE-WHAT functions (used by every row rule below)
--    Underscore functions take a user id and are NOT callable by members; the wrappers use auth.uid().
-- ===========================================================================
create or replace function horsegpt._active(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.accounts a where a.user_id = p_user and a.status = 'active');
$$;

create or replace function horsegpt._area_sens(p_area text)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select m.sensitivity from horsegpt.management_areas m where m.code = p_area), 'general');
$$;

-- p_need: any (anyone on the team, incl. clients/vets) | team (owner, manager, staff, trainer) | edit | manage
--         | money | health | owner (owner or delegate)
create or replace function horsegpt._barn_access(p_user uuid, p_barn uuid, p_need text)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_user is not null and p_barn is not null and horsegpt._active(p_user) and (
    exists (select 1 from horsegpt.profiles p
            where p.id = p_barn and p.owner_id = p_user and p.kind in ('farm', 'business'))
    or exists (
      select 1 from horsegpt.barn_members m
      join horsegpt.profiles p on p.id = m.barn_id
      where m.barn_id = p_barn and m.user_id = p_user and m.accepted_at is not null and m.removed_at is null
        and not exists (select 1 from horsegpt.blocks b where b.blocker = p.owner_id and b.blocked = p_user)
        and case p_need
          when 'any' then true
          when 'team' then m.acts_for_owner or m.role in ('manager', 'staff', 'trainer')
          when 'edit' then m.acts_for_owner or (m.role in ('manager', 'staff', 'trainer') and m.can_edit)
          when 'manage' then m.acts_for_owner or m.role = 'manager'
          when 'money' then m.acts_for_owner or (m.role in ('manager', 'staff', 'trainer') and m.can_see_money)
          when 'health' then m.acts_for_owner or (m.role in ('manager', 'staff', 'trainer') and m.can_see_health)
          when 'owner' then m.acts_for_owner
          else false end));
$$;

-- Can p_user see (p_write = false) or change (p_write = true) p_animal's records in area p_area?
create or replace function horsegpt._horse_can(p_user uuid, p_animal uuid, p_area text, p_write boolean)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare v_owner uuid; v_farm uuid; v_sens text;
begin
  if p_user is null or p_animal is null or not horsegpt._active(p_user) then return false; end if;
  select an.owner_id, an.farm_id into v_owner, v_farm from horsegpt.animals an where an.id = p_animal;
  if not found then return false; end if;
  if v_owner = p_user then return true; end if;
  if exists (select 1 from horsegpt.blocks b where b.blocker = v_owner and b.blocked = p_user) then return false; end if;
  v_sens := horsegpt._area_sens(p_area);
  if exists (select 1 from horsegpt.horse_shares s
             where s.animal_id = p_animal and s.user_id = p_user and s.revoked_at is null
               and (s.expires_at is null or s.expires_at > now())
               and (v_sens <> 'health' or s.can_see_health) and (v_sens <> 'money' or s.can_see_money)
               and (not p_write or s.can_edit)) then
    return true;
  end if;
  return exists (
    select 1 from (
      select bh.barn_id, bh.client_user_id, bh.billpayer_user_id
      from horsegpt.barn_horses bh where bh.animal_id = p_animal and bh.ended_on is null
      union all
      select v_farm, null::uuid, null::uuid where v_farm is not null) h
    join horsegpt.profiles p on p.id = h.barn_id
    where (p.owner_id = p_user and p.kind in ('farm', 'business'))
       or exists (
         select 1 from horsegpt.barn_members m
         where m.barn_id = h.barn_id and m.user_id = p_user and m.accepted_at is not null and m.removed_at is null
           and not exists (select 1 from horsegpt.blocks b where b.blocker = p.owner_id and b.blocked = p_user)
           and (m.acts_for_owner or (
             (case when m.role = 'client' then p_user in (h.client_user_id, h.billpayer_user_id)
                   else m.all_horses or p_animal = any (m.horse_ids) end)
             and (v_sens <> 'health' or m.can_see_health)
             and (v_sens <> 'money' or m.can_see_money)
             and (not p_write or m.can_edit)))));
end $$;

-- Calendar items: private items only for their maker; assignees can always see; horse items follow the horse;
-- barn items follow the barn (team, plus the health / money switch for those areas); otherwise the maker's own.
create or replace function horsegpt._event_can(p_user uuid, p_created_by uuid, p_barn uuid, p_animal uuid,
  p_area text, p_assignees uuid[], p_visibility text, p_write boolean)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare v_sens text;
begin
  if p_user is null or not horsegpt._active(p_user) then return false; end if;
  if p_visibility = 'private' then return p_user = p_created_by; end if;
  if not p_write and p_user = any (coalesce(p_assignees, '{}')) then return true; end if;
  if p_animal is not null then return horsegpt._horse_can(p_user, p_animal, p_area, p_write); end if;
  if p_barn is not null then
    v_sens := horsegpt._area_sens(p_area);
    return horsegpt._barn_access(p_user, p_barn, case when p_write then 'edit' else 'team' end)
       and (v_sens = 'general' or horsegpt._barn_access(p_user, p_barn, v_sens));
  end if;
  return p_user = p_created_by;
end $$;

create or replace function horsegpt.barn_can(p_barn uuid, p_need text default 'any')
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt._barn_access((select auth.uid()), p_barn, p_need);
$$;
create or replace function horsegpt.can_see_horse(p_animal uuid, p_area text default null)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt._horse_can((select auth.uid()), p_animal, p_area, false);
$$;
create or replace function horsegpt.can_edit_horse(p_animal uuid, p_area text default null)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt._horse_can((select auth.uid()), p_animal, p_area, true);
$$;
create or replace function horsegpt.event_can(p_created_by uuid, p_barn uuid, p_animal uuid, p_area text,
  p_assignees uuid[], p_visibility text, p_write boolean)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt._event_can((select auth.uid()), p_created_by, p_barn, p_animal, p_area, p_assignees, p_visibility, p_write);
$$;
create or replace function horsegpt.animal_in_barn(p_animal uuid, p_barn uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.barn_horses bh where bh.animal_id = p_animal and bh.barn_id = p_barn and bh.ended_on is null)
      or exists (select 1 from horsegpt.animals a where a.id = p_animal and a.farm_id = p_barn);
$$;

-- ===========================================================================
-- 4. CARE TABLES
-- ===========================================================================

-- My pros: vets, farriers, dentists, trainers, haulers, feed stores. Business contact details only; never public.
create table horsegpt.providers (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  barn_id uuid references horsegpt.profiles (id) on delete cascade,  -- null = my own list
  kind text not null check (kind in ('vet', 'farrier', 'dentist', 'chiropractor', 'therapist', 'trainer', 'hauler',
                                     'feed_store', 'breeding_station', 'insurance', 'other')),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  business_name text check (business_name is null or char_length(business_name) <= 120),
  phone text check (phone is null or phone ~ '^[0-9+() .-]{7,25}$'),
  email text check (email is null or (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254)),
  after_hours_phone text check (after_hours_phone is null or after_hours_phone ~ '^[0-9+() .-]{7,25}$'),
  books_by text check (books_by is null or books_by in ('text', 'call', 'email', 'app')),
  city text check (city is null or char_length(city) <= 80),
  state text check (state is null or state ~ '^[A-Z]{2}$'),
  area_served text check (area_served is null or char_length(area_served) <= 200),
  member_user_id uuid references auth.users (id) on delete set null,  -- if the pro is a HorseGPT member
  notes text check (notes is null or char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index providers_created_by_idx on horsegpt.providers (created_by);
create index providers_barn_idx on horsegpt.providers (barn_id);
create index providers_member_idx on horsegpt.providers (member_user_id);

create table horsegpt.provider_horses (
  provider_id uuid not null references horsegpt.providers (id) on delete cascade,
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  is_primary boolean not null default false,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (provider_id, animal_id)
);
create index provider_horses_animal_idx on horsegpt.provider_horses (animal_id);
create index provider_horses_created_by_idx on horsegpt.provider_horses (created_by);

-- Care records for every area, one typed table. Money never goes in here (it goes in expenses).
create table horsegpt.care_records (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  area_code text not null references horsegpt.management_areas (code) on update cascade,
  kind text not null,
  occurred_on date not null default current_date,
  title text check (title is null or char_length(title) <= 200),
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object' and pg_column_size(details) <= 20000),
  provider_id uuid references horsegpt.providers (id) on delete set null,
  next_due_on date,
  expires_on date,
  file_paths text[] not null default '{}' check (cardinality(file_paths) <= 30),
  calendar_event_id uuid,               -- FK added below (calendar_events is created later)
  source_fact_id uuid,                  -- loose link: Uploads and records area (a read paper)
  client_ref uuid unique,               -- set by the phone when saved offline; stops duplicates on sync
  version int not null default 1,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (kind, area_code) references horsegpt.care_record_kinds (kind, area_code) on update cascade
);
create index care_records_animal_area_idx on horsegpt.care_records (animal_id, area_code, occurred_on desc);
create index care_records_kind_idx on horsegpt.care_records (kind, area_code);
create index care_records_area_idx on horsegpt.care_records (area_code);
create index care_records_provider_idx on horsegpt.care_records (provider_id);
create index care_records_created_by_idx on horsegpt.care_records (created_by);
create index care_records_event_idx on horsegpt.care_records (calendar_event_id);

-- Stalls, paddocks, pastures, arenas (with a spot on the barn map).
create table horsegpt.barn_places (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  kind text not null check (kind in ('stall', 'paddock', 'pasture', 'arena', 'round_pen', 'wash_rack', 'other')),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  capacity int check (capacity is null or capacity between 1 and 500),
  map_x numeric check (map_x is null or map_x between 0 and 10000),
  map_y numeric check (map_y is null or map_y between 0 and 10000),
  map_w numeric check (map_w is null or map_w between 0 and 10000),
  map_h numeric check (map_h is null or map_h between 0 and 10000),
  notes text check (notes is null or char_length(notes) <= 1000),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (barn_id, name)
);
create index barn_places_created_by_idx on horsegpt.barn_places (created_by);

create table horsegpt.place_assignments (
  id uuid primary key default gen_random_uuid(),
  place_id uuid not null references horsegpt.barn_places (id) on delete cascade,
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  starts_on date not null default current_date,
  ends_on date,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  check (ends_on is null or ends_on >= starts_on)
);
create index place_assignments_place_idx on horsegpt.place_assignments (place_id);
create index place_assignments_barn_idx on horsegpt.place_assignments (barn_id);
create index place_assignments_animal_idx on horsegpt.place_assignments (animal_id);
create index place_assignments_created_by_idx on horsegpt.place_assignments (created_by);

-- Turnout groups by day (days: 0 = Sunday ... 6 = Saturday).
create table horsegpt.turnout_groups (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  place_id uuid references horsegpt.barn_places (id) on delete set null,
  days smallint[] not null default '{0,1,2,3,4,5,6}' check (days <@ '{0,1,2,3,4,5,6}'::smallint[]),
  out_at time,
  in_at time,
  animal_ids uuid[] not null default '{}' check (cardinality(animal_ids) <= 100),
  notes text check (notes is null or char_length(notes) <= 1000),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index turnout_groups_barn_idx on horsegpt.turnout_groups (barn_id);
create index turnout_groups_place_idx on horsegpt.turnout_groups (place_id);
create index turnout_groups_created_by_idx on horsegpt.turnout_groups (created_by);

-- Medication and treatment plans (dose, how often, until when). medication_plan_create() puts each dose on the calendar.
create table horsegpt.medication_plans (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  drug text not null check (char_length(btrim(drug)) between 1 and 120),
  dose numeric check (dose is null or dose > 0),
  dose_unit text check (dose_unit is null or char_length(dose_unit) <= 20),
  route text check (route is null or route in ('oral', 'im', 'iv', 'sq', 'topical', 'joint', 'eye', 'other')),
  every_hours int not null default 24 check (every_hours between 1 and 8760),
  dose_count int check (dose_count is null or dose_count between 1 and 1000),
  starts_at timestamptz not null,
  ends_on date,
  prescribed_by uuid references horsegpt.providers (id) on delete set null,
  calendar_event_id uuid,
  notes text check (notes is null or char_length(notes) <= 2000),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index medication_plans_animal_idx on horsegpt.medication_plans (animal_id);
create index medication_plans_prescribed_idx on horsegpt.medication_plans (prescribed_by);
create index medication_plans_event_idx on horsegpt.medication_plans (calendar_event_id);
create index medication_plans_created_by_idx on horsegpt.medication_plans (created_by);

-- Feed plan per horse per feeding time, its items, and the feed board ticks.
create table horsegpt.feed_plans (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  feeding_time text not null check (feeding_time in ('morning', 'noon', 'evening', 'night')),
  notes text check (notes is null or char_length(notes) <= 1000),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (animal_id, feeding_time)
);
create index feed_plans_created_by_idx on horsegpt.feed_plans (created_by);

create table horsegpt.feed_items (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references horsegpt.feed_plans (id) on delete cascade,
  kind text not null check (kind in ('hay', 'grain', 'supplement', 'medication', 'water', 'other')),
  product text not null check (char_length(btrim(product)) between 1 and 120),
  amount numeric check (amount is null or amount >= 0),
  unit text check (unit is null or char_length(unit) <= 20),
  starts_on date,
  stops_on date,
  soaked boolean not null default false,
  nutrients jsonb check (nutrients is null or jsonb_typeof(nutrients) = 'object'),  -- for the ration check
  notes text check (notes is null or char_length(notes) <= 500),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  check (stops_on is null or starts_on is null or stops_on >= starts_on)
);
create index feed_items_plan_idx on horsegpt.feed_items (plan_id);
create index feed_items_created_by_idx on horsegpt.feed_items (created_by);

create table horsegpt.feed_ticks (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references horsegpt.feed_plans (id) on delete cascade,
  on_date date not null,
  note text check (note is null or char_length(note) <= 500),
  ate_all boolean,
  done_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  done_at timestamptz not null default now(),
  client_ref uuid unique,
  unique (plan_id, on_date)
);
create index feed_ticks_done_by_idx on horsegpt.feed_ticks (done_by);

-- Feed, hay and supply stock (days left = on hand / use per day).
create table horsegpt.inventory_items (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  barn_id uuid references horsegpt.profiles (id) on delete cascade,
  kind text not null default 'other' check (kind in ('hay', 'grain', 'supplement', 'bedding', 'medicine', 'fly_control', 'other')),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  unit text check (unit is null or char_length(unit) <= 20),
  on_hand numeric not null default 0 check (on_hand >= 0),
  use_per_day numeric check (use_per_day is null or use_per_day >= 0),
  reorder_days int not null default 7 check (reorder_days between 0 and 365),
  days_left numeric generated always as (case when use_per_day > 0 then round(on_hand / use_per_day, 1) end) stored,
  last_counted_at timestamptz not null default now(),
  notes text check (notes is null or char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index inventory_items_created_by_idx on horsegpt.inventory_items (created_by);
create index inventory_items_barn_idx on horsegpt.inventory_items (barn_id);

-- Tack (with photos and serials for theft records), trailers, trucks and other gear.
create table horsegpt.equipment (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  barn_id uuid references horsegpt.profiles (id) on delete cascade,
  kind text not null check (kind in ('saddle', 'bridle', 'tack', 'blanket', 'trailer', 'truck', 'tool', 'other')),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  serial text check (serial is null or char_length(serial) <= 80),
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object'),
  photo_paths text[] not null default '{}' check (cardinality(photo_paths) <= 20),
  animal_id uuid references horsegpt.animals (id) on delete set null,
  notes text check (notes is null or char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index equipment_created_by_idx on horsegpt.equipment (created_by);
create index equipment_barn_idx on horsegpt.equipment (barn_id);
create index equipment_animal_idx on horsegpt.equipment (animal_id);

-- Trips: leave and return, papers needed per state line, packing and hauling checklist.
create table horsegpt.trips (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  barn_id uuid references horsegpt.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  leave_on date not null,
  return_on date,
  from_state text check (from_state is null or from_state ~ '^[A-Z]{2}$'),
  to_states text[] not null default '{}' check (cardinality(to_states) <= 20),
  destination text check (destination is null or char_length(destination) <= 200),
  animal_ids uuid[] not null default '{}' check (cardinality(animal_ids) <= 50),
  trailer_id uuid references horsegpt.equipment (id) on delete set null,
  papers_needed jsonb not null default '[]'::jsonb check (jsonb_typeof(papers_needed) = 'array'),
  checklist jsonb not null default '[]'::jsonb check (jsonb_typeof(checklist) = 'array'),
  event_ref uuid,                        -- loose link: Results, events and entries area (the event)
  notes text check (notes is null or char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (return_on is null or return_on >= leave_on)
);
create index trips_created_by_idx on horsegpt.trips (created_by);
create index trips_barn_idx on horsegpt.trips (barn_id);
create index trips_trailer_idx on horsegpt.trips (trailer_id);

-- Daily care checklists (items: [{"key":"water","label":"Water"}]) and their ticks.
create table horsegpt.checklists (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  barn_id uuid references horsegpt.profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  time_of_day text check (time_of_day is null or time_of_day in ('morning', 'noon', 'evening', 'night', 'any')),
  days smallint[] not null default '{0,1,2,3,4,5,6}' check (days <@ '{0,1,2,3,4,5,6}'::smallint[]),
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 60),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index checklists_created_by_idx on horsegpt.checklists (created_by);
create index checklists_barn_idx on horsegpt.checklists (barn_id);

create table horsegpt.checklist_ticks (
  id uuid primary key default gen_random_uuid(),
  checklist_id uuid not null references horsegpt.checklists (id) on delete cascade,
  item_key text not null check (item_key ~ '^[A-Za-z0-9_-]{1,40}$'),
  on_date date not null,
  note text check (note is null or char_length(note) <= 500),
  something_different boolean not null default false,
  done_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  done_at timestamptz not null default now(),
  client_ref uuid unique,
  unique (checklist_id, item_key, on_date)
);
create index checklist_ticks_done_by_idx on horsegpt.checklist_ticks (done_by);

-- Staff time clock.
create table horsegpt.time_entries (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  clock_in timestamptz not null default now(),
  clock_out timestamptz,
  note text check (note is null or char_length(note) <= 500),
  client_ref uuid unique,
  created_at timestamptz not null default now(),
  check (clock_out is null or clock_out >= clock_in)
);
create index time_entries_barn_idx on horsegpt.time_entries (barn_id, clock_in desc);
create index time_entries_user_idx on horsegpt.time_entries (user_id, clock_in desc);
create unique index time_entries_one_open on horsegpt.time_entries (barn_id, user_id) where clock_out is null;

-- Training and riding log, rides with GPS, run times; rider fitness rows have no horse.
create table horsegpt.training_logs (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid references horsegpt.animals (id) on delete cascade,
  rider_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  rider_profile_id uuid references horsegpt.profiles (id) on delete set null, -- a (youth) rider page the logger manages
  kind text not null default 'ride' check (kind in ('ride', 'workout', 'run', 'pattern', 'lesson', 'trail', 'rest', 'fitness')),
  on_date date not null default current_date,
  minutes int check (minutes is null or minutes between 0 and 1440),
  what text check (what is null or char_length(what) <= 500),
  how_it_went smallint check (how_it_went is null or how_it_went between 1 and 5),
  notes text check (notes is null or char_length(notes) <= 4000),
  run_time_ms int check (run_time_ms is null or run_time_ms between 0 and 3600000),
  pattern text check (pattern is null or char_length(pattern) <= 80),
  distance_m numeric check (distance_m is null or distance_m >= 0),
  avg_speed_mps numeric check (avg_speed_mps is null or avg_speed_mps >= 0),
  max_speed_mps numeric check (max_speed_mps is null or max_speed_mps >= 0),
  gps_accuracy_m numeric check (gps_accuracy_m is null or gps_accuracy_m >= 0),
  gaits jsonb check (gaits is null or jsonb_typeof(gaits) = 'object'),
  route jsonb check (route is null or (jsonb_typeof(route) = 'object' and pg_column_size(route) <= 500000)),
  video_path text check (video_path is null or char_length(video_path) <= 300),
  client_ref uuid unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index training_logs_animal_idx on horsegpt.training_logs (animal_id, on_date desc);
create index training_logs_rider_idx on horsegpt.training_logs (rider_id, on_date desc);
create index training_logs_rider_profile_idx on horsegpt.training_logs (rider_profile_id);

-- Remote coaching: a trainer comments on (and draws over) a rider's video at a time mark.
create table horsegpt.video_comments (
  id uuid primary key default gen_random_uuid(),
  training_log_id uuid not null references horsegpt.training_logs (id) on delete cascade,
  author_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  at_ms int not null default 0 check (at_ms >= 0),
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  drawing jsonb check (drawing is null or (jsonb_typeof(drawing) = 'object' and pg_column_size(drawing) <= 50000)),
  created_at timestamptz not null default now()
);
create index video_comments_log_idx on horsegpt.video_comments (training_log_id, at_ms);
create index video_comments_author_idx on horsegpt.video_comments (author_id);

-- Open slots (lessons, arena time, appointments) and bookings.
create table horsegpt.booking_slots (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  kind text not null check (kind in ('lesson', 'arena', 'clinic', 'appointment', 'training_ride')),
  place_id uuid references horsegpt.barn_places (id) on delete set null,
  host_user_id uuid references auth.users (id) on delete set null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  capacity int not null default 1 check (capacity between 1 and 100),
  is_open boolean not null default true,
  notes text check (notes is null or char_length(notes) <= 500),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index booking_slots_barn_idx on horsegpt.booking_slots (barn_id, starts_at);
create index booking_slots_place_idx on horsegpt.booking_slots (place_id);
create index booking_slots_host_idx on horsegpt.booking_slots (host_user_id);
create index booking_slots_created_by_idx on horsegpt.booking_slots (created_by);

create table horsegpt.bookings (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  slot_id uuid references horsegpt.booking_slots (id) on delete set null,
  kind text not null check (kind in ('lesson', 'arena', 'clinic', 'appointment', 'training_ride')),
  place_id uuid references horsegpt.barn_places (id) on delete set null,
  provider_id uuid references horsegpt.providers (id) on delete set null,
  host_user_id uuid references auth.users (id) on delete set null,
  booked_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  rider_profile_id uuid references horsegpt.profiles (id) on delete set null,
  animal_id uuid references horsegpt.animals (id) on delete set null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'confirmed' check (status in ('requested', 'confirmed', 'cancelled')),
  notes text check (notes is null or char_length(notes) <= 1000),
  calendar_event_id uuid,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index bookings_barn_idx on horsegpt.bookings (barn_id, starts_at);
create index bookings_slot_idx on horsegpt.bookings (slot_id);
create index bookings_place_idx on horsegpt.bookings (place_id, starts_at);
create index bookings_provider_idx on horsegpt.bookings (provider_id);
create index bookings_host_idx on horsegpt.bookings (host_user_id);
create index bookings_booked_by_idx on horsegpt.bookings (booked_by);
create index bookings_rider_profile_idx on horsegpt.bookings (rider_profile_id);
create index bookings_animal_idx on horsegpt.bookings (animal_id);
create index bookings_event_idx on horsegpt.bookings (calendar_event_id);

-- ---------------------------------------------------------------------------
-- MONEY (only people with the money switch; clients see their own sent invoices)
-- ---------------------------------------------------------------------------
create table horsegpt.expenses (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  barn_id uuid references horsegpt.profiles (id) on delete cascade,   -- null = my own expense
  animal_id uuid references horsegpt.animals (id) on delete set null, -- null = barn-wide (or split below)
  kind text not null check (kind in ('vet', 'farrier', 'dental', 'feed', 'supplements', 'bedding', 'board', 'training',
                                     'entries', 'fuel', 'hauling', 'equipment', 'insurance', 'breeding', 'staff', 'other')),
  amount_cents bigint not null check (amount_cents between 0 and 100000000000),
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  spent_on date not null default current_date,
  vendor text check (vendor is null or char_length(vendor) <= 120),
  provider_id uuid references horsegpt.providers (id) on delete set null,
  care_record_id uuid references horsegpt.care_records (id) on delete set null,
  billable_to_client boolean not null default false,
  receipt_path text check (receipt_path is null or char_length(receipt_path) <= 300),
  notes text check (notes is null or char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index expenses_created_by_idx on horsegpt.expenses (created_by, spent_on desc);
create index expenses_barn_idx on horsegpt.expenses (barn_id, spent_on desc);
create index expenses_animal_idx on horsegpt.expenses (animal_id);
create index expenses_provider_idx on horsegpt.expenses (provider_id);
create index expenses_care_record_idx on horsegpt.expenses (care_record_id);

create table horsegpt.expense_splits (
  expense_id uuid not null references horsegpt.expenses (id) on delete cascade,
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  amount_cents bigint not null check (amount_cents >= 0),
  primary key (expense_id, animal_id)
);
create index expense_splits_animal_idx on horsegpt.expense_splits (animal_id);

create table horsegpt.board_plans (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  client_user_id uuid not null references auth.users (id) on delete cascade,
  description text not null default 'Monthly board' check (char_length(description) <= 120),
  monthly_cents bigint not null check (monthly_cents between 0 and 100000000),
  starts_on date not null default current_date,
  ends_on date,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index board_plans_barn_idx on horsegpt.board_plans (barn_id);
create index board_plans_animal_idx on horsegpt.board_plans (animal_id);
create index board_plans_client_idx on horsegpt.board_plans (client_user_id);
create index board_plans_created_by_idx on horsegpt.board_plans (created_by);

create table horsegpt.client_invoices (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  client_user_id uuid not null references auth.users (id) on delete cascade,
  number text check (number is null or char_length(number) <= 30),
  period_start date,
  period_end date,
  status text not null default 'draft' check (status in ('draft', 'sent', 'paid', 'overdue', 'void')),
  issued_on date,
  due_on date,
  paid_on date,
  notes text check (notes is null or char_length(notes) <= 2000),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index client_invoices_barn_idx on horsegpt.client_invoices (barn_id, status);
create index client_invoices_client_idx on horsegpt.client_invoices (client_user_id);
create index client_invoices_created_by_idx on horsegpt.client_invoices (created_by);
create index client_invoices_due_idx on horsegpt.client_invoices (due_on) where status = 'sent';

create table horsegpt.invoice_lines (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references horsegpt.client_invoices (id) on delete cascade,
  animal_id uuid references horsegpt.animals (id) on delete set null,
  description text not null check (char_length(btrim(description)) between 1 and 200),
  qty numeric not null default 1 check (qty > 0),
  unit_cents bigint not null check (unit_cents between -100000000 and 100000000),
  amount_cents bigint generated always as (round(qty * unit_cents)::bigint) stored,
  source_kind text not null default 'other' check (source_kind in ('board', 'expense', 'care', 'lesson', 'other')),
  expense_id uuid unique references horsegpt.expenses (id) on delete set null,  -- an expense is billed once
  care_record_id uuid references horsegpt.care_records (id) on delete set null,
  created_at timestamptz not null default now()
);
create index invoice_lines_invoice_idx on horsegpt.invoice_lines (invoice_id);
create index invoice_lines_animal_idx on horsegpt.invoice_lines (animal_id);
create index invoice_lines_care_idx on horsegpt.invoice_lines (care_record_id);

-- Contracts and waivers (boarding, training, lease, breeding, waiver) with renewal dates, signed in the app.
create table horsegpt.client_contracts (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  client_user_id uuid not null references auth.users (id) on delete cascade,
  animal_id uuid references horsegpt.animals (id) on delete set null,
  kind text not null check (kind in ('boarding', 'training', 'lease', 'breeding', 'waiver', 'sale', 'other')),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  file_path text check (file_path is null or char_length(file_path) <= 300),
  status text not null default 'draft' check (status in ('draft', 'sent', 'signed', 'expired', 'cancelled')),
  renews_on date,
  signed_at timestamptz,
  signed_name text check (signed_name is null or char_length(signed_name) <= 120),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index client_contracts_barn_idx on horsegpt.client_contracts (barn_id);
create index client_contracts_client_idx on horsegpt.client_contracts (client_user_id);
create index client_contracts_animal_idx on horsegpt.client_contracts (animal_id);
create index client_contracts_created_by_idx on horsegpt.client_contracts (created_by);

-- Sales leads (buyers, showings) for horses for sale. Buyer contact details stay with the seller.
create table horsegpt.sales_leads (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  barn_id uuid references horsegpt.profiles (id) on delete cascade,
  animal_id uuid references horsegpt.animals (id) on delete set null,
  buyer_name text not null check (char_length(btrim(buyer_name)) between 1 and 120),
  buyer_phone text check (buyer_phone is null or buyer_phone ~ '^[0-9+() .-]{7,25}$'),
  buyer_email text check (buyer_email is null or (buyer_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(buyer_email) <= 254)),
  buyer_user_id uuid references auth.users (id) on delete set null,
  source text check (source is null or char_length(source) <= 80),
  status text not null default 'new' check (status in ('new', 'contacted', 'visit', 'offer', 'sold', 'lost')),
  next_step_on date,
  listing_ref uuid,                      -- loose link: marketplace listing
  notes text check (notes is null or char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index sales_leads_created_by_idx on horsegpt.sales_leads (created_by);
create index sales_leads_barn_idx on horsegpt.sales_leads (barn_id);
create index sales_leads_animal_idx on horsegpt.sales_leads (animal_id);
create index sales_leads_buyer_idx on horsegpt.sales_leads (buyer_user_id);

-- Barn messages: group (to_user_id null, barn team) and direct (between two people in the barn).
create table horsegpt.barn_messages (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  sender_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  to_user_id uuid references auth.users (id) on delete cascade,
  animal_id uuid references horsegpt.animals (id) on delete set null,
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index barn_messages_barn_idx on horsegpt.barn_messages (barn_id, created_at desc);
create index barn_messages_sender_idx on horsegpt.barn_messages (sender_id, created_at desc);
create index barn_messages_to_idx on horsegpt.barn_messages (to_user_id, created_at desc);
create index barn_messages_animal_idx on horsegpt.barn_messages (animal_id);

-- Hauling load board: members post a haul with room (or a need); members read open posts.
create table horsegpt.haul_posts (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('have_room', 'need_ride')),
  from_city text check (from_city is null or char_length(from_city) <= 80),
  from_state text not null check (from_state ~ '^[A-Z]{2}$'),
  to_city text check (to_city is null or char_length(to_city) <= 80),
  to_state text not null check (to_state ~ '^[A-Z]{2}$'),
  leave_on date not null,
  spaces int check (spaces is null or spaces between 1 and 30),
  notes text check (notes is null or char_length(notes) <= 1000),
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now()
);
create index haul_posts_created_by_idx on horsegpt.haul_posts (created_by, created_at desc);
create index haul_posts_route_idx on horsegpt.haul_posts (from_state, to_state, leave_on) where status = 'open';

-- Disease outbreak alerts from public alert pages, with links (written by admins or the server).
create table horsegpt.outbreak_alerts (
  id uuid primary key default gen_random_uuid(),
  disease text not null check (char_length(btrim(disease)) between 2 and 80),
  state text not null check (state ~ '^[A-Z]{2}$'),
  county text check (county is null or char_length(county) <= 80),
  reported_on date not null,
  title text not null check (char_length(btrim(title)) between 2 and 200),
  source_name text not null check (char_length(btrim(source_name)) between 2 and 120),
  source_url text not null check (source_url ~ '^https://[^ ]+$' and char_length(source_url) <= 500),
  added_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (source_url)
);
create index outbreak_alerts_state_idx on horsegpt.outbreak_alerts (state, reported_on desc);
create index outbreak_alerts_added_by_idx on horsegpt.outbreak_alerts (added_by);

-- ---------------------------------------------------------------------------
-- THE ONE CALENDAR
-- repeat_freq/interval/byday/count/until is the repeat rule (FREQ, INTERVAL, BYDAY, COUNT, UNTIL in iCalendar terms).
-- repeat_after_done_days: "next one N days after it is done" (farrier every 6 weeks from the last visit).
-- record_kind: when marked done, this kind of care record is written for the horse.
-- ---------------------------------------------------------------------------
create table horsegpt.calendar_events (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  barn_id uuid references horsegpt.profiles (id) on delete cascade,
  animal_id uuid references horsegpt.animals (id) on delete cascade,
  area_code text not null references horsegpt.management_areas (code) on update cascade,
  kind text not null default 'item' check (kind ~ '^[a-z_]{2,30}$'),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  notes text check (notes is null or char_length(notes) <= 2000),
  starts_at timestamptz not null,
  ends_at timestamptz,
  all_day boolean not null default false,
  tz text not null default 'UTC' check (char_length(tz) between 1 and 60),
  repeat_freq text not null default 'none' check (repeat_freq in ('none', 'hourly', 'daily', 'weekly', 'monthly', 'yearly')),
  repeat_interval int not null default 1 check (repeat_interval between 1 and 1000),
  repeat_byday smallint[] check (repeat_byday is null or repeat_byday <@ '{0,1,2,3,4,5,6}'::smallint[]),
  repeat_count int check (repeat_count is null or repeat_count between 1 and 1000),
  repeat_until date,
  repeat_after_done_days int check (repeat_after_done_days is null or repeat_after_done_days between 1 and 3650),
  record_kind text,
  status text not null default 'open' check (status in ('open', 'done', 'skipped', 'cancelled')),
  done_at timestamptz,
  done_by uuid references auth.users (id) on delete set null,
  assignees uuid[] not null default '{}' check (cardinality(assignees) <= 20),
  visibility text not null default 'shared' check (visibility in ('shared', 'private')),
  provider_id uuid references horsegpt.providers (id) on delete set null,
  place_id uuid references horsegpt.barn_places (id) on delete set null,
  equipment_id uuid references horsegpt.equipment (id) on delete set null,
  trip_id uuid references horsegpt.trips (id) on delete set null,
  booking_id uuid references horsegpt.bookings (id) on delete set null,
  source_table text check (source_table is null or source_table ~ '^[a-z_]{2,60}$'),  -- loose links to other areas
  source_id uuid,
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint calendar_events_end check (ends_at is null or ends_at >= starts_at),
  constraint calendar_events_after_done check (repeat_after_done_days is null or repeat_freq = 'none'),
  foreign key (record_kind, area_code) references horsegpt.care_record_kinds (kind, area_code) on update cascade
);
create index calendar_events_created_by_idx on horsegpt.calendar_events (created_by);
create index calendar_events_barn_idx on horsegpt.calendar_events (barn_id, starts_at);
create index calendar_events_animal_idx on horsegpt.calendar_events (animal_id, starts_at);
create index calendar_events_area_idx on horsegpt.calendar_events (area_code);
create index calendar_events_starts_idx on horsegpt.calendar_events (starts_at);
create index calendar_events_assignees_idx on horsegpt.calendar_events using gin (assignees);
create index calendar_events_done_by_idx on horsegpt.calendar_events (done_by);
create index calendar_events_provider_idx on horsegpt.calendar_events (provider_id);
create index calendar_events_place_idx on horsegpt.calendar_events (place_id);
create index calendar_events_equipment_idx on horsegpt.calendar_events (equipment_id);
create index calendar_events_trip_idx on horsegpt.calendar_events (trip_id);
create index calendar_events_booking_idx on horsegpt.calendar_events (booking_id);
create index calendar_events_record_kind_idx on horsegpt.calendar_events (record_kind, area_code);
create index calendar_events_source_idx on horsegpt.calendar_events (source_table, source_id);

alter table horsegpt.care_records add constraint care_records_event_fk
  foreign key (calendar_event_id) references horsegpt.calendar_events (id) on delete set null;
alter table horsegpt.medication_plans add constraint medication_plans_event_fk
  foreign key (calendar_event_id) references horsegpt.calendar_events (id) on delete set null;
alter table horsegpt.bookings add constraint bookings_event_fk
  foreign key (calendar_event_id) references horsegpt.calendar_events (id) on delete set null;

-- Done / skipped / moved, per date of a (repeating) item. occurs_at = the original date and time.
create table horsegpt.calendar_occurrences (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references horsegpt.calendar_events (id) on delete cascade,
  occurs_at timestamptz not null,
  status text not null default 'open' check (status in ('open', 'done', 'skipped')),
  moved_to timestamptz,
  note text check (note is null or char_length(note) <= 1000),
  done_by uuid references auth.users (id) on delete set null,
  done_at timestamptz,
  record_id uuid references horsegpt.care_records (id) on delete set null,
  client_ref uuid unique,
  updated_at timestamptz not null default now(),
  unique (event_id, occurs_at)
);
create index calendar_occurrences_done_by_idx on horsegpt.calendar_occurrences (done_by);
create index calendar_occurrences_record_idx on horsegpt.calendar_occurrences (record_id);
create index calendar_occurrences_moved_idx on horsegpt.calendar_occurrences (moved_to) where moved_to is not null;

-- Reminders a person wants on an item (minutes before each date). Text messages stay off until Kinnon says yes.
create table horsegpt.event_reminders (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references horsegpt.calendar_events (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  minutes_before int not null default 1440 check (minutes_before between 0 and 525600),
  channel text not null default 'app' check (channel in ('app', 'email')),
  created_at timestamptz not null default now(),
  unique (event_id, user_id, minutes_before, channel)
);
create index event_reminders_user_idx on horsegpt.event_reminders (user_id);

-- The notification queue: care-due reminders, safety alerts, overdue invoices. Filled and marked due by care_tick().
create table horsegpt.care_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('care_due', 'safety', 'invoice_overdue')),
  channel text not null default 'app' check (channel in ('app', 'email')),
  reminder_id uuid references horsegpt.event_reminders (id) on delete cascade,
  event_id uuid references horsegpt.calendar_events (id) on delete cascade,
  occurs_at timestamptz,
  ref_id uuid,                            -- invoice id or safety check-in id
  title text not null check (char_length(title) <= 300),
  due_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending', 'due', 'sent', 'seen', 'cancelled', 'failed')),
  marked_due_at timestamptz,
  sent_at timestamptz,
  error text check (error is null or char_length(error) <= 500),
  created_at timestamptz not null default now()
);
create unique index care_notifications_once on horsegpt.care_notifications (reminder_id, occurs_at) where reminder_id is not null;
create unique index care_notifications_ref_once on horsegpt.care_notifications (user_id, kind, ref_id, channel) where ref_id is not null;
create index care_notifications_user_idx on horsegpt.care_notifications (user_id, status, due_at);
create index care_notifications_due_idx on horsegpt.care_notifications (due_at) where status = 'pending';
create index care_notifications_event_idx on horsegpt.care_notifications (event_id);

-- Notification settings by kind (BARN-12).
create table horsegpt.care_notification_prefs (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('safety', 'care_due', 'entries_results', 'news')),
  app boolean not null default true,
  email boolean not null default false,
  text_msg boolean not null default false check (not text_msg),  -- texts cost money: off until Kinnon says yes
  default_before_minutes int[] not null default '{1440}' check (cardinality(default_before_minutes) <= 5),
  updated_at timestamptz not null default now(),
  primary key (user_id, kind)
);

-- Calendar subscription links for Google / Apple Calendar. Only a hash of the secret token is kept.
create table horsegpt.calendar_feeds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  label text check (label is null or char_length(label) <= 60),
  barn_id uuid references horsegpt.profiles (id) on delete cascade,
  animal_ids uuid[] check (animal_ids is null or cardinality(animal_ids) <= 200),
  areas text[] check (areas is null or cardinality(areas) <= 21),
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
create index calendar_feeds_user_idx on horsegpt.calendar_feeds (user_id);
create index calendar_feeds_barn_idx on horsegpt.calendar_feeds (barn_id);

-- Helper questions waiting for one person (one at a time on Today; the rest wait in each area).
create table horsegpt.care_helper_asks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  area_code text not null references horsegpt.management_areas (code) on update cascade,
  animal_id uuid references horsegpt.animals (id) on delete cascade,
  question_key text not null check (question_key ~ '^[a-z0-9_.]{2,60}$'),
  question_text text not null check (char_length(btrim(question_text)) between 2 and 300),
  chips jsonb not null default '[]'::jsonb check (jsonb_typeof(chips) = 'array'),
  priority int not null default 50 check (priority between 0 and 100),
  status text not null default 'waiting' check (status in ('waiting', 'asked', 'answered', 'skipped')),
  asked_at timestamptz,
  skipped_session text check (skipped_session is null or char_length(skipped_session) <= 80),
  answered_at timestamptz,
  answer jsonb,
  saved_record_id uuid references horsegpt.care_records (id) on delete set null,
  saved_event_id uuid references horsegpt.calendar_events (id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index care_helper_asks_one_open on horsegpt.care_helper_asks (user_id, question_key, coalesce(animal_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where status in ('waiting', 'asked', 'skipped');
create index care_helper_asks_user_idx on horsegpt.care_helper_asks (user_id, status, priority desc);
create index care_helper_asks_area_idx on horsegpt.care_helper_asks (area_code);
create index care_helper_asks_animal_idx on horsegpt.care_helper_asks (animal_id);
create index care_helper_asks_record_idx on horsegpt.care_helper_asks (saved_record_id);
create index care_helper_asks_event_idx on horsegpt.care_helper_asks (saved_event_id);

-- Rider safety check-ins: live location is private, so it sits in the lockbox (functions only).
create table horsegpt_lockbox.safety_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  animal_id uuid references horsegpt.animals (id) on delete set null,
  expected_back_at timestamptz not null,
  watcher_ids uuid[] not null check (cardinality(watcher_ids) between 1 and 10),
  status text not null default 'active' check (status in ('active', 'done', 'overdue', 'alert', 'cancelled')),
  last_lat double precision check (last_lat is null or last_lat between -90 and 90),
  last_lng double precision check (last_lng is null or last_lng between -180 and 180),
  last_seen_at timestamptz,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  alerted_at timestamptz
);
create index safety_checkins_user_idx on horsegpt_lockbox.safety_checkins (user_id, started_at desc);
create index safety_checkins_watchers_idx on horsegpt_lockbox.safety_checkins using gin (watcher_ids);
create index safety_checkins_active_idx on horsegpt_lockbox.safety_checkins (expected_back_at) where status = 'active';
create index safety_checkins_animal_idx on horsegpt_lockbox.safety_checkins (animal_id);
alter table horsegpt_lockbox.safety_checkins enable row level security;
alter table horsegpt_lockbox.safety_checkins force row level security;
-- no policies, no grants: only the safety_* functions get in.

-- ===========================================================================
-- 5. ROW-LEVEL SECURITY (on and forced on every new table)
-- ===========================================================================
do $$ declare t text; begin
  foreach t in array array['management_areas', 'care_record_kinds', 'area_helpers', 'helper_rules', 'barn_members',
    'care_invites', 'barn_horses', 'horse_shares', 'providers', 'provider_horses', 'care_records', 'barn_places',
    'place_assignments', 'turnout_groups', 'medication_plans', 'feed_plans', 'feed_items', 'feed_ticks',
    'inventory_items', 'equipment', 'trips', 'checklists', 'checklist_ticks', 'time_entries', 'training_logs',
    'video_comments', 'booking_slots', 'bookings', 'expenses', 'expense_splits', 'board_plans', 'client_invoices',
    'invoice_lines', 'client_contracts', 'sales_leads', 'barn_messages', 'haul_posts', 'outbreak_alerts',
    'calendar_events', 'calendar_occurrences', 'event_reminders', 'care_notifications', 'care_notification_prefs',
    'calendar_feeds', 'care_helper_asks'] loop
    execute format('alter table horsegpt.%I enable row level security', t);
    execute format('alter table horsegpt.%I force row level security', t);
  end loop;
end $$;

-- Reference lists: members read; admins write.
do $$ declare t text; begin
  foreach t in array array['management_areas', 'care_record_kinds', 'area_helpers', 'helper_rules', 'outbreak_alerts'] loop
    execute format('create policy %I on horsegpt.%I for select to authenticated using (horsegpt.is_member())', t || '_member_select', t);
    execute format('create policy %I on horsegpt.%I for insert to authenticated with check (horsegpt.is_admin())', t || '_admin_insert', t);
    execute format('create policy %I on horsegpt.%I for update to authenticated using (horsegpt.is_admin()) with check (horsegpt.is_admin())', t || '_admin_update', t);
    execute format('create policy %I on horsegpt.%I for delete to authenticated using (horsegpt.is_admin())', t || '_admin_delete', t);
  end loop;
end $$;

-- Barn team rows: your own row, and the barn's owner / manager / staff / trainers see the list. Changes go through functions.
create policy barn_members_select on horsegpt.barn_members for select to authenticated
  using (user_id = (select auth.uid()) or horsegpt.barn_can(barn_id, 'team'));

create policy care_invites_select on horsegpt.care_invites for select to authenticated
  using (created_by = (select auth.uid())
         or (barn_id is not null and horsegpt.barn_can(barn_id, 'manage'))
         or (animal_id is not null and exists (select 1 from horsegpt.animals a where a.id = animal_id and a.owner_id = (select auth.uid()))));
create policy care_invites_update on horsegpt.care_invites for update to authenticated
  using (created_by = (select auth.uid()) or (barn_id is not null and horsegpt.barn_can(barn_id, 'manage')))
  with check (created_by = (select auth.uid()) or (barn_id is not null and horsegpt.barn_can(barn_id, 'manage')));

create policy barn_horses_select on horsegpt.barn_horses for select to authenticated
  using (client_user_id = (select auth.uid()) or billpayer_user_id = (select auth.uid())
         or horsegpt.barn_can(barn_id, 'team')
         or exists (select 1 from horsegpt.animals a where a.id = animal_id and a.owner_id = (select auth.uid())));
create policy barn_horses_insert on horsegpt.barn_horses for insert to authenticated
  with check (added_by = (select auth.uid()) and horsegpt.barn_can(barn_id, 'any')
              and exists (select 1 from horsegpt.animals a where a.id = animal_id and a.owner_id = (select auth.uid())));
create policy barn_horses_update on horsegpt.barn_horses for update to authenticated
  using (horsegpt.barn_can(barn_id, 'manage') or exists (select 1 from horsegpt.animals a where a.id = animal_id and a.owner_id = (select auth.uid())))
  with check (horsegpt.barn_can(barn_id, 'manage') or exists (select 1 from horsegpt.animals a where a.id = animal_id and a.owner_id = (select auth.uid())));
create policy barn_horses_delete on horsegpt.barn_horses for delete to authenticated
  using (horsegpt.barn_can(barn_id, 'manage') or exists (select 1 from horsegpt.animals a where a.id = animal_id and a.owner_id = (select auth.uid())));

create policy horse_shares_select on horsegpt.horse_shares for select to authenticated
  using (user_id = (select auth.uid()) or exists (select 1 from horsegpt.animals a where a.id = animal_id and a.owner_id = (select auth.uid())));
create policy horse_shares_insert on horsegpt.horse_shares for insert to authenticated
  with check (user_id <> (select auth.uid()) and horsegpt.is_account(user_id) and granted_by = (select auth.uid())
              and exists (select 1 from horsegpt.animals a where a.id = animal_id and a.owner_id = (select auth.uid())));
create policy horse_shares_update on horsegpt.horse_shares for update to authenticated
  using (exists (select 1 from horsegpt.animals a where a.id = animal_id and a.owner_id = (select auth.uid())))
  with check (exists (select 1 from horsegpt.animals a where a.id = animal_id and a.owner_id = (select auth.uid())));
create policy horse_shares_delete on horsegpt.horse_shares for delete to authenticated
  using (user_id = (select auth.uid()) or exists (select 1 from horsegpt.animals a where a.id = animal_id and a.owner_id = (select auth.uid())));

-- Mine-or-barn tables: barn_id null = the maker's own rows; otherwise the barn switch decides.
do $$ declare r record; begin
  for r in select * from (values
      ('providers', 'any', 'edit'), ('inventory_items', 'team', 'edit'), ('equipment', 'team', 'edit'),
      ('trips', 'team', 'edit'), ('checklists', 'team', 'edit'), ('expenses', 'money', 'money'),
      ('sales_leads', 'manage', 'manage')) v(t, rd, wr) loop
    execute format($f$create policy %I on horsegpt.%I for select to authenticated using (
        (barn_id is null and created_by = (select auth.uid())) or (barn_id is not null and horsegpt.barn_can(barn_id, %L))%s)$f$,
      r.t || '_select', r.t, r.rd,
      case when r.t = 'providers' then ' or member_user_id = (select auth.uid())' else '' end);
    execute format($f$create policy %I on horsegpt.%I for insert to authenticated with check (
        created_by = (select auth.uid()) and horsegpt.is_member()
        and (barn_id is null or horsegpt.barn_can(barn_id, %L)))$f$, r.t || '_insert', r.t, r.wr);
    execute format($f$create policy %I on horsegpt.%I for update to authenticated
        using ((barn_id is null and created_by = (select auth.uid())) or (barn_id is not null and horsegpt.barn_can(barn_id, %L)))
        with check ((barn_id is null and created_by = (select auth.uid())) or (barn_id is not null and horsegpt.barn_can(barn_id, %L)))$f$,
      r.t || '_update', r.t, r.wr, r.wr);
    execute format($f$create policy %I on horsegpt.%I for delete to authenticated
        using ((barn_id is null and created_by = (select auth.uid())) or (barn_id is not null and horsegpt.barn_can(barn_id, %L)))$f$,
      r.t || '_delete', r.t, r.wr);
  end loop;
end $$;

-- Barn-only tables: the barn team reads, people with edit write.
do $$ declare t text; begin
  foreach t in array array['barn_places', 'place_assignments', 'turnout_groups', 'booking_slots'] loop
    execute format('create policy %I on horsegpt.%I for select to authenticated using (horsegpt.barn_can(barn_id, %L))',
      t || '_select', t, case when t = 'booking_slots' then 'any' else 'team' end);
    execute format('create policy %I on horsegpt.%I for insert to authenticated with check (created_by = (select auth.uid()) and horsegpt.barn_can(barn_id, ''edit''))', t || '_insert', t);
    execute format('create policy %I on horsegpt.%I for update to authenticated using (horsegpt.barn_can(barn_id, ''edit'')) with check (horsegpt.barn_can(barn_id, ''edit''))', t || '_update', t);
    execute format('create policy %I on horsegpt.%I for delete to authenticated using (horsegpt.barn_can(barn_id, ''edit''))', t || '_delete', t);
  end loop;
end $$;

-- Horse tables: the horse's care access decides, per area.
do $$ declare r record; begin
  for r in select * from (values ('care_records', 'area_code'), ('medication_plans', '''health'''), ('feed_plans', '''feed''')) v(t, area) loop
    execute format('create policy %I on horsegpt.%I for select to authenticated using (horsegpt.can_see_horse(animal_id, %s))', r.t || '_select', r.t, r.area);
    execute format('create policy %I on horsegpt.%I for insert to authenticated with check (created_by = (select auth.uid()) and horsegpt.can_edit_horse(animal_id, %s))', r.t || '_insert', r.t, r.area);
    execute format('create policy %I on horsegpt.%I for update to authenticated using (horsegpt.can_edit_horse(animal_id, %s)) with check (horsegpt.can_edit_horse(animal_id, %s))', r.t || '_update', r.t, r.area, r.area);
    execute format('create policy %I on horsegpt.%I for delete to authenticated using (horsegpt.can_edit_horse(animal_id, %s))', r.t || '_delete', r.t, r.area);
  end loop;
end $$;

create policy feed_items_select on horsegpt.feed_items for select to authenticated
  using (exists (select 1 from horsegpt.feed_plans p where p.id = plan_id));
create policy feed_items_insert on horsegpt.feed_items for insert to authenticated
  with check (created_by = (select auth.uid()) and exists (select 1 from horsegpt.feed_plans p where p.id = plan_id and horsegpt.can_edit_horse(p.animal_id, 'feed')));
create policy feed_items_update on horsegpt.feed_items for update to authenticated
  using (exists (select 1 from horsegpt.feed_plans p where p.id = plan_id and horsegpt.can_edit_horse(p.animal_id, 'feed')))
  with check (exists (select 1 from horsegpt.feed_plans p where p.id = plan_id and horsegpt.can_edit_horse(p.animal_id, 'feed')));
create policy feed_items_delete on horsegpt.feed_items for delete to authenticated
  using (exists (select 1 from horsegpt.feed_plans p where p.id = plan_id and horsegpt.can_edit_horse(p.animal_id, 'feed')));

-- Ticks: anyone who can see the plan / list may tick (staff without edit rights tick the feed board too).
create policy feed_ticks_select on horsegpt.feed_ticks for select to authenticated
  using (exists (select 1 from horsegpt.feed_plans p where p.id = plan_id));
create policy feed_ticks_insert on horsegpt.feed_ticks for insert to authenticated
  with check (done_by = (select auth.uid()) and exists (select 1 from horsegpt.feed_plans p where p.id = plan_id));
create policy feed_ticks_delete on horsegpt.feed_ticks for delete to authenticated using (done_by = (select auth.uid()));
create policy checklist_ticks_select on horsegpt.checklist_ticks for select to authenticated
  using (exists (select 1 from horsegpt.checklists c where c.id = checklist_id));
create policy checklist_ticks_insert on horsegpt.checklist_ticks for insert to authenticated
  with check (done_by = (select auth.uid()) and exists (select 1 from horsegpt.checklists c where c.id = checklist_id));
create policy checklist_ticks_delete on horsegpt.checklist_ticks for delete to authenticated using (done_by = (select auth.uid()));

create policy provider_horses_select on horsegpt.provider_horses for select to authenticated
  using (horsegpt.can_see_horse(animal_id) and exists (select 1 from horsegpt.providers p where p.id = provider_id));
create policy provider_horses_insert on horsegpt.provider_horses for insert to authenticated
  with check (created_by = (select auth.uid()) and horsegpt.can_edit_horse(animal_id)
              and exists (select 1 from horsegpt.providers p where p.id = provider_id));
create policy provider_horses_update on horsegpt.provider_horses for update to authenticated
  using (horsegpt.can_edit_horse(animal_id)) with check (horsegpt.can_edit_horse(animal_id));
create policy provider_horses_delete on horsegpt.provider_horses for delete to authenticated
  using (horsegpt.can_edit_horse(animal_id));

create policy time_entries_select on horsegpt.time_entries for select to authenticated
  using (user_id = (select auth.uid()) or horsegpt.barn_can(barn_id, 'manage'));
create policy time_entries_insert on horsegpt.time_entries for insert to authenticated
  with check (user_id = (select auth.uid()) and horsegpt.barn_can(barn_id, 'team'));
create policy time_entries_update on horsegpt.time_entries for update to authenticated
  using ((user_id = (select auth.uid()) and horsegpt.barn_can(barn_id, 'team')) or horsegpt.barn_can(barn_id, 'manage'))
  with check ((user_id = (select auth.uid()) and horsegpt.barn_can(barn_id, 'team')) or horsegpt.barn_can(barn_id, 'manage'));
create policy time_entries_delete on horsegpt.time_entries for delete to authenticated
  using (horsegpt.barn_can(barn_id, 'manage'));

create policy training_logs_select on horsegpt.training_logs for select to authenticated
  using (rider_id = (select auth.uid()) or (animal_id is not null and horsegpt.can_see_horse(animal_id, 'training')));
create policy training_logs_insert on horsegpt.training_logs for insert to authenticated
  with check (rider_id = (select auth.uid()) and horsegpt.is_member()
              and (animal_id is null or horsegpt.can_see_horse(animal_id, 'training')));
create policy training_logs_update on horsegpt.training_logs for update to authenticated
  using (rider_id = (select auth.uid()) or (animal_id is not null and horsegpt.can_edit_horse(animal_id, 'training')))
  with check ((rider_id = (select auth.uid()) and (animal_id is null or horsegpt.can_see_horse(animal_id, 'training')))
              or (animal_id is not null and horsegpt.can_edit_horse(animal_id, 'training')));
create policy training_logs_delete on horsegpt.training_logs for delete to authenticated
  using (rider_id = (select auth.uid()) or (animal_id is not null and horsegpt.can_edit_horse(animal_id, 'training')));

create policy video_comments_select on horsegpt.video_comments for select to authenticated
  using (exists (select 1 from horsegpt.training_logs l where l.id = training_log_id));
create policy video_comments_insert on horsegpt.video_comments for insert to authenticated
  with check (author_id = (select auth.uid()) and exists (select 1 from horsegpt.training_logs l where l.id = training_log_id));
create policy video_comments_delete on horsegpt.video_comments for delete to authenticated
  using (author_id = (select auth.uid())
         or exists (select 1 from horsegpt.training_logs l where l.id = training_log_id and l.rider_id = (select auth.uid())));

create policy bookings_select on horsegpt.bookings for select to authenticated
  using (booked_by = (select auth.uid()) or host_user_id = (select auth.uid()) or horsegpt.barn_can(barn_id, 'team'));
create policy bookings_insert on horsegpt.bookings for insert to authenticated
  with check (booked_by = (select auth.uid()) and horsegpt.barn_can(barn_id, 'edit'));
create policy bookings_update on horsegpt.bookings for update to authenticated
  using (horsegpt.barn_can(barn_id, 'edit')) with check (horsegpt.barn_can(barn_id, 'edit'));
create policy bookings_delete on horsegpt.bookings for delete to authenticated
  using (horsegpt.barn_can(barn_id, 'edit'));

create policy expense_splits_select on horsegpt.expense_splits for select to authenticated
  using (exists (select 1 from horsegpt.expenses e where e.id = expense_id));
create policy expense_splits_insert on horsegpt.expense_splits for insert to authenticated
  with check (exists (select 1 from horsegpt.expenses e where e.id = expense_id));
create policy expense_splits_update on horsegpt.expense_splits for update to authenticated
  using (exists (select 1 from horsegpt.expenses e where e.id = expense_id))
  with check (exists (select 1 from horsegpt.expenses e where e.id = expense_id));
create policy expense_splits_delete on horsegpt.expense_splits for delete to authenticated
  using (exists (select 1 from horsegpt.expenses e where e.id = expense_id));

create policy board_plans_select on horsegpt.board_plans for select to authenticated using (horsegpt.barn_can(barn_id, 'money'));
create policy board_plans_insert on horsegpt.board_plans for insert to authenticated
  with check (created_by = (select auth.uid()) and horsegpt.barn_can(barn_id, 'money'));
create policy board_plans_update on horsegpt.board_plans for update to authenticated
  using (horsegpt.barn_can(barn_id, 'money')) with check (horsegpt.barn_can(barn_id, 'money'));
create policy board_plans_delete on horsegpt.board_plans for delete to authenticated using (horsegpt.barn_can(barn_id, 'money'));

create policy client_invoices_select on horsegpt.client_invoices for select to authenticated
  using (horsegpt.barn_can(barn_id, 'money') or (client_user_id = (select auth.uid()) and status <> 'draft' and horsegpt.is_member()));
create policy client_invoices_insert on horsegpt.client_invoices for insert to authenticated
  with check (created_by = (select auth.uid()) and horsegpt.barn_can(barn_id, 'money'));
create policy client_invoices_update on horsegpt.client_invoices for update to authenticated
  using (horsegpt.barn_can(barn_id, 'money')) with check (horsegpt.barn_can(barn_id, 'money'));
create policy client_invoices_delete on horsegpt.client_invoices for delete to authenticated
  using (horsegpt.barn_can(barn_id, 'money') and status = 'draft');

create policy invoice_lines_select on horsegpt.invoice_lines for select to authenticated
  using (exists (select 1 from horsegpt.client_invoices i where i.id = invoice_id));
create policy invoice_lines_insert on horsegpt.invoice_lines for insert to authenticated
  with check (exists (select 1 from horsegpt.client_invoices i where i.id = invoice_id and horsegpt.barn_can(i.barn_id, 'money')));
create policy invoice_lines_update on horsegpt.invoice_lines for update to authenticated
  using (exists (select 1 from horsegpt.client_invoices i where i.id = invoice_id and horsegpt.barn_can(i.barn_id, 'money')))
  with check (exists (select 1 from horsegpt.client_invoices i where i.id = invoice_id and horsegpt.barn_can(i.barn_id, 'money')));
create policy invoice_lines_delete on horsegpt.invoice_lines for delete to authenticated
  using (exists (select 1 from horsegpt.client_invoices i where i.id = invoice_id and horsegpt.barn_can(i.barn_id, 'money')));

create policy client_contracts_select on horsegpt.client_contracts for select to authenticated
  using (horsegpt.barn_can(barn_id, 'manage') or (client_user_id = (select auth.uid()) and status <> 'draft' and horsegpt.is_member()));
create policy client_contracts_insert on horsegpt.client_contracts for insert to authenticated
  with check (created_by = (select auth.uid()) and horsegpt.barn_can(barn_id, 'manage'));
create policy client_contracts_update on horsegpt.client_contracts for update to authenticated
  using (horsegpt.barn_can(barn_id, 'manage')) with check (horsegpt.barn_can(barn_id, 'manage'));
create policy client_contracts_delete on horsegpt.client_contracts for delete to authenticated
  using (horsegpt.barn_can(barn_id, 'manage'));

-- Barn messages: group messages for the barn team, direct messages for the two people. Sending goes through
-- barn_message_send() (checks blocks). The sender may delete their own.
create policy barn_messages_select on horsegpt.barn_messages for select to authenticated
  using (horsegpt.is_member() and (sender_id = (select auth.uid()) or to_user_id = (select auth.uid())
         or (to_user_id is null and horsegpt.barn_can(barn_id, 'team'))));
create policy barn_messages_delete on horsegpt.barn_messages for delete to authenticated
  using (sender_id = (select auth.uid()));

create policy haul_posts_select on horsegpt.haul_posts for select to authenticated
  using (created_by = (select auth.uid())
         or (status = 'open' and horsegpt.is_member() and not horsegpt.blocked_by_me(created_by)
             and not exists (select 1 from horsegpt.blocks b where b.blocker = created_by and b.blocked = (select auth.uid()))));
create policy haul_posts_insert on horsegpt.haul_posts for insert to authenticated
  with check (created_by = (select auth.uid()) and horsegpt.is_member());
create policy haul_posts_update on horsegpt.haul_posts for update to authenticated
  using (created_by = (select auth.uid())) with check (created_by = (select auth.uid()));
create policy haul_posts_delete on horsegpt.haul_posts for delete to authenticated
  using (created_by = (select auth.uid()) or horsegpt.is_admin());

create policy calendar_events_select on horsegpt.calendar_events for select to authenticated
  using (horsegpt.event_can(created_by, barn_id, animal_id, area_code, assignees, visibility, false));
create policy calendar_events_insert on horsegpt.calendar_events for insert to authenticated
  with check (created_by = (select auth.uid()) and horsegpt.is_member()
              and horsegpt.event_can(created_by, barn_id, animal_id, area_code, '{}', visibility, true));
create policy calendar_events_update on horsegpt.calendar_events for update to authenticated
  using (horsegpt.event_can(created_by, barn_id, animal_id, area_code, '{}', visibility, true))
  with check (horsegpt.event_can(created_by, barn_id, animal_id, area_code, '{}', visibility, true));
create policy calendar_events_delete on horsegpt.calendar_events for delete to authenticated
  using (horsegpt.event_can(created_by, barn_id, animal_id, area_code, '{}', visibility, true));

create policy calendar_occurrences_select on horsegpt.calendar_occurrences for select to authenticated
  using (exists (select 1 from horsegpt.calendar_events e where e.id = event_id));

create policy event_reminders_select on horsegpt.event_reminders for select to authenticated using (user_id = (select auth.uid()));
create policy event_reminders_insert on horsegpt.event_reminders for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from horsegpt.calendar_events e where e.id = event_id));
create policy event_reminders_delete on horsegpt.event_reminders for delete to authenticated using (user_id = (select auth.uid()));

create policy care_notifications_select on horsegpt.care_notifications for select to authenticated
  using (user_id = (select auth.uid()));

create policy notification_prefs_select on horsegpt.care_notification_prefs for select to authenticated using (user_id = (select auth.uid()));
create policy notification_prefs_insert on horsegpt.care_notification_prefs for insert to authenticated
  with check (user_id = (select auth.uid()) and horsegpt.is_member());
create policy notification_prefs_update on horsegpt.care_notification_prefs for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy notification_prefs_delete on horsegpt.care_notification_prefs for delete to authenticated using (user_id = (select auth.uid()));

create policy calendar_feeds_select on horsegpt.calendar_feeds for select to authenticated using (user_id = (select auth.uid()));
create policy calendar_feeds_delete on horsegpt.calendar_feeds for delete to authenticated using (user_id = (select auth.uid()));

create policy care_helper_asks_select on horsegpt.care_helper_asks for select to authenticated using (user_id = (select auth.uid()));
create policy care_helper_asks_insert on horsegpt.care_helper_asks for insert to authenticated
  with check (user_id = (select auth.uid()) and horsegpt.is_member()
              and (animal_id is null or horsegpt.can_see_horse(animal_id, area_code)));
create policy care_helper_asks_update on horsegpt.care_helper_asks for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and (animal_id is null or horsegpt.can_see_horse(animal_id, area_code)));
create policy care_helper_asks_delete on horsegpt.care_helper_asks for delete to authenticated using (user_id = (select auth.uid()));

-- Existing tables: people with care access may read the horse's row (even a private horse), and barn members may
-- read their barn's page (even a private one). These ADD to the existing read rules; nothing else changes.
create policy animals_select_care on horsegpt.animals for select to authenticated
  using (horsegpt.can_see_horse(id));
create policy profiles_select_barn on horsegpt.profiles for select to authenticated
  using (kind in ('farm', 'business') and horsegpt.barn_can(id, 'any'));

-- ===========================================================================
-- 6. TRIGGERS
-- ===========================================================================
create or replace function horsegpt.keep_created_by()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.created_by := old.created_by;
  new.created_at := old.created_at;
  return new;
end $$;

create or replace function horsegpt.bump_version()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.version := old.version + 1;
  return new;
end $$;

do $$ declare t text; begin
  foreach t in array array['providers', 'provider_horses', 'care_records', 'barn_places', 'place_assignments',
    'turnout_groups', 'medication_plans', 'feed_plans', 'feed_items', 'inventory_items', 'equipment', 'trips',
    'checklists', 'booking_slots', 'expenses', 'board_plans', 'client_invoices', 'client_contracts', 'sales_leads',
    'haul_posts', 'calendar_events'] loop
    execute format('create trigger %I before update on horsegpt.%I for each row execute function horsegpt.keep_created_by()', t || '_keep_created_by', t);
  end loop;
  foreach t in array array['area_helpers', 'helper_rules', 'providers', 'care_records', 'medication_plans', 'feed_plans',
    'inventory_items', 'equipment', 'trips', 'checklists', 'expenses', 'client_invoices', 'client_contracts', 'sales_leads',
    'calendar_events', 'calendar_occurrences', 'training_logs', 'care_notification_prefs'] loop
    execute format('create trigger %I before update on horsegpt.%I for each row execute function horsegpt.touch_updated_at()', t || '_touch', t);
  end loop;
end $$;
create trigger care_records_version before update on horsegpt.care_records
  for each row execute function horsegpt.bump_version();
create trigger calendar_events_version before update on horsegpt.calendar_events
  for each row execute function horsegpt.bump_version();

-- Assignees must be people who belong with the item (the maker, someone with access, or a member of the barn).
create or replace function horsegpt.check_assignees()
returns trigger language plpgsql security definer set search_path = '' as $$
declare a uuid;
begin
  foreach a in array coalesce(new.assignees, '{}') loop
    if not (a = new.created_by
            or horsegpt._event_can(a, new.created_by, new.barn_id, new.animal_id, new.area_code, '{}', new.visibility, false)
            or (new.barn_id is not null and new.visibility = 'shared' and horsegpt._barn_access(a, new.barn_id, 'any'))) then
      raise exception 'HG_BAD_ASSIGNEE: assign only people on this barn or horse' using errcode = '22023';
    end if;
  end loop;
  return new;
end $$;
create trigger calendar_events_assignees before insert or update of assignees, barn_id, animal_id, area_code, visibility
  on horsegpt.calendar_events for each row execute function horsegpt.check_assignees();

-- A client owner or bill payer must be on the barn team.
create or replace function horsegpt.check_barn_horse()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.client_user_id is not null and not horsegpt._barn_access(new.client_user_id, new.barn_id, 'any') then
    raise exception 'HG_NOT_ON_TEAM: invite the client to the barn first' using errcode = '22023';
  end if;
  if new.billpayer_user_id is not null and not horsegpt._barn_access(new.billpayer_user_id, new.barn_id, 'any') then
    raise exception 'HG_NOT_ON_TEAM: invite the bill payer to the barn first' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger barn_horses_check before insert or update on horsegpt.barn_horses
  for each row execute function horsegpt.check_barn_horse();

-- A rider page on a log or booking must be one the signed-in person manages (parents manage youth rider pages).
create or replace function horsegpt.check_rider_profile()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.rider_profile_id is not null and not exists (
       select 1 from horsegpt.profiles p
       where p.id = new.rider_profile_id and p.kind = 'rider' and p.owner_id = (select auth.uid())) then
    raise exception 'HG_RIDER_PAGE: pick a rider page you manage' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger training_logs_rider_check before insert or update of rider_profile_id on horsegpt.training_logs
  for each row execute function horsegpt.check_rider_profile();
create trigger bookings_rider_check before insert or update of rider_profile_id on horsegpt.bookings
  for each row execute function horsegpt.check_rider_profile();

-- Places must belong to the same barn; a horse put in a stall must be at that barn.
create or replace function horsegpt.check_place_barn()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.place_id is not null and not exists (
       select 1 from horsegpt.barn_places p where p.id = new.place_id and p.barn_id = new.barn_id) then
    raise exception 'HG_PLACE: that place is not at this barn' using errcode = '22023';
  end if;
  if tg_table_name = 'place_assignments' then
    if not horsegpt.animal_in_barn((to_jsonb(new) ->> 'animal_id')::uuid, new.barn_id) then
      raise exception 'HG_NOT_AT_BARN: add the horse to the barn first' using errcode = '22023';
    end if;
  end if;
  return new;
end $$;
create trigger place_assignments_check before insert or update on horsegpt.place_assignments
  for each row execute function horsegpt.check_place_barn();
create trigger turnout_groups_check before insert or update on horsegpt.turnout_groups
  for each row execute function horsegpt.check_place_barn();
create trigger booking_slots_check before insert or update on horsegpt.booking_slots
  for each row execute function horsegpt.check_place_barn();
create trigger bookings_place_check before insert or update on horsegpt.bookings
  for each row execute function horsegpt.check_place_barn();

-- Invoices, contracts and board plans go only to a client who is on the barn team.
create or replace function horsegpt.check_client_on_team()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt._barn_access(new.client_user_id, new.barn_id, 'any') then
    raise exception 'HG_NOT_ON_TEAM: invite the client to the barn first' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger client_invoices_client_check before insert or update of client_user_id, barn_id on horsegpt.client_invoices
  for each row execute function horsegpt.check_client_on_team();
create trigger client_contracts_client_check before insert or update of client_user_id, barn_id on horsegpt.client_contracts
  for each row execute function horsegpt.check_client_on_team();
create trigger board_plans_client_check before insert or update of client_user_id, barn_id on horsegpt.board_plans
  for each row execute function horsegpt.check_client_on_team();

-- At most 20 hauling posts a day per member.
create or replace function horsegpt.guard_haul_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from horsegpt.haul_posts h
      where h.created_by = new.created_by and h.created_at > now() - interval '1 day') >= 20 then
    raise exception 'HG_RATE_LIMIT: 20 hauling posts a day; try again tomorrow' using errcode = '54000';
  end if;
  return new;
end $$;
create trigger haul_posts_limit before insert on horsegpt.haul_posts
  for each row execute function horsegpt.guard_haul_limit();

-- Arena (and other place) time cannot be double-booked outside a shared slot.
create or replace function horsegpt.booking_no_overlap()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'confirmed' and new.place_id is not null and new.slot_id is null and exists (
       select 1 from horsegpt.bookings b
       where b.place_id = new.place_id and b.id <> new.id and b.status = 'confirmed'
         and tstzrange(b.starts_at, b.ends_at) && tstzrange(new.starts_at, new.ends_at)) then
    raise exception 'HG_TAKEN: that place is already booked then' using errcode = '23P01';
  end if;
  return new;
end $$;
create trigger bookings_no_overlap before insert or update on horsegpt.bookings
  for each row execute function horsegpt.booking_no_overlap();

-- ===========================================================================
-- 7. FUNCTIONS (RPCs). "invoker" functions run with the caller's own row rules.
-- ===========================================================================

-- ---- barns and teams -------------------------------------------------------
create or replace function horsegpt.my_barns()
returns table (barn_id uuid, name text, slug text, my_role text, acts_for_owner boolean,
               can_see_health boolean, can_see_money boolean, can_edit boolean)
language sql stable security definer set search_path = '' as $$
  select p.id, p.name, p.slug, 'owner', true, true, true, true
  from horsegpt.profiles p
  where p.owner_id = (select auth.uid()) and p.kind in ('farm', 'business') and horsegpt.is_member()
  union all
  select p.id, p.name, p.slug, m.role, m.acts_for_owner, m.can_see_health, m.can_see_money, m.can_edit
  from horsegpt.barn_members m join horsegpt.profiles p on p.id = m.barn_id
  where m.user_id = (select auth.uid()) and m.accepted_at is not null and m.removed_at is null
    and horsegpt._barn_access((select auth.uid()), m.barn_id, 'any');
$$;

-- Every horse I have care access to (own, shared with me, or at a barn I am on), with my access level.
create or replace function horsegpt.my_care_horses(p_barn uuid default null)
returns table (animal_id uuid, name text, barn_name text, owner_id uuid, is_mine boolean, barn_id uuid,
               barn_label text, access text)
language sql stable security definer set search_path = '' as $$
  with me as (select (select auth.uid()) as uid),
  cand as (
    select a.id from horsegpt.animals a, me where a.owner_id = me.uid
    union select s.animal_id from horsegpt.horse_shares s, me where s.user_id = me.uid and s.revoked_at is null
    union select bh.animal_id from horsegpt.barn_horses bh where bh.ended_on is null and horsegpt.barn_can(bh.barn_id, 'any')
    union select a.id from horsegpt.animals a where a.farm_id is not null and horsegpt.barn_can(a.farm_id, 'any'))
  select a.id, a.name, a.barn_name, a.owner_id, a.owner_id = me.uid, b.barn_id, b.label,
         case when a.owner_id = me.uid then 'owner'
              when horsegpt._horse_can(me.uid, a.id, null, true) then 'edit' else 'view' end
  from cand join horsegpt.animals a on a.id = cand.id cross join me
  left join lateral (
    select x.barn_id, p.name as label
    from (select bh.barn_id from horsegpt.barn_horses bh where bh.animal_id = a.id and bh.ended_on is null
          union select a.farm_id where a.farm_id is not null) x
    join horsegpt.profiles p on p.id = x.barn_id
    order by (x.barn_id = p_barn) desc nulls last limit 1) b on true
  where horsegpt._horse_can(me.uid, a.id, null, false)
    and (p_barn is null or horsegpt.animal_in_barn(a.id, p_barn))
  order by coalesce(a.barn_name, a.name);
$$;

-- The barn's team list (owner, managers, staff and trainers see it).
create or replace function horsegpt.barn_team(p_barn uuid)
returns table (member_id uuid, user_id uuid, display_name text, role text, can_see_health boolean, can_see_money boolean,
               can_edit boolean, all_horses boolean, horse_ids uuid[], acts_for_owner boolean, accepted_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not horsegpt.barn_can(p_barn, 'team') then
    raise exception 'HG_NOT_ALLOWED: only the barn team sees the team list' using errcode = '42501';
  end if;
  return query
    select null::uuid, p.owner_id, a.first_name || ' ' || left(a.last_name, 1) || '.', 'owner', true, true, true, true,
           '{}'::uuid[], true, p.created_at
    from horsegpt.profiles p join horsegpt.accounts a on a.user_id = p.owner_id where p.id = p_barn
    union all
    select m.id, m.user_id, a.first_name || ' ' || left(a.last_name, 1) || '.', m.role, m.can_see_health, m.can_see_money,
           m.can_edit, m.all_horses, m.horse_ids, m.acts_for_owner, m.accepted_at
    from horsegpt.barn_members m join horsegpt.accounts a on a.user_id = m.user_id
    where m.barn_id = p_barn and m.removed_at is null and m.accepted_at is not null;
end $$;

-- Invite someone to a barn (with a role and switches) or to one horse. Link works once, for that email, for 7 days.
create or replace function horsegpt.care_invite_create(p_email text, p_role text, p_barn uuid default null,
  p_animal uuid default null, p_can_see_health boolean default true, p_can_see_money boolean default false,
  p_can_edit boolean default false, p_all_horses boolean default true, p_horse_ids uuid[] default '{}',
  p_label text default null)
returns table (id uuid, code text, expires_at timestamptz)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare v_me uuid := (select auth.uid()); v_email text := lower(btrim(p_email)); v_id uuid; v_h uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'HG_BAD_EMAIL: type the email of the person you are inviting' using errcode = '22023';
  end if;
  if (p_barn is null) = (p_animal is null) then
    raise exception 'HG_TARGET: invite to a barn or to one horse' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.care_invites i where i.created_by = v_me and i.created_at > now() - interval '1 day') >= 50 then
    raise exception 'HG_INVITE_LIMIT: 50 team invites a day; try again tomorrow' using errcode = '54000';
  end if;
  if p_barn is not null then
    if p_role not in ('manager', 'staff', 'client', 'vet', 'farrier', 'trainer') then
      raise exception 'HG_BAD_ROLE: pick manager, staff, client, vet, farrier or trainer' using errcode = '22023';
    end if;
    if not horsegpt._barn_access(v_me, p_barn, 'manage') then
      raise exception 'HG_NOT_ALLOWED: only the barn owner or a manager can invite' using errcode = '42501';
    end if;
    if (coalesce(p_can_see_money, false) or p_role = 'manager') and not horsegpt._barn_access(v_me, p_barn, 'owner') then
      raise exception 'HG_OWNER_ONLY: only the barn owner can give money access or add a manager' using errcode = '42501';
    end if;
    foreach v_h in array coalesce(p_horse_ids, '{}') loop
      if not horsegpt.animal_in_barn(v_h, p_barn) then
        raise exception 'HG_NOT_AT_BARN: every horse must be at this barn' using errcode = '22023';
      end if;
    end loop;
  else
    if not exists (select 1 from horsegpt.animals a where a.id = p_animal and a.owner_id = v_me) then
      raise exception 'HG_NOT_ALLOWED: only the horse owner can share this horse' using errcode = '42501';
    end if;
    if p_role not in ('vet', 'farrier', 'trainer', 'family', 'staff', 'client', 'manager', 'other') then
      raise exception 'HG_BAD_ROLE: pick a role' using errcode = '22023';
    end if;
  end if;
  insert into horsegpt.care_invites (barn_id, animal_id, role, can_see_health, can_see_money, can_edit, all_horses,
                                     horse_ids, label, invitee_email_hash, created_by)
  values (p_barn, p_animal, p_role, coalesce(p_can_see_health, true), coalesce(p_can_see_money, false),
          coalesce(p_can_edit, false), case when p_role = 'client' then false else coalesce(p_all_horses, true) end,
          coalesce(p_horse_ids, '{}'), nullif(left(btrim(coalesce(p_label, '')), 80), ''), horsegpt.email_hash(v_email), v_me)
  returning care_invites.id into v_id;
  return query select i.id, i.code, i.expires_at from horsegpt.care_invites i where i.id = v_id;
end $$;

-- What the accept screen shows (only to the invited email).
create or replace function horsegpt.care_invite_peek(p_code text)
returns table (target text, target_name text, role text, inviter_name text, status text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare v_inv horsegpt.care_invites%rowtype; v_email text;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into v_inv from horsegpt.care_invites i where i.code = p_code;
  select u.email into v_email from auth.users u where u.id = (select auth.uid());
  if not found or v_inv.id is null or v_inv.invitee_email_hash <> horsegpt.email_hash(coalesce(v_email, '')) then
    return query select 'none'::text, null::text, null::text, null::text, 'unknown'::text; return;
  end if;
  return query
    select case when v_inv.barn_id is not null then 'barn' else 'horse' end,
           coalesce((select p.name from horsegpt.profiles p where p.id = v_inv.barn_id),
                    (select coalesce(an.barn_name, an.name) from horsegpt.animals an where an.id = v_inv.animal_id)),
           v_inv.role,
           (select a.first_name || ' ' || left(a.last_name, 1) || '.' from horsegpt.accounts a where a.user_id = v_inv.created_by),
           case when v_inv.revoked_at is not null then 'revoked' when v_inv.used_at is not null then 'used'
                when v_inv.expires_at < now() then 'expired' else 'ok' end;
end $$;

create or replace function horsegpt.care_invite_accept(p_code text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_inv horsegpt.care_invites%rowtype; v_email text;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into v_inv from horsegpt.care_invites i where i.code = p_code for update;
  if not found or v_inv.revoked_at is not null or v_inv.used_at is not null or v_inv.expires_at < now() then
    raise exception 'HG_INVITE_INVALID: this invite link is used, expired or turned off' using errcode = '22023';
  end if;
  select u.email into v_email from auth.users u where u.id = v_me;
  if v_inv.invitee_email_hash <> horsegpt.email_hash(coalesce(v_email, '')) then
    raise exception 'HG_INVITE_EMAIL: this invite is for a different email address' using errcode = '42501';
  end if;
  if v_inv.barn_id is not null then
    if exists (select 1 from horsegpt.profiles p where p.id = v_inv.barn_id and p.owner_id = v_me) then
      raise exception 'HG_OWN_BARN: you already own this barn' using errcode = '22023';
    end if;
    insert into horsegpt.barn_members (barn_id, user_id, role, can_see_health, can_see_money, can_edit, all_horses,
                                       horse_ids, invited_by, invited_at, accepted_at)
    values (v_inv.barn_id, v_me, v_inv.role, v_inv.can_see_health, v_inv.can_see_money, v_inv.can_edit,
            v_inv.all_horses, v_inv.horse_ids, v_inv.created_by, v_inv.created_at, now())
    on conflict (barn_id, user_id) do update
      set role = excluded.role, can_see_health = excluded.can_see_health, can_see_money = excluded.can_see_money,
          can_edit = excluded.can_edit, all_horses = excluded.all_horses, horse_ids = excluded.horse_ids,
          invited_by = excluded.invited_by, accepted_at = now(), removed_at = null, acts_for_owner = false;
    if v_inv.role = 'client' and cardinality(v_inv.horse_ids) > 0 then
      update horsegpt.barn_horses bh
         set client_user_id = coalesce(bh.client_user_id, v_me), billpayer_user_id = coalesce(bh.billpayer_user_id, v_me)
       where bh.barn_id = v_inv.barn_id and bh.animal_id = any (v_inv.horse_ids);
    end if;
  else
    if exists (select 1 from horsegpt.animals a where a.id = v_inv.animal_id and a.owner_id = v_me) then
      raise exception 'HG_OWN_HORSE: you already own this horse' using errcode = '22023';
    end if;
    insert into horsegpt.horse_shares (animal_id, user_id, role, can_see_health, can_see_money, can_edit, granted_by)
    values (v_inv.animal_id, v_me, v_inv.role, v_inv.can_see_health, v_inv.can_see_money, v_inv.can_edit, v_inv.created_by)
    on conflict (animal_id, user_id) do update
      set role = excluded.role, can_see_health = excluded.can_see_health, can_see_money = excluded.can_see_money,
          can_edit = excluded.can_edit, granted_by = excluded.granted_by, revoked_at = null, expires_at = null;
  end if;
  update horsegpt.care_invites set used_by = v_me, used_at = now() where id = v_inv.id;
  return jsonb_build_object('barn_id', v_inv.barn_id, 'animal_id', v_inv.animal_id, 'role', v_inv.role);
end $$;

-- Change a team member's role or switches. Money, manager role: barn owner (or someone acting for the owner).
-- "Acts for owner": the real barn owner only.
create or replace function horsegpt.barn_member_update(p_member uuid, p_role text default null,
  p_can_see_health boolean default null, p_can_see_money boolean default null, p_can_edit boolean default null,
  p_all_horses boolean default null, p_horse_ids uuid[] default null, p_acts_for_owner boolean default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); m horsegpt.barn_members%rowtype; v_owner boolean; v_true_owner boolean;
begin
  select * into m from horsegpt.barn_members where id = p_member for update;
  if not found or not horsegpt._barn_access(v_me, m.barn_id, 'manage') or m.user_id = v_me then
    raise exception 'HG_NOT_ALLOWED: only the barn owner or a manager can change the team' using errcode = '42501';
  end if;
  v_owner := horsegpt._barn_access(v_me, m.barn_id, 'owner');
  v_true_owner := exists (select 1 from horsegpt.profiles p where p.id = m.barn_id and p.owner_id = v_me);
  if not v_owner and (m.role = 'manager' or m.acts_for_owner or p_role = 'manager'
                      or (p_can_see_money is not null and p_can_see_money <> m.can_see_money)) then
    raise exception 'HG_OWNER_ONLY: only the barn owner can change managers or money access' using errcode = '42501';
  end if;
  if p_acts_for_owner is not null and p_acts_for_owner <> m.acts_for_owner and not v_true_owner then
    raise exception 'HG_OWNER_ONLY: only the barn owner can let someone act for them' using errcode = '42501';
  end if;
  if p_role is not null and p_role not in ('manager', 'staff', 'client', 'vet', 'farrier', 'trainer') then
    raise exception 'HG_BAD_ROLE: pick a role' using errcode = '22023';
  end if;
  update horsegpt.barn_members
     set role = coalesce(p_role, role), can_see_health = coalesce(p_can_see_health, can_see_health),
         can_see_money = coalesce(p_can_see_money, can_see_money), can_edit = coalesce(p_can_edit, can_edit),
         all_horses = coalesce(p_all_horses, all_horses), horse_ids = coalesce(p_horse_ids, horse_ids),
         acts_for_owner = coalesce(p_acts_for_owner, acts_for_owner)
   where id = p_member;
end $$;

-- Remove someone from the barn (or leave it yourself).
create or replace function horsegpt.barn_member_remove(p_member uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); m horsegpt.barn_members%rowtype;
begin
  select * into m from horsegpt.barn_members where id = p_member for update;
  if not found then raise exception 'HG_NOT_FOUND: no such team member' using errcode = '22023'; end if;
  if m.user_id <> v_me then
    if not horsegpt._barn_access(v_me, m.barn_id, 'manage')
       or ((m.role = 'manager' or m.acts_for_owner) and not horsegpt._barn_access(v_me, m.barn_id, 'owner')) then
      raise exception 'HG_NOT_ALLOWED: only the barn owner or a manager can remove people' using errcode = '42501';
    end if;
  end if;
  update horsegpt.barn_members set removed_at = now(), acts_for_owner = false where id = p_member;
end $$;

-- ---- care records ------------------------------------------------------------
-- Add a care record; if a next-due or expiry date is given, put it on the calendar with my reminders.
create or replace function horsegpt.care_record_add(p_animal uuid, p_area text, p_kind text,
  p_occurred_on date default current_date, p_details jsonb default '{}'::jsonb, p_title text default null,
  p_next_due_on date default null, p_expires_on date default null, p_remind_minutes int[] default '{}',
  p_provider uuid default null, p_client_ref uuid default null, p_tz text default 'UTC')
returns jsonb language plpgsql volatile set search_path = '' as $$
declare v_rec uuid; v_ev uuid; v_due date := coalesce(p_next_due_on, p_expires_on); v_name text; m int;
begin
  if p_client_ref is not null then
    select r.id, r.calendar_event_id into v_rec, v_ev from horsegpt.care_records r where r.client_ref = p_client_ref;
    if v_rec is not null then return jsonb_build_object('record_id', v_rec, 'event_id', v_ev, 'duplicate', true); end if;
  end if;
  select k.name into v_name from horsegpt.care_record_kinds k where k.kind = p_kind and k.area_code = p_area;
  if v_name is null then raise exception 'HG_BAD_KIND: that record type does not belong to this area' using errcode = '22023'; end if;
  insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on, title, details, provider_id, next_due_on,
                                     expires_on, client_ref)
  values (p_animal, p_area, p_kind, coalesce(p_occurred_on, current_date), nullif(btrim(coalesce(p_title, '')), ''),
          coalesce(p_details, '{}'::jsonb), p_provider, p_next_due_on, p_expires_on, p_client_ref)
  returning id into v_rec;
  if v_due is not null then
    insert into horsegpt.calendar_events (animal_id, area_code, kind, title, starts_at, all_day, tz, record_kind, provider_id,
                                          source_table, source_id)
    values (p_animal, p_area, case when p_next_due_on is not null then 'due' else 'expires' end,
            left(coalesce(nullif(btrim(coalesce(p_title, '')), ''), v_name) ||
                 case when p_next_due_on is not null then ' due' else ' expires' end, 200),
            v_due::timestamp at time zone coalesce(nullif(p_tz, ''), 'UTC'), true, coalesce(nullif(p_tz, ''), 'UTC'),
            case when p_next_due_on is not null then p_kind end, p_provider, 'care_records', v_rec)
    returning id into v_ev;
    update horsegpt.care_records set calendar_event_id = v_ev where id = v_rec;
    foreach m in array coalesce(p_remind_minutes, '{}') loop
      insert into horsegpt.event_reminders (event_id, user_id, minutes_before) values (v_ev, (select auth.uid()), m)
      on conflict do nothing;
    end loop;
  end if;
  return jsonb_build_object('record_id', v_rec, 'event_id', v_ev, 'duplicate', false);
end $$;

-- Merge fields into a record's details (two people editing different fields both keep their change).
-- Pass the version you loaded to refuse a stale save instead.
create or replace function horsegpt.care_record_patch(p_id uuid, p_patch jsonb, p_expected_version int default null)
returns int language plpgsql volatile set search_path = '' as $$
declare v int;
begin
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'HG_BAD_PATCH: send an object of fields' using errcode = '22023';
  end if;
  update horsegpt.care_records set details = details || p_patch
   where id = p_id and (p_expected_version is null or version = p_expected_version)
  returning version into v;
  if v is null then
    if exists (select 1 from horsegpt.care_records where id = p_id) and p_expected_version is not null then
      raise exception 'HG_STALE: someone changed this record; reload and try again' using errcode = '40001';
    end if;
    raise exception 'HG_NOT_FOUND: record not found or not yours to change' using errcode = '42501';
  end if;
  return v;
end $$;

-- A medication plan: every dose goes on the calendar until the last one, each with a reminder.
create or replace function horsegpt.medication_plan_create(p_animal uuid, p_drug text, p_starts_at timestamptz,
  p_doses int, p_every_hours int default 24, p_dose numeric default null, p_dose_unit text default null,
  p_route text default null, p_notes text default null, p_tz text default 'UTC', p_remind_minutes int default 0,
  p_prescribed_by uuid default null)
returns jsonb language plpgsql volatile set search_path = '' as $$
declare v_plan uuid; v_ev uuid; v_tz text := coalesce(nullif(p_tz, ''), 'UTC');
begin
  if p_doses is null or p_doses < 1 or p_doses > 1000 then
    raise exception 'HG_DOSES: give between 1 and 1000 doses' using errcode = '22023';
  end if;
  if p_every_hours is null or p_every_hours < 1 then raise exception 'HG_EVERY: how many hours apart?' using errcode = '22023'; end if;
  insert into horsegpt.medication_plans (animal_id, drug, dose, dose_unit, route, every_hours, dose_count, starts_at, ends_on,
                                         prescribed_by, notes)
  values (p_animal, btrim(p_drug), p_dose, p_dose_unit, p_route, p_every_hours, p_doses, p_starts_at,
          ((p_starts_at + make_interval(hours => p_every_hours * (p_doses - 1))) at time zone v_tz)::date, p_prescribed_by, p_notes)
  returning id into v_plan;
  insert into horsegpt.calendar_events (animal_id, area_code, kind, title, notes, starts_at, tz, repeat_freq, repeat_interval,
                                        repeat_count, record_kind, provider_id, source_table, source_id)
  values (p_animal, 'health', 'medication',
          left(btrim(p_drug) || coalesce(' ' || p_dose::text || coalesce(' ' || p_dose_unit, ''), ''), 200), p_notes,
          p_starts_at, v_tz,
          case when p_every_hours % 24 = 0 then 'daily' else 'hourly' end,
          case when p_every_hours % 24 = 0 then p_every_hours / 24 else p_every_hours end,
          p_doses, 'medication_dose', p_prescribed_by, 'medication_plans', v_plan)
  returning id into v_ev;
  update horsegpt.medication_plans set calendar_event_id = v_ev where id = v_plan;
  if p_remind_minutes is not null then
    insert into horsegpt.event_reminders (event_id, user_id, minutes_before) values (v_ev, (select auth.uid()), p_remind_minutes);
  end if;
  return jsonb_build_object('plan_id', v_plan, 'event_id', v_ev);
end $$;

-- A feed change, one calendar step per day (day 1 .. day N).
create or replace function horsegpt.feed_change_create(p_animal uuid, p_from text, p_to text, p_start date,
  p_days int default 10, p_tz text default 'UTC', p_at time default '07:00')
returns uuid language plpgsql volatile set search_path = '' as $$
declare v_ev uuid; v_tz text := coalesce(nullif(p_tz, ''), 'UTC');
begin
  if p_days is null or p_days < 1 or p_days > 60 then raise exception 'HG_DAYS: 1 to 60 days' using errcode = '22023'; end if;
  insert into horsegpt.calendar_events (animal_id, area_code, kind, title, starts_at, tz, repeat_freq, repeat_count, record_kind)
  values (p_animal, 'feed', 'feed_change', left('Feed change: ' || btrim(p_from) || ' to ' || btrim(p_to), 200),
          (p_start + coalesce(p_at, '07:00'::time)) at time zone v_tz, v_tz, 'daily', p_days, 'feed_change')
  returning id into v_ev;
  return v_ev;
end $$;

-- ---- the calendar engine ------------------------------------------------------
-- Every date of one item between p_from and p_to (repeat rules worked out in the item's own time zone).
create or replace function horsegpt._occurrences(p_start timestamptz, p_end timestamptz, p_tz text, p_freq text,
  p_interval int, p_byday smallint[], p_count int, p_until date, p_from timestamptz, p_to timestamptz)
returns table (occurs_at timestamptz, occurs_end timestamptz, idx int)
language plpgsql stable set search_path = '' as $$
declare
  v_tz text := coalesce(nullif(p_tz, ''), 'UTC');
  v_dur interval := coalesce(p_end - p_start, interval '0');
  v_loc timestamp;
  v_iv int := greatest(coalesce(p_interval, 1), 1);
  v_lim timestamptz := p_to;
  v_step bigint; v_k int; v_t timestamptz; v_days int[]; v_ws date; v_c0 int; v_d int; v_n int; v_i int; v_nb int;
  v_guard int := 0;
begin
  if p_start is null or p_from is null or p_to is null or p_from >= p_to then return; end if;
  begin
    v_loc := p_start at time zone v_tz;
  exception when others then
    v_tz := 'UTC'; v_loc := p_start at time zone 'UTC';
  end;
  if p_until is not null then v_lim := least(v_lim, (p_until + 1)::timestamp at time zone v_tz); end if;
  if coalesce(p_freq, 'none') = 'none' then
    if p_start < p_to and p_start + v_dur >= p_from then
      occurs_at := p_start; occurs_end := p_start + v_dur; idx := 1; return next;
    end if;
    return;
  end if;
  if p_freq in ('hourly', 'daily') or (p_freq = 'weekly' and coalesce(cardinality(p_byday), 0) = 0) then
    v_step := case p_freq when 'hourly' then v_iv * 3600 when 'daily' then v_iv * 86400 else v_iv * 7 * 86400 end;
    v_k := greatest(0, floor(extract(epoch from (p_from - v_dur - p_start)) / v_step)::int - 1);
    loop
      exit when p_count is not null and v_k >= p_count;
      if p_freq = 'hourly' then
        v_t := p_start + make_interval(secs => v_k::double precision * v_step);
      else
        v_t := (v_loc + make_interval(days => (v_k * (v_step / 86400))::int)) at time zone v_tz;
      end if;
      exit when v_t >= v_lim;
      if v_t + v_dur >= p_from then
        occurs_at := v_t; occurs_end := v_t + v_dur; idx := v_k + 1; return next;
      end if;
      v_k := v_k + 1; v_guard := v_guard + 1;
      exit when v_guard > 5000;
    end loop;
  elsif p_freq = 'weekly' then
    select array_agg(distinct d::int order by d::int) into v_days from unnest(p_byday) d;
    v_nb := cardinality(v_days);
    v_ws := v_loc::date - extract(dow from v_loc)::int;
    select count(*) into v_c0 from unnest(v_days) d where v_ws + d >= v_loc::date;
    v_k := greatest(0, floor(extract(epoch from (p_from - v_dur - p_start)) / (v_iv * 7 * 86400.0))::int - 1);
    <<weeks>>
    loop
      v_n := 0;
      foreach v_d in array v_days loop
        continue when v_k = 0 and v_ws + v_d < v_loc::date;
        v_n := v_n + 1;
        v_i := case when v_k = 0 then v_n else v_c0 + (v_k - 1) * v_nb + v_n end;
        exit weeks when p_count is not null and v_i > p_count;
        v_t := ((v_ws + v_k * 7 * v_iv + v_d) + v_loc::time) at time zone v_tz;
        exit weeks when v_t >= v_lim;
        if v_t + v_dur >= p_from then
          occurs_at := v_t; occurs_end := v_t + v_dur; idx := v_i; return next;
        end if;
      end loop;
      v_k := v_k + 1; v_guard := v_guard + 1;
      exit when v_guard > 3000;
    end loop;
  else
    v_k := 0;
    loop
      exit when p_count is not null and v_k >= p_count;
      v_t := (v_loc + case when p_freq = 'monthly' then make_interval(months => v_k * v_iv)
                           else make_interval(years => v_k * v_iv) end) at time zone v_tz;
      exit when v_t >= v_lim;
      if v_t + v_dur >= p_from then
        occurs_at := v_t; occurs_end := v_t + v_dur; idx := v_k + 1; return next;
      end if;
      v_k := v_k + 1; v_guard := v_guard + 1;
      exit when v_guard > 3000;
    end loop;
  end if;
end $$;

-- The one calendar: every item I can see between two times, repeats worked out, filtered by barn / horse / area.
create or replace function horsegpt.calendar_range(p_from timestamptz, p_to timestamptz, p_barn uuid default null,
  p_animals uuid[] default null, p_areas text[] default null)
returns table (event_id uuid, occurs_at timestamptz, ends_at timestamptz, original_at timestamptz, occurrence_no int,
  title text, kind text, area_code text, area_name text, area_icon text, area_color text, animal_id uuid,
  animal_name text, barn_id uuid, status text, all_day boolean, repeat_freq text, assignees uuid[], record_kind text,
  notes text)
language plpgsql stable set search_path = '' as $$
#variable_conflict use_column
begin
  if p_from is null or p_to is null or p_to <= p_from or p_to - p_from > interval '400 days' then
    raise exception 'HG_RANGE: pick a range of up to 400 days' using errcode = '22023';
  end if;
  return query
  with ev as (
    select e.* from horsegpt.calendar_events e
    where e.status <> 'cancelled'
      and (p_barn is null or e.barn_id = p_barn or (e.animal_id is not null and horsegpt.animal_in_barn(e.animal_id, p_barn)))
      and (p_animals is null or e.animal_id = any (p_animals))
      and (p_areas is null or e.area_code = any (p_areas))
      and ((e.starts_at < p_to and (e.repeat_freq <> 'none' or coalesce(e.ends_at, e.starts_at) >= p_from))
           or exists (select 1 from horsegpt.calendar_occurrences m
                      where m.event_id = e.id and m.moved_to >= p_from and m.moved_to < p_to))
  ), occ0 as (
    select ev.id as eid, o.occurs_at as oat, o.idx as oidx
    from ev cross join lateral horsegpt._occurrences(ev.starts_at, ev.ends_at, ev.tz, ev.repeat_freq, ev.repeat_interval,
         ev.repeat_byday, ev.repeat_count, ev.repeat_until, p_from, p_to) o
    union all
    select m.event_id, m.occurs_at, null::int from horsegpt.calendar_occurrences m
    where m.moved_to >= p_from and m.moved_to < p_to and m.event_id in (select ev.id from ev)
  ), occ as (
    select occ0.eid, occ0.oat, max(occ0.oidx) as oidx from occ0 group by occ0.eid, occ0.oat
  )
  select ev.id, coalesce(co.moved_to, occ.oat), coalesce(co.moved_to, occ.oat) + coalesce(ev.ends_at - ev.starts_at, interval '0'),
         occ.oat, occ.oidx, ev.title, ev.kind, ev.area_code, ma.name, ma.icon, ma.color, ev.animal_id,
         (select coalesce(a.barn_name, a.name) from horsegpt.animals a where a.id = ev.animal_id), ev.barn_id,
         coalesce(co.status, case when ev.repeat_freq = 'none' and ev.status in ('done', 'skipped') then ev.status else 'open' end),
         ev.all_day, ev.repeat_freq, ev.assignees, ev.record_kind, coalesce(co.note, ev.notes)
  from occ join ev on ev.id = occ.eid
  join horsegpt.management_areas ma on ma.code = ev.area_code
  left join horsegpt.calendar_occurrences co on co.event_id = occ.eid and co.occurs_at = occ.oat
  where co.moved_to is null or (co.moved_to >= p_from and co.moved_to < p_to)
  order by 2, ev.title;
end $$;

-- Today: what is overdue (last 14 days), due today, and later this week, overdue first.
-- Daily and hourly repeats (chores, doses) never pile up as overdue.
create or replace function horsegpt.care_today(p_day date default null, p_tz text default 'UTC', p_barn uuid default null)
returns table (bucket text, event_id uuid, occurs_at timestamptz, original_at timestamptz, occurrence_no int, title text,
  kind text, area_code text, area_name text, area_icon text, area_color text, animal_id uuid, animal_name text,
  barn_id uuid, status text, all_day boolean, assignees uuid[], record_kind text)
language plpgsql stable set search_path = '' as $$
#variable_conflict use_column
declare v_tz text := coalesce(nullif(p_tz, ''), 'UTC'); v_day date; v_start timestamptz;
begin
  v_day := coalesce(p_day, (now() at time zone v_tz)::date);
  v_start := v_day::timestamp at time zone v_tz;
  return query
    select b.bucket, r.event_id, r.occurs_at, r.original_at, r.occurrence_no, r.title, r.kind, r.area_code, r.area_name,
           r.area_icon, r.area_color, r.animal_id, r.animal_name, r.barn_id, r.status, r.all_day, r.assignees, r.record_kind
    from horsegpt.calendar_range(v_start - interval '14 days', v_start + interval '8 days', p_barn) r
    cross join lateral (select case when r.occurs_at < v_start then 'overdue'
                                    when r.occurs_at < v_start + interval '1 day' then 'today'
                                    else 'this_week' end as bucket) b
    where b.bucket <> 'overdue' or (r.status = 'open' and r.repeat_freq not in ('hourly', 'daily'))
    order by case b.bucket when 'overdue' then 0 when 'today' then 1 else 2 end, r.occurs_at;
end $$;

-- Due-soon list across all my horses (open items, next p_days days; daily chores left out).
create or replace function horsegpt.care_due_soon(p_days int default 30, p_barn uuid default null)
returns table (event_id uuid, occurs_at timestamptz, title text, area_code text, area_name text, area_icon text,
               area_color text, animal_id uuid, animal_name text, barn_id uuid)
language sql stable set search_path = '' as $$
  select r.event_id, r.occurs_at, r.title, r.area_code, r.area_name, r.area_icon, r.area_color, r.animal_id, r.animal_name, r.barn_id
  from horsegpt.calendar_range(now(), now() + make_interval(days => greatest(1, least(coalesce(p_days, 30), 365))), p_barn) r
  where r.status = 'open' and r.repeat_freq not in ('hourly', 'daily')
  order by r.occurs_at limit 300;
$$;

-- Each horse with its overdue and due-today counts and its next item (Today screen).
create or replace function horsegpt.care_horse_status(p_day date default null, p_tz text default 'UTC', p_barn uuid default null)
returns table (animal_id uuid, name text, overdue int, due_today int, next_title text, next_at timestamptz)
language sql stable set search_path = '' as $$
  with t as (select * from horsegpt.care_today(p_day, p_tz, p_barn))
  select h.animal_id, coalesce(h.barn_name, h.name),
         (select count(*)::int from t where t.animal_id = h.animal_id and t.bucket = 'overdue'),
         (select count(*)::int from t where t.animal_id = h.animal_id and t.bucket = 'today' and t.status = 'open'),
         (select t.title from t where t.animal_id = h.animal_id and t.status = 'open' and t.bucket <> 'overdue' order by t.occurs_at limit 1),
         (select t.occurs_at from t where t.animal_id = h.animal_id and t.status = 'open' and t.bucket <> 'overdue' order by t.occurs_at limit 1)
  from horsegpt.my_care_horses(p_barn) h;
$$;

-- All areas screen: each of the 21 areas with what is coming up in 30 days, the next item, and records on file.
create or replace function horsegpt.areas_overview(p_barn uuid default null, p_animal uuid default null)
returns table (code text, name text, sort int, icon text, color text, what_it_covers text, helper_name text,
               upcoming_30 int, next_title text, next_at timestamptz, records int, set_up boolean)
language sql stable set search_path = '' as $$
  with r as (
    select * from horsegpt.calendar_range(now(), now() + interval '30 days', p_barn,
                                          case when p_animal is null then null else array[p_animal] end)
    where status = 'open' and repeat_freq not in ('hourly', 'daily')),
  c as (
    select cr.area_code, count(*)::int n from horsegpt.care_records cr
    where (p_animal is null or cr.animal_id = p_animal)
      and (p_barn is null or horsegpt.animal_in_barn(cr.animal_id, p_barn))
    group by cr.area_code)
  select ma.code, ma.name, ma.sort, ma.icon, ma.color, ma.what_it_covers, h.helper_name,
         (select count(*)::int from r where r.area_code = ma.code),
         (select r.title from r where r.area_code = ma.code order by r.occurs_at limit 1),
         (select r.occurs_at from r where r.area_code = ma.code order by r.occurs_at limit 1),
         coalesce(c.n, 0),
         coalesce(c.n, 0) > 0 or exists (select 1 from r where r.area_code = ma.code)
  from horsegpt.management_areas ma
  left join horsegpt.area_helpers h on h.area_code = ma.code
  left join c on c.area_code = ma.code
  where ma.active
  order by ma.sort;
$$;

-- Mark one date of an item done / skip / move / reopen. "Done" writes the care record (record_kind) for the horse,
-- and for "next one N days after done" items books the next one. Assignees may complete their own items.
create or replace function horsegpt.calendar_complete(p_event uuid, p_occurs_at timestamptz default null,
  p_action text default 'done', p_move_to timestamptz default null, p_note text default null,
  p_details jsonb default '{}'::jsonb, p_client_ref uuid default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); e horsegpt.calendar_events%rowtype; v_at timestamptz; v_rec uuid; v_next uuid;
        v_status text; v_next_start timestamptz; v_note text := nullif(left(btrim(coalesce(p_note, '')), 1000), '');
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_action not in ('done', 'skip', 'move', 'reopen') then
    raise exception 'HG_BAD_ACTION: done, skip, move or reopen' using errcode = '22023';
  end if;
  if p_client_ref is not null and exists (select 1 from horsegpt.calendar_occurrences o where o.client_ref = p_client_ref) then
    return jsonb_build_object('event_id', p_event, 'duplicate', true);
  end if;
  select * into e from horsegpt.calendar_events where id = p_event for update;
  if not found or not horsegpt._event_can(v_me, e.created_by, e.barn_id, e.animal_id, e.area_code, e.assignees, e.visibility, false) then
    raise exception 'HG_NOT_FOUND: no such calendar item' using errcode = '42501';
  end if;
  if not (v_me = any (e.assignees)
          or horsegpt._event_can(v_me, e.created_by, e.barn_id, e.animal_id, e.area_code, '{}', e.visibility, true)) then
    raise exception 'HG_NOT_ALLOWED: you can see this item but not change it' using errcode = '42501';
  end if;
  v_at := coalesce(p_occurs_at, e.starts_at);
  if not exists (select 1 from horsegpt._occurrences(e.starts_at, e.ends_at, e.tz, e.repeat_freq, e.repeat_interval,
                   e.repeat_byday, e.repeat_count, e.repeat_until, v_at, v_at + interval '1 second') o where o.occurs_at = v_at) then
    raise exception 'HG_NO_SUCH_DATE: this item does not fall on that date' using errcode = '22023';
  end if;
  if p_action = 'move' then
    if p_move_to is null then raise exception 'HG_MOVE_TO: pick the new date' using errcode = '22023'; end if;
    insert into horsegpt.calendar_occurrences (event_id, occurs_at, moved_to, note, client_ref)
    values (e.id, v_at, p_move_to, v_note, p_client_ref)
    on conflict (event_id, occurs_at) do update set moved_to = excluded.moved_to, note = coalesce(excluded.note, calendar_occurrences.note);
    update horsegpt.care_notifications set status = 'cancelled'
     where event_id = e.id and occurs_at = v_at and status in ('pending', 'due');
    return jsonb_build_object('event_id', e.id, 'occurs_at', v_at, 'moved_to', p_move_to);
  end if;
  if p_action = 'reopen' then
    update horsegpt.calendar_occurrences set status = 'open', done_by = null, done_at = null where event_id = e.id and occurs_at = v_at;
    if e.repeat_freq = 'none' then
      update horsegpt.calendar_events set status = 'open', done_at = null, done_by = null where id = e.id;
    end if;
    return jsonb_build_object('event_id', e.id, 'occurs_at', v_at, 'status', 'open');
  end if;
  v_status := case when p_action = 'done' then 'done' else 'skipped' end;
  if v_status = 'done' and e.record_kind is not null and e.animal_id is not null then
    insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on, title, details, provider_id, calendar_event_id, created_by)
    values (e.animal_id, e.area_code, e.record_kind, (now() at time zone e.tz)::date, e.title,
            coalesce(p_details, '{}'::jsonb) || jsonb_build_object('from_calendar', true, 'scheduled_for', v_at)
              || case when v_note is null then '{}'::jsonb else jsonb_build_object('note', v_note) end,
            e.provider_id, e.id, v_me)
    returning id into v_rec;
  end if;
  insert into horsegpt.calendar_occurrences (event_id, occurs_at, status, note, done_by, done_at, record_id, client_ref)
  values (e.id, v_at, v_status, v_note, v_me, now(), v_rec, p_client_ref)
  on conflict (event_id, occurs_at) do update
    set status = excluded.status, note = coalesce(excluded.note, calendar_occurrences.note), done_by = excluded.done_by,
        done_at = excluded.done_at, record_id = coalesce(excluded.record_id, calendar_occurrences.record_id);
  if e.repeat_freq = 'none' then
    update horsegpt.calendar_events set status = v_status, done_at = now(), done_by = v_me where id = e.id;
    if v_status = 'done' and e.repeat_after_done_days is not null then
      v_next_start := (((now() at time zone e.tz)::date + e.repeat_after_done_days) + (e.starts_at at time zone e.tz)::time)
                      at time zone e.tz;
      insert into horsegpt.calendar_events (created_by, barn_id, animal_id, area_code, kind, title, notes, starts_at, ends_at,
        all_day, tz, repeat_after_done_days, record_kind, assignees, visibility, provider_id, place_id, equipment_id,
        source_table, source_id)
      values (e.created_by, e.barn_id, e.animal_id, e.area_code, e.kind, e.title, e.notes, v_next_start,
              v_next_start + (e.ends_at - e.starts_at), e.all_day, e.tz, e.repeat_after_done_days, e.record_kind,
              e.assignees, e.visibility, e.provider_id, e.place_id, e.equipment_id, 'calendar_events', e.id)
      returning id into v_next;
      insert into horsegpt.event_reminders (event_id, user_id, minutes_before, channel)
      select v_next, r.user_id, r.minutes_before, r.channel from horsegpt.event_reminders r where r.event_id = e.id;
      if v_rec is not null then
        update horsegpt.care_records set next_due_on = (v_next_start at time zone e.tz)::date where id = v_rec;
      end if;
    end if;
  end if;
  update horsegpt.care_notifications set status = 'cancelled'
   where event_id = e.id and occurs_at = v_at and status in ('pending', 'due');
  return jsonb_build_object('event_id', e.id, 'occurs_at', v_at, 'status', v_status, 'record_id', v_rec, 'next_event_id', v_next);
end $$;

-- Set my reminders on an item (replaces my earlier ones): e.g. {1440, 10080} = a day before and a week before.
create or replace function horsegpt.calendar_set_reminders(p_event uuid, p_minutes int[], p_channel text default 'app')
returns int language plpgsql volatile set search_path = '' as $$
declare m int; n int := 0;
begin
  if not exists (select 1 from horsegpt.calendar_events e where e.id = p_event) then
    raise exception 'HG_NOT_FOUND: no such calendar item' using errcode = '42501';
  end if;
  if coalesce(p_channel, 'app') not in ('app', 'email') then
    raise exception 'HG_CHANNEL: app or email (text messages are not on yet)' using errcode = '22023';
  end if;
  delete from horsegpt.event_reminders where event_id = p_event and user_id = (select auth.uid()) and channel = coalesce(p_channel, 'app');
  foreach m in array coalesce(p_minutes, '{}') loop
    insert into horsegpt.event_reminders (event_id, user_id, minutes_before, channel)
    values (p_event, (select auth.uid()), m, coalesce(p_channel, 'app')) on conflict do nothing;
    n := n + 1;
  end loop;
  return n;
end $$;

-- In-app reminders that are due now (and safety / overdue invoice notices).
create or replace function horsegpt.my_reminders(p_limit int default 50)
returns table (id uuid, kind text, title text, event_id uuid, occurs_at timestamptz, ref_id uuid, due_at timestamptz, status text)
language sql stable set search_path = '' as $$
  select n.id, n.kind, n.title, n.event_id, n.occurs_at, n.ref_id, n.due_at, n.status
  from horsegpt.care_notifications n
  where n.user_id = (select auth.uid()) and n.channel = 'app' and n.status in ('due', 'sent')
  order by n.due_at desc limit greatest(1, least(coalesce(p_limit, 50), 200));
$$;

create or replace function horsegpt.reminder_dismiss(p_id uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  update horsegpt.care_notifications set status = 'seen'
   where id = p_id and user_id = (select auth.uid()) and status in ('due', 'sent', 'pending');
end $$;

-- Scheduled job (every 5 minutes): queue reminders for the next day, mark due ones, cancel ones for dates already
-- done, mark invoices overdue, and raise overdue safety check-ins.
create or replace function horsegpt.care_tick()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v_new int; v_cancel int; v_due int; v_inv int; v_safe int;
begin
  insert into horsegpt.care_notifications (user_id, kind, channel, reminder_id, event_id, occurs_at, title, due_at)
  select r.user_id, 'care_due', r.channel, r.id, e.id, o.occurs_at,
         left(coalesce((select coalesce(a.barn_name, a.name) || ': ' from horsegpt.animals a where a.id = e.animal_id), '') || e.title, 300),
         o.occurs_at - make_interval(mins => r.minutes_before)
  from horsegpt.event_reminders r
  join horsegpt.calendar_events e on e.id = r.event_id
  cross join lateral horsegpt._occurrences(e.starts_at, e.ends_at, e.tz, e.repeat_freq, e.repeat_interval, e.repeat_byday,
       e.repeat_count, e.repeat_until, now() - interval '1 hour' + make_interval(mins => r.minutes_before),
       now() + interval '26 hours' + make_interval(mins => r.minutes_before)) o
  where e.status = 'open'
    and o.occurs_at - make_interval(mins => r.minutes_before) >= now() - interval '1 hour'
    and not exists (select 1 from horsegpt.calendar_occurrences co
                    where co.event_id = e.id and co.occurs_at = o.occurs_at and (co.status <> 'open' or co.moved_to is not null))
    and horsegpt._event_can(r.user_id, e.created_by, e.barn_id, e.animal_id, e.area_code, e.assignees, e.visibility, false)
  on conflict do nothing;
  get diagnostics v_new = row_count;

  update horsegpt.care_notifications n set status = 'cancelled'
   where n.status in ('pending', 'due') and n.event_id is not null
     and (exists (select 1 from horsegpt.calendar_occurrences co
                  where co.event_id = n.event_id and co.occurs_at = n.occurs_at and (co.status <> 'open' or co.moved_to is not null))
          or exists (select 1 from horsegpt.calendar_events e where e.id = n.event_id and e.status <> 'open'));
  get diagnostics v_cancel = row_count;

  update horsegpt.care_notifications set status = 'due', marked_due_at = now()
   where status = 'pending' and due_at <= now();
  get diagnostics v_due = row_count;

  with o as (
    update horsegpt.client_invoices i set status = 'overdue'
     where i.status = 'sent' and i.due_on < current_date
    returning i.id, i.barn_id, i.client_user_id, i.number)
  insert into horsegpt.care_notifications (user_id, kind, channel, ref_id, title, due_at, status, marked_due_at)
  select u.uid, 'invoice_overdue', 'app', o.id, left('Invoice ' || coalesce(o.number, '') || ' is overdue', 300), now(), 'due', now()
  from o join horsegpt.profiles p on p.id = o.barn_id
  cross join lateral (values (p.owner_id), (o.client_user_id)) u(uid)
  on conflict do nothing;
  get diagnostics v_inv = row_count;

  v_safe := horsegpt_lockbox.safety_tick();
  return jsonb_build_object('queued', v_new, 'cancelled', v_cancel, 'due', v_due, 'invoice_notices', v_inv, 'safety_alerts', v_safe);
end $$;

-- For the email sender (server only): due email reminders with the address to send to; then mark them sent.
create or replace function horsegpt.reminders_email_batch(p_limit int default 100)
returns table (id uuid, email text, kind text, title text, occurs_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select n.id, u.email, n.kind, n.title, n.occurs_at
  from horsegpt.care_notifications n join auth.users u on u.id = n.user_id
  join horsegpt.accounts a on a.user_id = n.user_id and a.status = 'active'
  where n.status = 'due' and n.channel = 'email'
  order by n.due_at limit greatest(1, least(coalesce(p_limit, 100), 1000));
$$;

create or replace function horsegpt.reminders_mark_sent(p_ids uuid[], p_error text default null)
returns int language plpgsql volatile security definer set search_path = '' as $$
declare n int;
begin
  update horsegpt.care_notifications
     set status = case when p_error is null then 'sent' else 'failed' end, sent_at = now(), error = left(p_error, 500)
   where id = any (p_ids) and status = 'due';
  get diagnostics n = row_count;
  return n;
end $$;

-- Calendar subscription link (Google / Apple Calendar). The token is shown once; only its hash is stored.
create or replace function horsegpt.calendar_feed_create(p_label text default null, p_barn uuid default null,
  p_animals uuid[] default null, p_areas text[] default null)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_token text := translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/=', '-_');
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_barn is not null and not horsegpt.barn_can(p_barn, 'any') then
    raise exception 'HG_NOT_ALLOWED: you are not on that barn' using errcode = '42501';
  end if;
  if (select count(*) from horsegpt.calendar_feeds f where f.user_id = (select auth.uid()) and f.revoked_at is null) >= 10 then
    raise exception 'HG_FEED_LIMIT: 10 calendar links at most; turn one off first' using errcode = '54000';
  end if;
  insert into horsegpt.calendar_feeds (user_id, token_hash, label, barn_id, animal_ids, areas)
  values ((select auth.uid()), encode(extensions.digest(v_token, 'sha256'), 'hex'), nullif(left(btrim(coalesce(p_label, '')), 60), ''),
          p_barn, p_animals, p_areas);
  return v_token;
end $$;

create or replace function horsegpt.calendar_feed_revoke(p_id uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  update horsegpt.calendar_feeds set revoked_at = now() where id = p_id and user_id = (select auth.uid()) and revoked_at is null;
end $$;

-- Server only (the calendar-feed edge function): the feed owner's items for the last 30 and next 365 days.
create or replace function horsegpt.calendar_feed_events(p_token text)
returns table (uid text, title text, description text, starts_at timestamptz, ends_at timestamptz, all_day boolean,
               area_name text, status text)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare f horsegpt.calendar_feeds%rowtype;
begin
  select * into f from horsegpt.calendar_feeds c
  where c.token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex') and c.revoked_at is null;
  if not found or not horsegpt._active(f.user_id) then return; end if;
  update horsegpt.calendar_feeds set last_used_at = now() where id = f.id;
  return query
    select e.id::text || '-' || extract(epoch from o.occurs_at)::bigint::text,
           coalesce((select coalesce(a.barn_name, a.name) || ': ' from horsegpt.animals a where a.id = e.animal_id), '') || e.title,
           coalesce(e.notes, ''), coalesce(co.moved_to, o.occurs_at),
           coalesce(co.moved_to, o.occurs_at) + coalesce(e.ends_at - e.starts_at, interval '0'), e.all_day, ma.name,
           coalesce(co.status, 'open')
    from horsegpt.calendar_events e
    join horsegpt.management_areas ma on ma.code = e.area_code
    cross join lateral horsegpt._occurrences(e.starts_at, e.ends_at, e.tz, e.repeat_freq, e.repeat_interval, e.repeat_byday,
         e.repeat_count, e.repeat_until, now() - interval '30 days', now() + interval '365 days') o
    left join horsegpt.calendar_occurrences co on co.event_id = e.id and co.occurs_at = o.occurs_at
    where e.status <> 'cancelled' and e.starts_at < now() + interval '365 days'
      and (f.barn_id is null or e.barn_id = f.barn_id or (e.animal_id is not null and horsegpt.animal_in_barn(e.animal_id, f.barn_id)))
      and (f.animal_ids is null or e.animal_id = any (f.animal_ids))
      and (f.areas is null or e.area_code = any (f.areas))
      and horsegpt._event_can(f.user_id, e.created_by, e.barn_id, e.animal_id, e.area_code, e.assignees, e.visibility, false)
    order by 4 limit 5000;
end $$;

-- ---- barn daily work -----------------------------------------------------------
create or replace function horsegpt.checklist_tick(p_checklist uuid, p_item_key text, p_date date default current_date,
  p_note text default null, p_something_different boolean default false, p_client_ref uuid default null)
returns boolean language plpgsql volatile set search_path = '' as $$
declare n int;
begin
  if not exists (select 1 from horsegpt.checklists c where c.id = p_checklist
                 and exists (select 1 from jsonb_array_elements(c.items) i where i ->> 'key' = p_item_key)) then
    raise exception 'HG_NOT_FOUND: no such checklist item' using errcode = '22023';
  end if;
  insert into horsegpt.checklist_ticks (checklist_id, item_key, on_date, note, something_different, client_ref)
  values (p_checklist, p_item_key, coalesce(p_date, current_date), nullif(left(btrim(coalesce(p_note, '')), 500), ''),
          coalesce(p_something_different, false), p_client_ref)
  on conflict do nothing;
  get diagnostics n = row_count;
  return n = 1;
end $$;

-- One tap "All done" (with an optional "something was different" note).
create or replace function horsegpt.checklist_all_done(p_checklist uuid, p_date date default current_date,
  p_note text default null, p_something_different boolean default false)
returns int language plpgsql volatile set search_path = '' as $$
declare n int;
begin
  if not exists (select 1 from horsegpt.checklists c where c.id = p_checklist) then
    raise exception 'HG_NOT_FOUND: no such checklist' using errcode = '22023';
  end if;
  insert into horsegpt.checklist_ticks (checklist_id, item_key, on_date, note, something_different)
  select p_checklist, i ->> 'key', coalesce(p_date, current_date), nullif(left(btrim(coalesce(p_note, '')), 500), ''),
         coalesce(p_something_different, false)
  from horsegpt.checklists c, jsonb_array_elements(c.items) i
  where c.id = p_checklist and i ->> 'key' ~ '^[A-Za-z0-9_-]{1,40}$'
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- "1 of 3 done" for each list on a day.
create or replace function horsegpt.checklist_progress(p_barn uuid default null, p_date date default current_date)
returns table (checklist_id uuid, name text, time_of_day text, done int, total int, something_different boolean)
language sql stable set search_path = '' as $$
  select c.id, c.name, c.time_of_day,
         (select count(distinct t.item_key)::int from horsegpt.checklist_ticks t
           where t.checklist_id = c.id and t.on_date = coalesce(p_date, current_date)),
         jsonb_array_length(c.items),
         exists (select 1 from horsegpt.checklist_ticks t
                 where t.checklist_id = c.id and t.on_date = coalesce(p_date, current_date) and t.something_different)
  from horsegpt.checklists c
  where c.active and extract(dow from coalesce(p_date, current_date))::smallint = any (c.days)
    and (p_barn is null or c.barn_id = p_barn)
  order by case c.time_of_day when 'morning' then 1 when 'noon' then 2 when 'evening' then 3 when 'night' then 4 else 5 end, c.name;
$$;

-- The barn feed board: each horse, each feeding, what it gets today, and whether it is ticked.
create or replace function horsegpt.feed_board(p_barn uuid default null, p_date date default current_date)
returns table (animal_id uuid, name text, feeding_time text, plan_id uuid, items jsonb, ticked boolean, ate_all boolean, note text)
language sql stable set search_path = '' as $$
  select h.animal_id, coalesce(h.barn_name, h.name), fp.feeding_time, fp.id,
         coalesce((select jsonb_agg(jsonb_build_object('kind', fi.kind, 'product', fi.product, 'amount', fi.amount,
                                                      'unit', fi.unit, 'soaked', fi.soaked) order by fi.kind, fi.product)
                   from horsegpt.feed_items fi
                   where fi.plan_id = fp.id and (fi.starts_on is null or fi.starts_on <= coalesce(p_date, current_date))
                     and (fi.stops_on is null or fi.stops_on >= coalesce(p_date, current_date))), '[]'::jsonb),
         ft.id is not null, ft.ate_all, ft.note
  from horsegpt.my_care_horses(p_barn) h
  join horsegpt.feed_plans fp on fp.animal_id = h.animal_id
  left join horsegpt.feed_ticks ft on ft.plan_id = fp.id and ft.on_date = coalesce(p_date, current_date)
  order by case fp.feeding_time when 'morning' then 1 when 'noon' then 2 when 'evening' then 3 else 4 end,
           coalesce(h.barn_name, h.name);
$$;

create or replace function horsegpt.feed_tick(p_plan uuid, p_date date default current_date, p_ate_all boolean default null,
  p_note text default null, p_client_ref uuid default null)
returns boolean language plpgsql volatile set search_path = '' as $$
declare n int;
begin
  if not exists (select 1 from horsegpt.feed_plans p where p.id = p_plan) then
    raise exception 'HG_NOT_FOUND: no such feed plan' using errcode = '22023';
  end if;
  insert into horsegpt.feed_ticks (plan_id, on_date, ate_all, note, client_ref)
  values (p_plan, coalesce(p_date, current_date), p_ate_all, nullif(left(btrim(coalesce(p_note, '')), 500), ''), p_client_ref)
  on conflict do nothing;
  get diagnostics n = row_count;
  return n = 1;
end $$;

-- Stock that is down to its reorder point (days left <= reorder days).
create or replace function horsegpt.inventory_low(p_barn uuid default null)
returns table (id uuid, name text, kind text, on_hand numeric, unit text, days_left numeric, reorder_days int)
language sql stable set search_path = '' as $$
  select i.id, i.name, i.kind, i.on_hand, i.unit, i.days_left, i.reorder_days
  from horsegpt.inventory_items i
  where i.days_left is not null and i.days_left <= i.reorder_days and (p_barn is null or i.barn_id = p_barn)
  order by i.days_left;
$$;

create or replace function horsegpt.clock_in(p_barn uuid, p_note text default null, p_client_ref uuid default null)
returns uuid language plpgsql volatile set search_path = '' as $$
declare v_id uuid;
begin
  if exists (select 1 from horsegpt.time_entries t where t.barn_id = p_barn and t.user_id = (select auth.uid()) and t.clock_out is null) then
    raise exception 'HG_ALREADY_IN: you are already clocked in' using errcode = '22023';
  end if;
  insert into horsegpt.time_entries (barn_id, user_id, note, client_ref)
  values (p_barn, (select auth.uid()), nullif(left(btrim(coalesce(p_note, '')), 500), ''), p_client_ref)
  returning id into v_id;
  return v_id;
end $$;

create or replace function horsegpt.clock_out(p_barn uuid)
returns numeric language plpgsql volatile set search_path = '' as $$
declare v numeric;
begin
  update horsegpt.time_entries set clock_out = now()
   where barn_id = p_barn and user_id = (select auth.uid()) and clock_out is null
  returning round(extract(epoch from (clock_out - clock_in)) / 3600.0, 2) into v;
  if v is null then raise exception 'HG_NOT_IN: you are not clocked in' using errcode = '22023'; end if;
  return v;
end $$;

-- Hours per person (managers see everyone; staff see their own).
create or replace function horsegpt.hours_summary(p_barn uuid, p_from date, p_to date)
returns table (user_id uuid, display_name text, entries int, hours numeric)
language sql stable set search_path = '' as $$
  select t.user_id, (select c.display_name from horsegpt.member_card(t.user_id) c), count(*)::int,
         round(sum(extract(epoch from (coalesce(t.clock_out, now()) - t.clock_in))) / 3600.0, 2)
  from horsegpt.time_entries t
  where t.barn_id = p_barn and t.clock_in >= p_from::timestamptz and t.clock_in < (p_to + 1)::timestamptz
  group by t.user_id order by 2;
$$;

-- Book an open slot (lesson, arena time, appointment). Puts it on the calendar for the rider and the host,
-- with a reminder the day before for both.
create or replace function horsegpt.book_slot(p_slot uuid, p_animal uuid default null, p_rider_profile uuid default null,
  p_notes text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); s horsegpt.booking_slots%rowtype; v_b uuid; v_ev uuid;
begin
  select * into s from horsegpt.booking_slots where id = p_slot for update;
  if not found or not horsegpt._barn_access(v_me, s.barn_id, 'any') then
    raise exception 'HG_NOT_FOUND: no such opening' using errcode = '42501';
  end if;
  if not s.is_open or s.starts_at < now() then raise exception 'HG_CLOSED: that time is not open' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.bookings b where b.slot_id = s.id and b.status <> 'cancelled') >= s.capacity then
    raise exception 'HG_FULL: that time is full' using errcode = '22023';
  end if;
  if exists (select 1 from horsegpt.bookings b where b.slot_id = s.id and b.booked_by = v_me and b.status <> 'cancelled') then
    raise exception 'HG_ALREADY: you already booked this time' using errcode = '22023';
  end if;
  if p_animal is not null and not horsegpt._horse_can(v_me, p_animal, 'lessons', false) then
    raise exception 'HG_NOT_ALLOWED: pick a horse you look after' using errcode = '42501';
  end if;
  insert into horsegpt.bookings (barn_id, slot_id, kind, place_id, host_user_id, booked_by, rider_profile_id, animal_id,
                                 starts_at, ends_at, status, notes)
  values (s.barn_id, s.id, s.kind, s.place_id, s.host_user_id, v_me, p_rider_profile, p_animal, s.starts_at, s.ends_at,
          'confirmed', nullif(left(btrim(coalesce(p_notes, '')), 1000), ''))
  returning id into v_b;
  insert into horsegpt.calendar_events (created_by, barn_id, area_code, kind, title, starts_at, ends_at, assignees,
                                        place_id, booking_id, source_table, source_id)
  values (v_me, s.barn_id, case when s.kind = 'arena' then 'barn' else 'lessons' end, s.kind,
          initcap(replace(s.kind, '_', ' ')), s.starts_at, s.ends_at,
          array_remove(array[v_me, s.host_user_id], null), s.place_id, v_b, 'bookings', v_b)
  returning id into v_ev;
  update horsegpt.bookings set calendar_event_id = v_ev where id = v_b;
  insert into horsegpt.event_reminders (event_id, user_id, minutes_before)
  select v_ev, u, 1440 from unnest(array_remove(array[v_me, s.host_user_id], null)) u on conflict do nothing;
  if (select count(*) from horsegpt.bookings b where b.slot_id = s.id and b.status <> 'cancelled') >= s.capacity then
    update horsegpt.booking_slots set is_open = false where id = s.id;
  end if;
  return v_b;
end $$;

create or replace function horsegpt.booking_cancel(p_booking uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); b horsegpt.bookings%rowtype;
begin
  select * into b from horsegpt.bookings where id = p_booking for update;
  if not found or not (b.booked_by = v_me or horsegpt._barn_access(v_me, b.barn_id, 'edit')) then
    raise exception 'HG_NOT_FOUND: no such booking' using errcode = '42501';
  end if;
  update horsegpt.bookings set status = 'cancelled' where id = b.id;
  update horsegpt.calendar_events set status = 'cancelled' where id = b.calendar_event_id;
  if b.slot_id is not null then
    update horsegpt.booking_slots set is_open = true where id = b.slot_id and starts_at > now();
  end if;
end $$;

-- Training analytics by week: rides, minutes, best run time, how it went.
create or replace function horsegpt.training_summary(p_animal uuid default null, p_from date default null, p_to date default null)
returns table (week date, sessions int, minutes int, distance_m numeric, best_run_ms int, avg_how numeric)
language sql stable set search_path = '' as $$
  select date_trunc('week', l.on_date)::date, count(*)::int, coalesce(sum(l.minutes), 0)::int, coalesce(sum(l.distance_m), 0),
         min(l.run_time_ms), round(avg(l.how_it_went), 1)
  from horsegpt.training_logs l
  where (p_animal is null or l.animal_id = p_animal)
    and l.on_date >= coalesce(p_from, current_date - 90) and l.on_date <= coalesce(p_to, current_date)
  group by 1 order by 1;
$$;

-- ---- clients, contracts, money ------------------------------------------------
-- The client owner signs a sent contract in the app (typed name).
create or replace function horsegpt.contract_sign(p_contract uuid, p_signed_name text)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if char_length(btrim(coalesce(p_signed_name, ''))) < 2 then
    raise exception 'HG_NAME: type your full name to sign' using errcode = '22023';
  end if;
  perform set_config('horsegpt.allow_sign', 'on', true);
  update horsegpt.client_contracts set status = 'signed', signed_at = now(), signed_name = left(btrim(p_signed_name), 120)
   where id = p_contract and client_user_id = (select auth.uid()) and status = 'sent' and horsegpt.is_member();
  if not found then raise exception 'HG_NOT_FOUND: no contract waiting for your signature' using errcode = '42501'; end if;
  perform set_config('horsegpt.allow_sign', 'off', true);
end $$;

-- Monthly board billing: one draft invoice per client for the month, with board lines and billable expenses
-- (vet, farrier ...) for their horses that are not billed yet. Returns how many invoices were touched.
create or replace function horsegpt.board_billing_run(p_barn uuid, p_month date default current_date, p_due_days int default 15)
returns int language plpgsql volatile security definer set search_path = '' as $$
declare v_start date := date_trunc('month', coalesce(p_month, current_date))::date; v_end date; v_client uuid; v_inv uuid; n int := 0;
begin
  if not horsegpt.barn_can(p_barn, 'money') then
    raise exception 'HG_NOT_ALLOWED: billing needs money access' using errcode = '42501';
  end if;
  v_end := (v_start + interval '1 month' - interval '1 day')::date;
  for v_client in
    select bp.client_user_id from horsegpt.board_plans bp
    where bp.barn_id = p_barn and bp.starts_on <= v_end and (bp.ends_on is null or bp.ends_on >= v_start)
    union
    select coalesce(bh.billpayer_user_id, bh.client_user_id) from horsegpt.expenses e
    join horsegpt.barn_horses bh on bh.barn_id = e.barn_id and bh.animal_id = e.animal_id
    where e.barn_id = p_barn and e.billable_to_client and e.spent_on between v_start and v_end
      and coalesce(bh.billpayer_user_id, bh.client_user_id) is not null
      and not exists (select 1 from horsegpt.invoice_lines l where l.expense_id = e.id)
  loop
    select i.id into v_inv from horsegpt.client_invoices i
    where i.barn_id = p_barn and i.client_user_id = v_client and i.period_start = v_start and i.status = 'draft' limit 1;
    if v_inv is null then
      if exists (select 1 from horsegpt.client_invoices i where i.barn_id = p_barn and i.client_user_id = v_client
                 and i.period_start = v_start and i.status <> 'void') then
        continue;  -- this month's invoice was already sent
      end if;
      insert into horsegpt.client_invoices (barn_id, client_user_id, period_start, period_end, due_on, created_by)
      values (p_barn, v_client, v_start, v_end, v_end + greatest(0, coalesce(p_due_days, 15)), (select auth.uid()))
      returning id into v_inv;
    end if;
    insert into horsegpt.invoice_lines (invoice_id, animal_id, description, qty, unit_cents, source_kind)
    select v_inv, bp.animal_id, left(bp.description || ' - ' || coalesce(a.barn_name, a.name) || ' - ' || to_char(v_start, 'Mon YYYY'), 200),
           1, bp.monthly_cents, 'board'
    from horsegpt.board_plans bp join horsegpt.animals a on a.id = bp.animal_id
    where bp.barn_id = p_barn and bp.client_user_id = v_client and bp.starts_on <= v_end and (bp.ends_on is null or bp.ends_on >= v_start)
      and not exists (select 1 from horsegpt.invoice_lines l where l.invoice_id = v_inv and l.animal_id = bp.animal_id and l.source_kind = 'board');
    insert into horsegpt.invoice_lines (invoice_id, animal_id, description, qty, unit_cents, source_kind, expense_id, care_record_id)
    select v_inv, e.animal_id,
           left(initcap(e.kind) || coalesce(' - ' || e.vendor, '') || ' - ' || coalesce(a.barn_name, a.name) || ' (' || e.spent_on || ')', 200),
           1, e.amount_cents, 'expense', e.id, e.care_record_id
    from horsegpt.expenses e
    join horsegpt.barn_horses bh on bh.barn_id = e.barn_id and bh.animal_id = e.animal_id
    join horsegpt.animals a on a.id = e.animal_id
    where e.barn_id = p_barn and e.billable_to_client and e.spent_on between v_start and v_end
      and coalesce(bh.billpayer_user_id, bh.client_user_id) = v_client
      and not exists (select 1 from horsegpt.invoice_lines l where l.expense_id = e.id);
    n := n + 1;
    v_inv := null;
  end loop;
  return n;
end $$;

-- Send an invoice: the client can now see it, and its due date goes on the calendar (money area, client assigned).
create or replace function horsegpt.invoice_send(p_invoice uuid, p_due_on date default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare i horsegpt.client_invoices%rowtype; v_ev uuid; v_due date;
begin
  select * into i from horsegpt.client_invoices where id = p_invoice for update;
  if not found or not horsegpt.barn_can(i.barn_id, 'money') then
    raise exception 'HG_NOT_ALLOWED: sending invoices needs money access' using errcode = '42501';
  end if;
  if i.status <> 'draft' then raise exception 'HG_NOT_DRAFT: this invoice was already sent' using errcode = '22023'; end if;
  v_due := coalesce(p_due_on, i.due_on, current_date + 15);
  update horsegpt.client_invoices set status = 'sent', issued_on = current_date, due_on = v_due,
         number = coalesce(number, to_char(current_date, 'YYYYMM') || '-' || upper(left(replace(id::text, '-', ''), 6)))
   where id = i.id;
  insert into horsegpt.calendar_events (created_by, barn_id, area_code, kind, title, starts_at, all_day, assignees,
                                        source_table, source_id)
  values ((select auth.uid()), i.barn_id, 'money', 'invoice_due', 'Invoice due', v_due::timestamp at time zone 'UTC', true,
          array[i.client_user_id], 'client_invoices', i.id)
  returning id into v_ev;
  return v_ev;
end $$;

create or replace function horsegpt.invoice_mark_paid(p_invoice uuid, p_paid_on date default current_date)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare i horsegpt.client_invoices%rowtype;
begin
  select * into i from horsegpt.client_invoices where id = p_invoice for update;
  if not found or not horsegpt.barn_can(i.barn_id, 'money') then
    raise exception 'HG_NOT_ALLOWED: needs money access' using errcode = '42501';
  end if;
  update horsegpt.client_invoices set status = 'paid', paid_on = coalesce(p_paid_on, current_date) where id = i.id;
  update horsegpt.calendar_events set status = 'done', done_at = now(), done_by = (select auth.uid())
   where source_table = 'client_invoices' and source_id = i.id and status = 'open';
end $$;

-- Profit and loss / cost per horse: expenses (split between horses when split) and paid invoice income.
-- Uses the caller's own row rules, so it is empty without money access.
create or replace function horsegpt.money_report(p_barn uuid default null, p_from date default null, p_to date default null)
returns table (animal_id uuid, animal_name text, kind text, expense_cents bigint, income_cents bigint)
language sql stable set search_path = '' as $$
  with ex as (
    select coalesce(s.animal_id, e.animal_id) as animal_id, e.kind, coalesce(s.amount_cents, e.amount_cents) as cents
    from horsegpt.expenses e left join horsegpt.expense_splits s on s.expense_id = e.id
    where (p_barn is null or e.barn_id = p_barn)
      and e.spent_on between coalesce(p_from, date_trunc('year', current_date)::date) and coalesce(p_to, current_date)),
  inc as (
    select l.animal_id, l.source_kind as kind, l.amount_cents as cents
    from horsegpt.invoice_lines l join horsegpt.client_invoices i on i.id = l.invoice_id
    where i.status = 'paid' and (p_barn is null or i.barn_id = p_barn)
      and i.paid_on between coalesce(p_from, date_trunc('year', current_date)::date) and coalesce(p_to, current_date))
  select x.animal_id, (select coalesce(a.barn_name, a.name) from horsegpt.animals a where a.id = x.animal_id), x.kind,
         sum(x.e)::bigint, sum(x.i)::bigint
  from (select animal_id, kind, cents as e, 0 as i from ex union all select animal_id, 'income_' || kind, 0, cents from inc) x
  group by x.animal_id, x.kind order by 2 nulls first, 3;
$$;

-- ---- reports ----------------------------------------------------------------------
-- Rows for a horse's PDF / CSV report (one area or all the caller may see).
create or replace function horsegpt.care_report(p_animal uuid, p_area text default null, p_from date default null, p_to date default null)
returns table (occurred_on date, area_name text, kind_name text, title text, details jsonb, provider_name text,
               next_due_on date, expires_on date, file_paths text[])
language sql stable set search_path = '' as $$
  select r.occurred_on, ma.name, k.name, r.title, r.details, p.name, r.next_due_on, r.expires_on, r.file_paths
  from horsegpt.care_records r
  join horsegpt.management_areas ma on ma.code = r.area_code
  join horsegpt.care_record_kinds k on k.kind = r.kind
  left join horsegpt.providers p on p.id = r.provider_id
  where r.animal_id = p_animal and (p_area is null or r.area_code = p_area)
    and r.occurred_on between coalesce(p_from, '1900-01-01'::date) and coalesce(p_to, '2999-12-31'::date)
  order by r.occurred_on desc, ma.sort;
$$;

-- Breeding report for a mare and year (stallion, date, method, station), for each registry's layout.
create or replace function horsegpt.breeding_report(p_mare uuid, p_year int default null)
returns table (occurred_on date, kind text, stallion_name text, stallion_animal_id text, method text, station text, details jsonb)
language sql stable set search_path = '' as $$
  select r.occurred_on, r.kind, r.details ->> 'stallion_name', r.details ->> 'stallion_animal_id', r.details ->> 'method',
         r.details ->> 'station', r.details
  from horsegpt.care_records r
  where r.animal_id = p_mare and r.area_code = 'breeding'
    and (p_year is null or extract(year from r.occurred_on) = p_year)
  order by r.occurred_on;
$$;

-- Owner / client view: my horses at other people's barns, with their latest updates (no money).
create or replace function horsegpt.my_client_horses()
returns table (animal_id uuid, name text, barn_id uuid, barn_name text, last_update date, recent jsonb)
language sql stable set search_path = '' as $$
  select bh.animal_id, (select coalesce(a.barn_name, a.name) from horsegpt.animals a where a.id = bh.animal_id),
         bh.barn_id, (select p.name from horsegpt.profiles p where p.id = bh.barn_id),
         (select max(r.occurred_on) from horsegpt.care_records r where r.animal_id = bh.animal_id),
         coalesce((select jsonb_agg(x order by x.occurred_on desc) from (
           select r.id, r.area_code, r.kind, r.occurred_on, r.title, r.file_paths, r.details ->> 'note' as note
           from horsegpt.care_records r where r.animal_id = bh.animal_id
           order by r.occurred_on desc, r.created_at desc limit 10) x), '[]'::jsonb)
  from horsegpt.barn_horses bh
  where (bh.client_user_id = (select auth.uid()) or bh.billpayer_user_id = (select auth.uid())) and bh.ended_on is null;
$$;

create or replace function horsegpt.outbreak_alerts_near(p_state text, p_days int default 60)
returns table (id uuid, disease text, state text, county text, reported_on date, title text, source_name text, source_url text)
language sql stable set search_path = '' as $$
  select o.id, o.disease, o.state, o.county, o.reported_on, o.title, o.source_name, o.source_url
  from horsegpt.outbreak_alerts o
  where o.state = upper(p_state) and o.reported_on >= current_date - greatest(1, least(coalesce(p_days, 60), 730))
  order by o.reported_on desc limit 100;
$$;

-- ---- barn messages -------------------------------------------------------------------
create or replace function horsegpt.barn_message_send(p_barn uuid, p_body text, p_to uuid default null, p_animal uuid default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid;
begin
  if not horsegpt._barn_access(v_me, p_barn, 'any') then
    raise exception 'HG_NOT_ALLOWED: you are not on this barn' using errcode = '42501';
  end if;
  if p_to is null then
    if not horsegpt._barn_access(v_me, p_barn, 'team') then
      raise exception 'HG_NOT_ALLOWED: the group chat is for the barn team; send a direct message instead' using errcode = '42501';
    end if;
  else
    if p_to = v_me or not horsegpt._barn_access(p_to, p_barn, 'any') then
      raise exception 'HG_NOT_ON_TEAM: that person is not on this barn' using errcode = '22023';
    end if;
    if exists (select 1 from horsegpt.blocks b where (b.blocker = p_to and b.blocked = v_me) or (b.blocker = v_me and b.blocked = p_to)) then
      raise exception 'HG_BLOCKED: you cannot message this person' using errcode = '42501';
    end if;
  end if;
  if p_animal is not null and not horsegpt._horse_can(v_me, p_animal, null, false) then
    raise exception 'HG_NOT_ALLOWED: pick a horse you look after' using errcode = '42501';
  end if;
  if (select count(*) from horsegpt.barn_messages m where m.sender_id = v_me and m.created_at > now() - interval '1 day') >= 500 then
    raise exception 'HG_RATE_LIMIT: 500 messages a day; try again tomorrow' using errcode = '54000';
  end if;
  insert into horsegpt.barn_messages (barn_id, sender_id, to_user_id, animal_id, body)
  values (p_barn, v_me, p_to, p_animal, left(btrim(p_body), 4000)) returning id into v_id;
  return v_id;
end $$;

-- ---- AI helpers ----------------------------------------------------------------------
-- The next helper question for me. With no area (Today): at most 3 new questions a day; the one already asked
-- today comes back until it is answered or skipped. Skipped questions do not come back in the same session.
create or replace function horsegpt.helper_next_question(p_area text default null, p_session text default null,
  p_animal uuid default null)
returns setof horsegpt.care_helper_asks language plpgsql volatile set search_path = '' as $$
declare v_id uuid; v_today timestamptz := date_trunc('day', now());
begin
  select q.id into v_id from horsegpt.care_helper_asks q
  where q.user_id = (select auth.uid()) and q.status = 'asked' and q.asked_at >= v_today
    and (p_area is null or q.area_code = p_area) and (p_animal is null or q.animal_id = p_animal)
  order by q.priority desc, q.asked_at limit 1;
  if v_id is null then
    if p_area is null and (select count(*) from horsegpt.care_helper_asks q
                           where q.user_id = (select auth.uid()) and q.asked_at >= v_today) >= 3 then
      return;
    end if;
    select q.id into v_id from horsegpt.care_helper_asks q
    where q.user_id = (select auth.uid())
      and (q.status in ('waiting', 'asked')
           or (q.status = 'skipped' and p_session is not null and q.skipped_session is distinct from p_session))
      and (p_area is null or q.area_code = p_area) and (p_animal is null or q.animal_id = p_animal)
    order by q.priority desc, q.created_at limit 1;
    if v_id is null then return; end if;
    update horsegpt.care_helper_asks set status = 'asked', asked_at = now() where id = v_id;
  end if;
  return query select * from horsegpt.care_helper_asks q where q.id = v_id;
end $$;

create or replace function horsegpt.helper_answer(p_id uuid, p_answer jsonb, p_record uuid default null, p_event uuid default null)
returns void language plpgsql volatile set search_path = '' as $$
begin
  if p_record is not null and not exists (select 1 from horsegpt.care_records r where r.id = p_record) then
    raise exception 'HG_NOT_FOUND: record not found' using errcode = '22023';
  end if;
  if p_event is not null and not exists (select 1 from horsegpt.calendar_events e where e.id = p_event) then
    raise exception 'HG_NOT_FOUND: calendar item not found' using errcode = '22023';
  end if;
  update horsegpt.care_helper_asks
     set status = 'answered', answered_at = now(), answer = p_answer, saved_record_id = p_record, saved_event_id = p_event
   where id = p_id and user_id = (select auth.uid());
  if not found then raise exception 'HG_NOT_FOUND: question not found' using errcode = '42501'; end if;
end $$;

create or replace function horsegpt.helper_skip(p_id uuid, p_session text default null)
returns void language plpgsql volatile set search_path = '' as $$
begin
  update horsegpt.care_helper_asks set status = 'skipped', skipped_session = left(p_session, 80)
   where id = p_id and user_id = (select auth.uid()) and status in ('waiting', 'asked', 'skipped');
  if not found then raise exception 'HG_NOT_FOUND: question not found' using errcode = '42501'; end if;
end $$;

-- What the area helper needs to know before it asks anything: the area, the helper's settings and questions, the
-- horse, recent records, what is coming up and overdue, area extras, and which questions were answered / skipped.
-- Runs with the caller's own row rules, so it never shows the AI more than the person could see.
create or replace function horsegpt.area_helper_context(p_area text, p_animal uuid default null, p_session text default null)
returns jsonb language plpgsql stable set search_path = '' as $$
declare ma horsegpt.management_areas%rowtype; v_animals uuid[]; v_extra jsonb := '{}'::jsonb; v jsonb;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into ma from horsegpt.management_areas m where m.code = p_area;
  if not found then raise exception 'HG_BAD_AREA: unknown area' using errcode = '22023'; end if;
  if p_animal is not null then
    if not horsegpt.can_see_horse(p_animal, p_area) then
      raise exception 'HG_NO_ACCESS: you cannot see this horse''s % records', ma.name using errcode = '42501';
    end if;
    v_animals := array[p_animal];
  end if;

  if p_area = 'health' then
    v_extra := jsonb_build_object('active_medications', coalesce((select jsonb_agg(jsonb_build_object(
        'drug', m.drug, 'dose', m.dose, 'unit', m.dose_unit, 'every_hours', m.every_hours, 'starts_at', m.starts_at,
        'ends_on', m.ends_on, 'animal_id', m.animal_id))
      from horsegpt.medication_plans m
      where (p_animal is null or m.animal_id = p_animal) and (m.ends_on is null or m.ends_on >= current_date)), '[]'::jsonb));
  elsif p_area = 'feed' then
    v_extra := jsonb_build_object(
      'feed_plans', coalesce((select jsonb_agg(jsonb_build_object('animal_id', fp.animal_id, 'feeding_time', fp.feeding_time,
          'items', (select coalesce(jsonb_agg(jsonb_build_object('kind', fi.kind, 'product', fi.product, 'amount', fi.amount, 'unit', fi.unit)), '[]'::jsonb)
                    from horsegpt.feed_items fi where fi.plan_id = fp.id and (fi.stops_on is null or fi.stops_on >= current_date))))
        from horsegpt.feed_plans fp where p_animal is null or fp.animal_id = p_animal), '[]'::jsonb),
      'low_stock', coalesce((select jsonb_agg(jsonb_build_object('name', l.name, 'days_left', l.days_left)) from horsegpt.inventory_low() l), '[]'::jsonb));
  elsif p_area = 'training' then
    v_extra := jsonb_build_object('recent_sessions', coalesce((select jsonb_agg(x) from (
        select l.on_date, l.kind, l.minutes, l.what, l.how_it_went, l.run_time_ms, l.animal_id from horsegpt.training_logs l
        where p_animal is null or l.animal_id = p_animal order by l.on_date desc limit 10) x), '[]'::jsonb));
  elsif p_area = 'travel' then
    v_extra := jsonb_build_object('upcoming_trips', coalesce((select jsonb_agg(x) from (
        select t.title, t.leave_on, t.return_on, t.to_states, t.animal_ids from horsegpt.trips t
        where t.leave_on >= current_date and (p_animal is null or p_animal = any (t.animal_ids)) order by t.leave_on limit 5) x), '[]'::jsonb));
  elsif p_area = 'money' then
    v_extra := jsonb_build_object('last_30_days_cents', (select coalesce(sum(e.amount_cents), 0) from horsegpt.expenses e
        where e.spent_on >= current_date - 30 and (p_animal is null or e.animal_id = p_animal)),
      'unpaid_invoices', (select count(*) from horsegpt.client_invoices i where i.status in ('sent', 'overdue')));
  elsif p_area = 'providers' then
    v_extra := jsonb_build_object('pros', coalesce((select jsonb_agg(jsonb_build_object('kind', p.kind, 'name', p.name,
        'books_by', p.books_by)) from horsegpt.providers p
        where p_animal is null or exists (select 1 from horsegpt.provider_horses ph where ph.provider_id = p.id and ph.animal_id = p_animal)), '[]'::jsonb));
  elsif p_area = 'barn' then
    v_extra := jsonb_build_object('places', coalesce((select jsonb_agg(jsonb_build_object('kind', bp.kind, 'name', bp.name))
        from horsegpt.barn_places bp), '[]'::jsonb),
      'turnout_groups', coalesce((select jsonb_agg(jsonb_build_object('name', tg.name, 'days', tg.days, 'animal_ids', tg.animal_ids))
        from horsegpt.turnout_groups tg), '[]'::jsonb));
  elsif p_area = 'lessons' then
    v_extra := jsonb_build_object('upcoming_bookings', coalesce((select jsonb_agg(x) from (
        select b.kind, b.starts_at, b.status from horsegpt.bookings b where b.starts_at >= now() and b.status <> 'cancelled'
        order by b.starts_at limit 10) x), '[]'::jsonb));
  elsif p_area = 'clients' then
    v_extra := jsonb_build_object('contracts', coalesce((select jsonb_agg(jsonb_build_object('kind', c.kind, 'status', c.status,
        'renews_on', c.renews_on)) from horsegpt.client_contracts c where p_animal is null or c.animal_id = p_animal), '[]'::jsonb));
  elsif p_area = 'sales' then
    v_extra := jsonb_build_object('leads_by_status', coalesce((select jsonb_object_agg(s.status, s.n) from (
        select l.status, count(*) n from horsegpt.sales_leads l where p_animal is null or l.animal_id = p_animal group by l.status) s), '{}'::jsonb));
  end if;

  v := jsonb_build_object(
    'area', jsonb_build_object('code', ma.code, 'name', ma.name, 'what_it_covers', ma.what_it_covers,
                               'sensitivity', ma.sensitivity, 'calendar_items', to_jsonb(ma.calendar_items)),
    'helper', (select jsonb_build_object('name', h.helper_name, 'prompt_key', h.prompt_key, 'prompt_text', h.prompt_text,
                                         'sample_question', h.sample_question, 'version', h.version)
               from horsegpt.area_helpers h where h.area_code = p_area and h.active),
    'questions', coalesce((select jsonb_agg(jsonb_build_object('key', r.question_key, 'text', r.question_text, 'chips', r.chips,
                                                               'ask_when', r.ask_when) order by r.sort)
                           from horsegpt.helper_rules r where r.area_code = p_area and r.active), '[]'::jsonb),
    'horse', (select jsonb_build_object('id', a.id, 'name', a.name, 'call_name', a.barn_name, 'breed', a.breed, 'sex', a.sex,
                                        'color', a.color, 'foal_year', a.foal_year, 'sire', a.sire, 'dam', a.dam,
                                        'registry_ref', a.registry_ref)
              from horsegpt.animals a where a.id = p_animal),
    'recent_records', coalesce((select jsonb_agg(x) from (
        select r.id, r.animal_id, r.kind, r.occurred_on, r.title, r.details, r.next_due_on, r.expires_on
        from horsegpt.care_records r
        where r.area_code = p_area and (p_animal is null or r.animal_id = p_animal)
        order by r.occurred_on desc, r.created_at desc limit 15) x), '[]'::jsonb),
    'upcoming', coalesce((select jsonb_agg(x) from (
        select c.event_id, c.occurs_at, c.title, c.animal_id, c.animal_name, c.repeat_freq
        from horsegpt.calendar_range(now(), now() + interval '60 days', null, v_animals, array[p_area]) c
        where c.status = 'open' limit 15) x), '[]'::jsonb),
    'overdue', (select count(*) from horsegpt.calendar_range(now() - interval '30 days', now(), null, v_animals, array[p_area]) c
                where c.status = 'open' and c.repeat_freq not in ('hourly', 'daily')),
    'answered_keys', coalesce((select jsonb_agg(distinct q.question_key) from horsegpt.care_helper_asks q
        where q.user_id = (select auth.uid()) and q.area_code = p_area and q.status = 'answered'
          and (p_animal is null or q.animal_id = p_animal)), '[]'::jsonb),
    'skipped_this_session', coalesce((select jsonb_agg(distinct q.question_key) from horsegpt.care_helper_asks q
        where q.user_id = (select auth.uid()) and q.area_code = p_area and q.status = 'skipped'
          and (p_session is null or q.skipped_session = p_session)), '[]'::jsonb),
    'extra', v_extra);
  return v;
end $$;

-- ---- rider safety check-ins (lockbox) ----------------------------------------------------
create or replace function horsegpt.safety_start(p_expected_back timestamptz, p_watchers uuid[], p_animal uuid default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); w uuid; v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_expected_back is null or p_expected_back <= now() or p_expected_back > now() + interval '2 days' then
    raise exception 'HG_TIME: pick a time back within the next 2 days' using errcode = '22023';
  end if;
  if coalesce(cardinality(p_watchers), 0) not between 1 and 10 then
    raise exception 'HG_WATCHERS: pick 1 to 10 people' using errcode = '22023';
  end if;
  foreach w in array p_watchers loop
    if w = v_me or not horsegpt._active(w) or exists (select 1 from horsegpt.blocks b where b.blocker = w and b.blocked = v_me) then
      raise exception 'HG_WATCHERS: pick members who can be told' using errcode = '22023';
    end if;
  end loop;
  insert into horsegpt_lockbox.safety_checkins (user_id, animal_id, expected_back_at, watcher_ids)
  values (v_me, p_animal, p_expected_back, p_watchers) returning id into v_id;
  return v_id;
end $$;

create or replace function horsegpt.safety_ping(p_id uuid, p_lat double precision, p_lng double precision)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  update horsegpt_lockbox.safety_checkins set last_lat = p_lat, last_lng = p_lng, last_seen_at = now()
   where id = p_id and user_id = (select auth.uid()) and status in ('active', 'overdue', 'alert');
  if not found then raise exception 'HG_NOT_FOUND: no open check-in' using errcode = '42501'; end if;
end $$;

create or replace function horsegpt.safety_done(p_id uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  update horsegpt_lockbox.safety_checkins set status = 'done', ended_at = now()
   where id = p_id and user_id = (select auth.uid()) and status in ('active', 'overdue', 'alert');
  if not found then raise exception 'HG_NOT_FOUND: no open check-in' using errcode = '42501'; end if;
end $$;

-- Phone fall alert or "help now": tell the watchers at once.
create or replace function horsegpt.safety_alert_now(p_id uuid, p_lat double precision default null, p_lng double precision default null)
returns int language plpgsql volatile security definer set search_path = '' as $$
declare c horsegpt_lockbox.safety_checkins%rowtype; n int;
begin
  update horsegpt_lockbox.safety_checkins
     set status = 'alert', alerted_at = now(), last_lat = coalesce(p_lat, last_lat), last_lng = coalesce(p_lng, last_lng),
         last_seen_at = case when p_lat is not null then now() else last_seen_at end
   where id = p_id and user_id = (select auth.uid()) and status in ('active', 'overdue', 'alert')
  returning * into c;
  if not found then raise exception 'HG_NOT_FOUND: no open check-in' using errcode = '42501'; end if;
  insert into horsegpt.care_notifications (user_id, kind, channel, ref_id, title, due_at, status, marked_due_at)
  select w, 'safety', ch, c.id,
         left((select a.first_name || ' ' || left(a.last_name, 1) || '.' from horsegpt.accounts a where a.user_id = c.user_id)
              || ' needs help (alert from their phone)', 300), now(), 'due', now()
  from unnest(c.watcher_ids) w cross join (values ('app'), ('email')) v(ch)
  where ch = 'app' or coalesce((select p.email from horsegpt.care_notification_prefs p where p.user_id = w and p.kind = 'safety'), true)
  on conflict (user_id, kind, ref_id, channel) where ref_id is not null do update set status = 'due', due_at = now(), title = excluded.title;
  get diagnostics n = row_count;
  return n;
end $$;

-- Check-ins I am watching (with last location while it is open).
create or replace function horsegpt.safety_watching()
returns table (id uuid, rider_name text, animal_name text, expected_back_at timestamptz, status text,
               last_lat double precision, last_lng double precision, last_seen_at timestamptz, started_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, a.first_name || ' ' || left(a.last_name, 1) || '.',
         (select coalesce(an.barn_name, an.name) from horsegpt.animals an where an.id = c.animal_id),
         c.expected_back_at, c.status,
         case when c.status in ('active', 'overdue', 'alert') then c.last_lat end,
         case when c.status in ('active', 'overdue', 'alert') then c.last_lng end,
         c.last_seen_at, c.started_at
  from horsegpt_lockbox.safety_checkins c join horsegpt.accounts a on a.user_id = c.user_id
  where (select auth.uid()) = any (c.watcher_ids) and horsegpt.is_member()
    and c.started_at > now() - interval '2 days'
  order by c.started_at desc;
$$;

-- Called by care_tick(): open check-ins past their time become overdue and the watchers are told.
create or replace function horsegpt_lockbox.safety_tick()
returns int language plpgsql volatile security definer set search_path = '' as $$
declare n int;
begin
  with o as (
    update horsegpt_lockbox.safety_checkins set status = 'overdue', alerted_at = now()
     where status = 'active' and expected_back_at < now()
    returning id, user_id, watcher_ids)
  insert into horsegpt.care_notifications (user_id, kind, channel, ref_id, title, due_at, status, marked_due_at)
  select w, 'safety', ch, o.id,
         left((select a.first_name || ' ' || left(a.last_name, 1) || '.' from horsegpt.accounts a where a.user_id = o.user_id)
              || ' is not back from their ride yet', 300), now(), 'due', now()
  from o cross join unnest(o.watcher_ids) w cross join (values ('app'), ('email')) v(ch)
  where ch = 'app' or coalesce((select p.email from horsegpt.care_notification_prefs p where p.user_id = w and p.kind = 'safety'), true)
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;


-- A signature is written only by contract_sign() (the client); nobody else can fill or change it.
create or replace function horsegpt.guard_contract_signature()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (tg_op = 'INSERT' and (new.signed_at is not null or new.signed_name is not null or new.status = 'signed'))
     or (tg_op = 'UPDATE' and (new.signed_at is distinct from old.signed_at or new.signed_name is distinct from old.signed_name
                               or (new.status = 'signed' and old.status <> 'signed'))
         and coalesce(current_setting('horsegpt.allow_sign', true), 'off') <> 'on') then
    raise exception 'HG_SIGNATURE: only the client can sign, in the app' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger client_contracts_signature before insert or update on horsegpt.client_contracts
  for each row execute function horsegpt.guard_contract_signature();

-- ===========================================================================
-- 8. STORAGE: private bucket "care-files" (x-rays, vet papers, hoof photos, contracts, tack photos)
--    Paths:  horse/<animal_id>/<area_code>/<file>   follows the horse's care access for that area
--            barn/<barn_id>/<file>                  barn team reads, people with edit write
--            contract/<contract_id>/<file>          barn owner/managers; the client reads once sent
--            user/<user_id>/<file>                  only that member
-- ===========================================================================
create or replace function horsegpt.care_file_can(p_name text, p_write boolean)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare f text[] := string_to_array(coalesce(p_name, ''), '/'); v_me uuid := (select auth.uid()); v_id uuid;
begin
  if v_me is null or cardinality(f) < 3 or f[2] !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     or not horsegpt._active(v_me) then
    return false;
  end if;
  v_id := f[2]::uuid;
  if f[1] = 'horse' then
    return cardinality(f) >= 4 and exists (select 1 from horsegpt.management_areas m where m.code = f[3])
       and horsegpt._horse_can(v_me, v_id, f[3], p_write);
  elsif f[1] = 'barn' then
    return horsegpt._barn_access(v_me, v_id, case when p_write then 'edit' else 'team' end);
  elsif f[1] = 'contract' then
    return exists (select 1 from horsegpt.client_contracts c where c.id = v_id
                   and (horsegpt._barn_access(v_me, c.barn_id, 'manage')
                        or (not p_write and c.client_user_id = v_me and c.status <> 'draft')));
  elsif f[1] = 'user' then
    return v_id = v_me;
  end if;
  return false;
end $$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('care-files', 'care-files', false, 26214400,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf', 'video/mp4', 'video/quicktime'])
on conflict (id) do nothing;

create policy horsegpt_care_files_select on storage.objects for select to authenticated
  using (bucket_id = 'care-files' and horsegpt.care_file_can(name, false));
create policy horsegpt_care_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'care-files' and horsegpt.care_file_can(name, true));
create policy horsegpt_care_files_update on storage.objects for update to authenticated
  using (bucket_id = 'care-files' and horsegpt.care_file_can(name, true))
  with check (bucket_id = 'care-files' and horsegpt.care_file_can(name, true));
create policy horsegpt_care_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'care-files' and horsegpt.care_file_can(name, true));

-- ===========================================================================
-- 9. SCHEDULED JOB: care_tick() every 5 minutes (only where pg_cron exists; live HorseGPT APP has it)
-- ===========================================================================
do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.unschedule(j.jobid) from cron.job j where j.jobname = 'horsegpt-care-tick';
    perform cron.schedule('horsegpt-care-tick', '*/5 * * * *', 'select horsegpt.care_tick()');
  end if;
end $$;

-- ===========================================================================
-- 10. GRANTS (row rules still decide rows). anon gets nothing.
-- ===========================================================================
grant select on horsegpt.management_areas, horsegpt.care_record_kinds, horsegpt.area_helpers, horsegpt.helper_rules,
  horsegpt.outbreak_alerts to authenticated;
grant insert, update, delete on horsegpt.management_areas, horsegpt.care_record_kinds, horsegpt.area_helpers,
  horsegpt.helper_rules, horsegpt.outbreak_alerts to authenticated;
grant select on horsegpt.barn_members, horsegpt.calendar_occurrences, horsegpt.care_notifications to authenticated;
grant select, update (revoked_at) on horsegpt.care_invites to authenticated;
grant select, insert, delete on horsegpt.barn_horses to authenticated;
grant update (client_user_id, billpayer_user_id, ended_on) on horsegpt.barn_horses to authenticated;
grant select, insert, delete on horsegpt.horse_shares to authenticated;
grant update (role, can_see_health, can_see_money, can_edit, expires_at, revoked_at) on horsegpt.horse_shares to authenticated;
grant select, insert, update, delete on horsegpt.providers, horsegpt.provider_horses, horsegpt.care_records,
  horsegpt.barn_places, horsegpt.place_assignments, horsegpt.turnout_groups, horsegpt.medication_plans,
  horsegpt.feed_plans, horsegpt.feed_items, horsegpt.inventory_items, horsegpt.equipment, horsegpt.trips,
  horsegpt.checklists, horsegpt.time_entries, horsegpt.training_logs, horsegpt.booking_slots, horsegpt.bookings,
  horsegpt.expenses, horsegpt.expense_splits, horsegpt.board_plans, horsegpt.client_invoices, horsegpt.invoice_lines,
  horsegpt.client_contracts, horsegpt.sales_leads, horsegpt.haul_posts, horsegpt.calendar_events,
  horsegpt.care_notification_prefs, horsegpt.care_helper_asks to authenticated;
grant select, insert, delete on horsegpt.feed_ticks, horsegpt.checklist_ticks, horsegpt.video_comments,
  horsegpt.event_reminders to authenticated;
grant select, delete on horsegpt.barn_messages, horsegpt.calendar_feeds to authenticated;
grant all on horsegpt.management_areas, horsegpt.care_record_kinds, horsegpt.area_helpers, horsegpt.helper_rules,
  horsegpt.barn_members, horsegpt.care_invites, horsegpt.barn_horses, horsegpt.horse_shares, horsegpt.providers,
  horsegpt.provider_horses, horsegpt.care_records, horsegpt.barn_places, horsegpt.place_assignments,
  horsegpt.turnout_groups, horsegpt.medication_plans, horsegpt.feed_plans, horsegpt.feed_items, horsegpt.feed_ticks,
  horsegpt.inventory_items, horsegpt.equipment, horsegpt.trips, horsegpt.checklists, horsegpt.checklist_ticks,
  horsegpt.time_entries, horsegpt.training_logs, horsegpt.video_comments, horsegpt.booking_slots, horsegpt.bookings,
  horsegpt.expenses, horsegpt.expense_splits, horsegpt.board_plans, horsegpt.client_invoices, horsegpt.invoice_lines,
  horsegpt.client_contracts, horsegpt.sales_leads, horsegpt.barn_messages, horsegpt.haul_posts,
  horsegpt.outbreak_alerts, horsegpt.calendar_events, horsegpt.calendar_occurrences, horsegpt.event_reminders,
  horsegpt.care_notifications, horsegpt.care_notification_prefs, horsegpt.calendar_feeds, horsegpt.care_helper_asks
  to service_role;

do $$
declare
  v_member text[] := array['_occurrences', 'barn_can', 'can_see_horse', 'can_edit_horse', 'event_can', 'animal_in_barn', 'care_file_can',
    'my_barns', 'my_care_horses', 'barn_team', 'care_invite_create', 'care_invite_peek', 'care_invite_accept',
    'barn_member_update', 'barn_member_remove', 'care_record_add', 'care_record_patch', 'medication_plan_create',
    'feed_change_create', 'calendar_range', 'care_today', 'care_due_soon', 'care_horse_status', 'areas_overview',
    'calendar_complete', 'calendar_set_reminders', 'my_reminders', 'reminder_dismiss', 'calendar_feed_create',
    'calendar_feed_revoke', 'checklist_tick', 'checklist_all_done', 'checklist_progress', 'feed_board', 'feed_tick',
    'inventory_low', 'clock_in', 'clock_out', 'hours_summary', 'book_slot', 'booking_cancel', 'training_summary',
    'contract_sign', 'board_billing_run', 'invoice_send', 'invoice_mark_paid', 'money_report', 'care_report',
    'breeding_report', 'my_client_horses', 'outbreak_alerts_near', 'barn_message_send', 'helper_next_question',
    'helper_answer', 'helper_skip', 'area_helper_context', 'safety_start', 'safety_ping', 'safety_done',
    'safety_alert_now', 'safety_watching'];
  v_internal text[] := array['_active', '_area_sens', '_barn_access', '_horse_can', '_event_can', 'guard_haul_limit', 'check_client_on_team',
    'keep_created_by', 'bump_version', 'guard_contract_signature', 'check_assignees', 'check_barn_horse', 'check_rider_profile', 'check_place_barn',
    'booking_no_overlap'];
  v_service text[] := array['care_tick', 'reminders_email_batch', 'reminders_mark_sent', 'calendar_feed_events'];
  r record;
begin
  for r in select p.oid::regprocedure as f, p.proname from pg_proc p
           where p.pronamespace = 'horsegpt'::regnamespace and p.proname = any (v_member || v_internal || v_service) loop
    execute format('revoke all on function %s from public, anon, authenticated', r.f);
    if r.proname = any (v_member) then execute format('grant execute on function %s to authenticated', r.f); end if;
    if exists (select 1 from pg_roles where rolname = 'service_role') then
      execute format('grant execute on function %s to service_role', r.f);
    end if;
  end loop;
  revoke all on function horsegpt_lockbox.safety_tick() from public, anon, authenticated;
end $$;
