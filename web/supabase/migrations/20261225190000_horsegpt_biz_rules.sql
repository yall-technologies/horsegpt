-- What the directory and services app goes by: its Admin settings at their starting values, its switches, and the lists members pick from
-- (kinds of business, tags, services, review points, papers, workbooks), which staff edit and members can add to.
-- Undo: supabase/undo/UNDO_20261225190000_horsegpt_biz_rules.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('directory_radius_miles', '50'::jsonb, false, false, 'How far Find a pro and the business directory look around a member before they pick a distance.', 'integer', 1, 500, null, false, 'Distance searched at first', 'Directory', 'miles'),
  ('business_tags_max', '12'::jsonb, false, false, 'How many tags one business page can carry.', 'integer', 0, 50, null, false, 'Tags on a business page', 'Directory', 'tags'),
  ('business_photos_max', '40'::jsonb, false, false, 'How many work photos one business page can hold.', 'integer', 0, 500, null, false, 'Photos on a business page', 'Directory', 'photos'),
  ('business_services_max', '60'::jsonb, false, false, 'How many services and rates one business can list.', 'integer', 1, 500, null, false, 'Services on a business page', 'Directory', 'services'),
  ('business_places_max', '20'::jsonb, false, false, 'How many locations one business can list.', 'integer', 1, 200, null, false, 'Places on a business page', 'Directory', 'places'),
  ('business_deals_max', '5'::jsonb, false, false, 'How many deals one business can run at the same time.', 'integer', 0, 50, null, false, 'Deals running at once', 'Directory', 'deals'),
  ('business_credentials_max', '30'::jsonb, false, false, 'How many licenses, insurance papers and certificates one business can list.', 'integer', 0, 200, null, false, 'Papers on a business page', 'Directory', 'papers'),
  ('credential_warn_days', '30'::jsonb, false, false, 'How long before a license or insurance paper runs out its owner is told.', 'integer', 1, 365, null, false, 'Days before a paper runs out', 'Directory', 'days'),
  ('route_days_max', '60'::jsonb, false, false, 'How many days ahead of travel stops one business can post at once.', 'integer', 1, 366, null, false, 'Travel days a pro can post', 'Directory', 'days'),
  ('business_edits_per_day', '20'::jsonb, false, false, 'How many fixes one member can suggest to business pages a day.', 'integer', 1, 500, null, false, 'Fixes suggested a day', 'Directory', 'fixes'),
  ('asks_per_day', '10'::jsonb, false, false, 'How many quote requests one member can send a day.', 'integer', 1, 200, null, false, 'Quote requests a day', 'Directory', 'requests'),
  ('ask_pros_max', '5'::jsonb, false, false, 'How many businesses one quote request can be sent to.', 'integer', 1, 50, null, false, 'Businesses per quote request', 'Directory', 'businesses'),
  ('ask_days_open', '30'::jsonb, false, false, 'How long a quote request waits before it closes by itself.', 'integer', 1, 365, null, false, 'Days a quote request stays open', 'Directory', 'days'),
  ('ask_photos_max', '8'::jsonb, false, false, 'How many photos one quote request can hold.', 'integer', 0, 30, null, false, 'Photos on a quote request', 'Directory', 'photos'),
  ('ask_reach_miles', '100'::jsonb, false, false, 'How far away a business can be and still see a request that is open to every pro nearby.', 'integer', 1, 1000, null, false, 'Reach of an open request', 'Directory', 'miles'),
  ('quote_days', '30'::jsonb, false, false, 'How long a quote can be accepted when the business does not pick a day.', 'integer', 1, 365, null, false, 'Days a quote is good for', 'Directory', 'days'),
  ('quote_lines_max', '30'::jsonb, false, false, 'How many lines one quote can have.', 'integer', 1, 200, null, false, 'Lines on a quote', 'Directory', 'lines'),
  ('reply_badge_days', '90'::jsonb, false, false, 'How far back the usually-replies mark looks.', 'integer', 7, 730, null, false, 'Days the reply mark looks back', 'Directory', 'days'),
  ('reply_badge_min', '3'::jsonb, false, false, 'How many requests a business must have had before its reply time shows.', 'integer', 1, 100, null, false, 'Requests needed for a reply mark', 'Directory', 'requests'),
  ('reply_badge_hour_minutes', '60'::jsonb, false, false, 'Up to this many minutes on average shows as replies within an hour.', 'integer', 5, 1440, null, false, 'Replies within an hour', 'Directory', 'minutes'),
  ('reply_badge_hours_minutes', '240'::jsonb, false, false, 'Up to this many minutes on average shows as replies within a few hours.', 'integer', 10, 2880, null, false, 'Replies within a few hours', 'Directory', 'minutes'),
  ('reply_badge_day_minutes', '1440'::jsonb, false, false, 'Up to this many minutes on average shows as replies within a day. Slower shows no mark.', 'integer', 60, 10080, null, false, 'Replies within a day', 'Directory', 'minutes'),
  ('business_reviews_per_day', '10'::jsonb, false, false, 'How many business reviews one member can write a day.', 'integer', 1, 200, null, false, 'Business reviews a day', 'Directory', 'reviews'),
  ('review_photos_max', '6'::jsonb, false, false, 'How many photos one business review can hold.', 'integer', 0, 20, null, false, 'Photos on a business review', 'Directory', 'photos'),
  ('pro_wants_per_day', '5'::jsonb, false, false, 'How many times a day one member can ask others who they would recommend.', 'integer', 1, 100, null, false, 'Recommendation questions a day', 'Directory', 'questions'),
  ('fave_min_votes', '3'::jsonb, false, false, 'How many votes a business needs before it shows as a Barn Fave.', 'integer', 1, 1000, null, false, 'Votes before a favorite shows', 'Directory', 'votes'),
  ('business_clients_max', '2000'::jsonb, false, false, 'How many clients one business can keep on its list.', 'integer', 10, 50000, null, false, 'Clients per business', 'Directory', 'clients'),
  ('business_visits_per_day', '200'::jsonb, false, false, 'How many visits one business can write up in a day.', 'integer', 1, 5000, null, false, 'Visits written up a day', 'Directory', 'visits'),
  ('booking_wait_tell', '3'::jsonb, false, false, 'How many people on the waiting list are told when a full time opens up. First to book gets it.', 'integer', 1, 50, null, false, 'People told when a time opens', 'Directory', 'people'),
  ('search_alerts_max', '20'::jsonb, false, false, 'How many directory searches one member can keep an alert on.', 'integer', 1, 200, null, false, 'Saved directory searches', 'Directory', 'searches')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'directory-services', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('directory_radius_miles', 'business_visits_per_day', 'business_tags_max', 'business_photos_max', 'business_services_max', 'business_places_max', 'business_deals_max', 'business_credentials_max', 'credential_warn_days', 'route_days_max', 'business_edits_per_day', 'asks_per_day', 'ask_pros_max', 'ask_days_open', 'ask_photos_max', 'ask_reach_miles', 'quote_days', 'quote_lines_max', 'reply_badge_days', 'reply_badge_min', 'reply_badge_hour_minutes', 'reply_badge_hours_minutes', 'reply_badge_day_minutes', 'business_reviews_per_day', 'review_photos_max', 'pro_wants_per_day', 'fave_min_votes', 'business_clients_max', 'booking_wait_tell', 'search_alerts_max')
on conflict (key) do nothing;
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('directory_quotes', true, false, 'Quote requests to businesses, quotes back, and the job card from yes to paid. Off hides the buttons.'),
  ('directory_reviews', true, false, 'Star reviews and recommendations on business pages, with one reply from the business.'),
  ('directory_wants', true, false, 'Members ask who others would recommend, and others answer with a business.'),
  ('directory_faves', true, false, 'Barn Faves: one vote a year for each kind of business, by state.'),
  ('directory_travel_days', true, false, 'Pros post where they will be on which day, and members ask for a spot.'),
  ('directory_workbooks', true, false, 'A business keeps its clients, gate notes and visit workbooks. A visit reaches a horses records only when the owner adds it.'),
  ('directory_deals', true, false, 'Deals on business pages.'),
  ('directory_sponsored', false, false, 'Sponsored businesses above search results, always labeled Sponsored. It never changes the order of the results. Starts off.')
on conflict (key) do nothing;

-- Stops with a short code the screens turn into plain words.
create or replace function horsegpt.biz_need(p_ok boolean, p_code text)
returns void language plpgsql immutable set search_path = '' as $$
begin
  if not coalesce(p_ok, false) then raise exception '%', p_code using errcode = case when p_code in ('HG_NOT_YOURS', 'HG_SIGN_IN', 'HG_ADULTS') then '42501' when p_code like '%LIMIT%' then '54000' else '22023' end; end if;
end $$;

create table if not exists horsegpt.biz_terms (
  id uuid primary key default gen_random_uuid(),
  list text not null check (list in ('category', 'tag', 'service', 'review_point', 'credential', 'readiness', 'pay', 'unit', 'workbook')),
  key text not null check (key ~ '^[a-z0-9_]{2,60}$'),
  label text not null check (char_length(btrim(label)) between 2 and 60),
  fits text[] not null default '{}' check (cardinality(fits) <= 30),
  fields text[] not null default '{}' check (cardinality(fields) <= 20),
  care_kind text references horsegpt.care_record_kinds (kind),
  sort integer not null default 100,
  state text not null default 'proposed' check (state in ('proposed', 'live', 'off')),
  added_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (list, key)
);
create index if not exists biz_terms_added_by_idx on horsegpt.biz_terms (added_by) where added_by is not null;
alter table horsegpt.biz_terms enable row level security;
alter table horsegpt.biz_terms force row level security;
create policy biz_terms_read on horsegpt.biz_terms for select to authenticated
  using (((select auth.uid()) is not null and state = 'live') or added_by = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.biz_terms from public, anon, authenticated;
grant select on horsegpt.biz_terms to authenticated;
grant select, insert, update, delete on horsegpt.biz_terms to service_role;
comment on table horsegpt.biz_terms is 'The lists behind the directory: kinds of business, tags, services, review points, papers, workbooks. Staff edit them, members propose new ones.';
insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('biz_terms', 'id', '{id}', 'organization', 'directory_word', 'label', null, 'belongs_to', true, true, 'A word members pick from in the directory, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger biz_terms_node after delete on horsegpt.biz_terms for each row execute function core.sync_node_trigger();
insert into horsegpt.biz_terms (list, key, label, fits, fields, sort, state) values
  ('category', 'service', 'Service', '{}', '{}', 0, 'live'),
  ('category', 'product', 'Products', '{}', '{}', 1, 'live'),
  ('category', 'education', 'Education and coaching', '{}', '{}', 2, 'live'),
  ('category', 'software', 'Software and apps', '{}', '{}', 3, 'live'),
  ('tag', 'family_friendly', 'Family friendly', '{}', '{}', 0, 'live'),
  ('tag', 'kids_welcome', 'Kids welcome', '{}', '{}', 1, 'live'),
  ('tag', 'beginners_welcome', 'Beginners welcome', '{}', '{}', 2, 'live'),
  ('tag', 'mobile', 'Comes to you', '{}', '{}', 3, 'live'),
  ('tag', 'emergency_calls', 'Emergency calls', '{}', '{}', 4, 'live'),
  ('tag', 'weekends', 'Weekends', '{}', '{}', 5, 'live'),
  ('tag', 'barefoot_trims', 'Barefoot trims', '{}', '{}', 6, 'live'),
  ('tag', 'hot_shoeing', 'Hot shoeing', '{}', '{}', 7, 'live'),
  ('tag', 'corrective_shoeing', 'Corrective shoeing', '{}', '{}', 8, 'live'),
  ('tag', 'performance_horses', 'Performance horses', '{}', '{}', 9, 'live'),
  ('tag', 'young_horses', 'Young horses', '{}', '{}', 10, 'live'),
  ('tag', 'problem_horses', 'Problem horses', '{}', '{}', 11, 'live'),
  ('tag', 'seniors', 'Senior horses', '{}', '{}', 12, 'live'),
  ('tag', 'mares_and_foals', 'Mares and foals', '{}', '{}', 13, 'live'),
  ('tag', 'mules_and_donkeys', 'Mules and donkeys', '{}', '{}', 14, 'live'),
  ('tag', 'minis_and_ponies', 'Minis and ponies', '{}', '{}', 15, 'live'),
  ('tag', 'drafts', 'Draft horses', '{}', '{}', 16, 'live'),
  ('tag', 'indoor_arena', 'Indoor arena', '{}', '{}', 17, 'live'),
  ('tag', 'covered_arena', 'Covered arena', '{}', '{}', 18, 'live'),
  ('tag', 'lighted_arena', 'Lighted arena', '{}', '{}', 19, 'live'),
  ('tag', 'trail_access', 'Trail access', '{}', '{}', 20, 'live'),
  ('tag', 'stalls_for_shows', 'Stalls for shows', '{}', '{}', 21, 'live'),
  ('tag', 'overnight_stalls', 'Overnight stalls', '{}', '{}', 22, 'live'),
  ('tag', 'spanish_spoken', 'Spanish spoken', '{}', '{}', 23, 'live'),
  ('tag', 'veteran_owned', 'Veteran owned', '{}', '{}', 24, 'live'),
  ('tag', 'woman_owned', 'Woman owned', '{}', '{}', 25, 'live'),
  ('tag', 'financing', 'Financing', '{}', '{}', 26, 'live'),
  ('tag', 'gift_cards', 'Gift cards', '{}', '{}', 27, 'live'),
  ('review_point', 'quality', 'Quality of work', '{}', '{}', 0, 'live'),
  ('review_point', 'on_time', 'On time', '{}', '{}', 1, 'live'),
  ('review_point', 'with_horses', 'Kind with horses', '{}', '{}', 2, 'live'),
  ('review_point', 'price', 'Fair price', '{}', '{}', 3, 'live'),
  ('review_point', 'talks', 'Easy to talk to', '{}', '{}', 4, 'live'),
  ('credential', 'license', 'License', '{}', '{}', 0, 'live'),
  ('credential', 'insurance', 'Insurance', '{}', '{}', 1, 'live'),
  ('credential', 'certificate', 'Certificate', '{}', '{}', 2, 'live'),
  ('credential', 'association', 'Association member', '{}', '{}', 3, 'live'),
  ('credential', 'safety', 'Safety or background check', '{}', '{}', 4, 'live'),
  ('credential', 'award', 'Award', '{}', '{}', 5, 'live'),
  ('readiness', 'now', 'I need it now', '{}', '{}', 0, 'live'),
  ('readiness', 'this_week', 'This week', '{}', '{}', 1, 'live'),
  ('readiness', 'this_month', 'This month', '{}', '{}', 2, 'live'),
  ('readiness', 'looking', 'Just getting prices', '{}', '{}', 3, 'live'),
  ('pay', 'cash', 'Cash', '{}', '{}', 0, 'live'),
  ('pay', 'check', 'Check', '{}', '{}', 1, 'live'),
  ('pay', 'card', 'Card', '{}', '{}', 2, 'live'),
  ('pay', 'venmo', 'Venmo', '{}', '{}', 3, 'live'),
  ('pay', 'zelle', 'Zelle', '{}', '{}', 4, 'live'),
  ('pay', 'invoice', 'Invoice', '{}', '{}', 5, 'live'),
  ('unit', 'job', 'per job', '{}', '{}', 0, 'live'),
  ('unit', 'horse', 'per horse', '{}', '{}', 1, 'live'),
  ('unit', 'hour', 'per hour', '{}', '{}', 2, 'live'),
  ('unit', 'day', 'per day', '{}', '{}', 3, 'live'),
  ('unit', 'month', 'per month', '{}', '{}', 4, 'live'),
  ('unit', 'mile', 'per mile', '{}', '{}', 5, 'live'),
  ('service', 'trim', 'Trim', '{farrier}', '{}', 0, 'live'),
  ('service', 'front_shoes', 'Front shoes', '{farrier}', '{}', 1, 'live'),
  ('service', 'full_set_of_shoes', 'Full set of shoes', '{farrier}', '{}', 2, 'live'),
  ('service', 'lost_shoe', 'Lost shoe', '{farrier}', '{}', 3, 'live'),
  ('service', 'farm_call', 'Farm call', '{vet}', '{}', 4, 'live'),
  ('service', 'vaccines', 'Vaccines', '{vet}', '{}', 5, 'live'),
  ('service', 'coggins', 'Coggins', '{vet}', '{}', 6, 'live'),
  ('service', 'pre_purchase_exam', 'Pre-purchase exam', '{vet}', '{}', 7, 'live'),
  ('service', 'lameness_exam', 'Lameness exam', '{vet}', '{}', 8, 'live'),
  ('service', 'teeth_float', 'Teeth float', '{dentist}', '{}', 9, 'live'),
  ('service', 'adjustment', 'Adjustment', '{chiropractor,therapist}', '{}', 10, 'live'),
  ('service', 'massage', 'Massage', '{chiropractor,therapist}', '{}', 11, 'live'),
  ('service', 'private_lesson', 'Private lesson', '{trainer}', '{}', 12, 'live'),
  ('service', 'group_lesson', 'Group lesson', '{trainer}', '{}', 13, 'live'),
  ('service', 'colt_starting', 'Colt starting', '{trainer}', '{}', 14, 'live'),
  ('service', 'training_full_month', 'Training, full month', '{trainer}', '{}', 15, 'live'),
  ('service', 'tune_up_ride', 'Tune-up ride', '{trainer}', '{}', 16, 'live'),
  ('service', 'full_board', 'Full board', '{boarding_barn}', '{}', 17, 'live'),
  ('service', 'pasture_board', 'Pasture board', '{boarding_barn}', '{}', 18, 'live'),
  ('service', 'overnight_stall', 'Overnight stall', '{boarding_barn}', '{}', 19, 'live'),
  ('service', 'local_haul', 'Local haul', '{hauler}', '{}', 20, 'live'),
  ('service', 'long_distance_haul', 'Long-distance haul', '{hauler}', '{}', 21, 'live'),
  ('service', 'photo_shoot', 'Photo shoot', '{other}', '{}', 22, 'live'),
  ('service', 'arena_rental', 'Arena rental', '{other}', '{}', 23, 'live'),
  ('workbook', 'hoof', 'Farrier visit', '{farrier}', '{"Front left","Front right","Back left","Back right","Shoes or trim","What I saw","Watch for"}', 0, 'live'),
  ('workbook', 'lesson', 'Lesson', '{trainer}', '{"What we worked on","Went well","Homework","Next time"}', 1, 'live'),
  ('workbook', 'ride', 'Training ride', '{trainer}', '{"What we worked on","How the horse felt","Next ride"}', 2, 'live'),
  ('workbook', 'body', 'Bodywork', '{chiropractor,therapist}', '{"Sore spots","What I did","Rest or light work","Watch for"}', 3, 'live'),
  ('workbook', 'teeth', 'Teeth', '{dentist}', '{"Points","What I did","Next float"}', 4, 'live'),
  ('workbook', 'visit', 'Visit', '{}', '{"What I did","What I saw","Watch for"}', 5, 'live')
on conflict (list, key) do nothing;
update horsegpt.biz_terms t set care_kind = m.care from (values ('hoof', 'farrier'), ('lesson', 'lesson_note'), ('ride', 'training_note'), ('body', 'therapy'), ('teeth', 'dental'), ('visit', 'note_health')) as m (key, care)
 where t.list = 'workbook' and t.key = m.key and t.care_kind is null;

-- A member's word for a list. It waits for staff; until then only they see it.
create or replace function horsegpt.biz_term_propose(p_list text, p_label text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_label text := left(btrim(regexp_replace(coalesce(p_label, ''), '\s+', ' ', 'g')), 60); v_key text; v_state text;
begin
  perform horsegpt.biz_need(horsegpt.is_member(), 'HG_SIGN_IN');
  perform horsegpt.biz_need(p_list in ('tag', 'service', 'credential', 'pay') and char_length(v_label) between 2 and 60, 'HG_BAD_WORD');
  v_key := left(btrim(regexp_replace(lower(v_label), '[^a-z0-9]+', '_', 'g'), '_'), 60);
  perform horsegpt.biz_need(char_length(v_key) >= 2, 'HG_BAD_WORD');
  perform horsegpt.biz_need((select count(*) from horsegpt.biz_terms t where t.added_by = v_me and t.created_at > now() - interval '1 day') < horsegpt.setting_int('business_edits_per_day', 20), 'HG_DAY_LIMIT');
  insert into horsegpt.biz_terms (list, key, label, state, added_by) values (p_list, v_key, v_label, 'proposed', v_me) on conflict (list, key) do nothing;
  select t.state into v_state from horsegpt.biz_terms t where t.list = p_list and t.key = v_key;
  return v_state;
end $$;

-- Staff add, rename, reorder, turn on or turn off a word. Nothing is deleted, so old pages keep their words. Every change is logged.
create or replace function horsegpt.admin_biz_term(p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_old jsonb; v_new horsegpt.biz_terms%rowtype; v_id uuid := nullif(p->>'id', '')::uuid;
begin
  perform horsegpt.biz_need(horsegpt.is_admin(), 'HG_NOT_YOURS');
  if v_id is null then
    insert into horsegpt.biz_terms (list, key, label, fits, fields, sort, state, added_by)
    values (p->>'list', p->>'key', btrim(p->>'label'), array(select jsonb_array_elements_text(coalesce(p->'fits', '[]'))), array(select jsonb_array_elements_text(coalesce(p->'fields', '[]'))),
            coalesce((p->>'sort')::int, 100), 'live', (select auth.uid())) returning * into v_new;
  else
    select to_jsonb(t) into v_old from horsegpt.biz_terms t where t.id = v_id for update;
    perform horsegpt.biz_need(v_old is not null, 'HG_NOT_FOUND');
    update horsegpt.biz_terms t set label = coalesce(nullif(btrim(p->>'label'), ''), t.label), sort = coalesce((p->>'sort')::int, t.sort), state = coalesce(nullif(p->>'state', ''), t.state),
      fits = case when p ? 'fits' then array(select jsonb_array_elements_text(p->'fits')) else t.fits end, fields = case when p ? 'fields' then array(select jsonb_array_elements_text(p->'fields')) else t.fields end
     where t.id = v_id returning * into v_new;
  end if;
  perform horsegpt.audit_write('directory_word_saved', 'biz_term', v_new.id::text, v_old, to_jsonb(v_new), p->>'reason');
  return v_new.id;
end $$;
revoke all on function horsegpt.biz_need(boolean, text), horsegpt.biz_term_propose(text, text), horsegpt.admin_biz_term(jsonb) from public, anon, authenticated;
grant execute on function horsegpt.biz_term_propose(text, text), horsegpt.admin_biz_term(jsonb) to authenticated;
