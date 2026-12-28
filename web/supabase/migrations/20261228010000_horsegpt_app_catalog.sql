-- The Apps list as data: every app's name, words, picture, place in the menu and age mark in one table Admin can edit, with each app's
-- on and off switch honoured, and every member's own pins, hidden apps and page picks kept on their account instead of on one phone.
-- Additive. Undo: web/supabase/undo/UNDO_20261228010000_horsegpt_app_catalog.sql
create table if not exists horsegpt.app_catalog (
  id uuid primary key default gen_random_uuid(),
  app_key text not null unique check (app_key ~ '^[a-z][a-z0-9-]{1,40}$'),
  name text not null check (char_length(name) between 2 and 40),
  tagline text not null check (char_length(tagline) between 2 and 60),
  description text not null check (char_length(description) between 2 and 600),
  category text not null check (char_length(category) between 2 and 40),
  icon text not null check (icon ~ '^[A-Za-z0-9]{2,30}$'),
  tone text not null check (tone in ('teal', 'gold', 'cream', 'ink')),
  home_path text not null check (home_path ~ '^/[A-Za-z0-9/_-]*$'),
  sort_order integer not null check (sort_order between 0 and 100000),
  in_store boolean not null default true,
  audience text not null default 'members' check (audience in ('members', 'admins')),
  default_pin integer check (default_pin between 1 and 40),
  age_rating text not null check (age_rating in ('4+', '9+', '13+', '16+', '18+')),
  permissions text[] not null default '{}',
  approval text not null default 'placeholder' check (approval in ('placeholder', 'semi_approved', 'approved')),
  pinnable boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);
create index if not exists idx_app_catalog_order on horsegpt.app_catalog (sort_order);
create index if not exists idx_app_catalog_updated_by on horsegpt.app_catalog (updated_by);
alter table horsegpt.app_catalog enable row level security;
alter table horsegpt.app_catalog force row level security;
create policy app_catalog_read on horsegpt.app_catalog for select to authenticated
  using ((audience = 'members' and (select horsegpt.is_member())) or (select horsegpt.is_admin()));
revoke all on horsegpt.app_catalog from public, anon, authenticated;
-- Everything but who on staff changed it last.
grant select (id, app_key, name, tagline, description, category, icon, tone, home_path, sort_order, in_store, audience, default_pin, age_rating, permissions, approval, pinnable, updated_at)
  on horsegpt.app_catalog to authenticated;
grant select, insert, update, delete on horsegpt.app_catalog to service_role;
comment on table horsegpt.app_catalog is 'One row per app. Written only by admin_app_save and admin_apps_order. The switch app_<key> in feature_flags turns an app off.';

-- The graph knows every app by name: its trigger is on before the first row goes in.
insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('app_catalog', 'id', '{id}', 'document_artifact', 'app', null, 'name', null, 'belongs_to', true, false, 'One app in the Apps list'),
  ('member_app_choices', 'id', '{id}', 'document_artifact', 'app_choice', null, null, 'user_id', 'belongs_to', true, true, 'One member''s picks for one app, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger app_catalog_node after insert or delete or update of name on horsegpt.app_catalog for each row execute function core.sync_node_trigger();

insert into horsegpt.app_catalog (app_key, name, tagline, description, category, icon, tone, home_path, sort_order, in_store, audience, default_pin, age_rating, permissions, approval) values
  ('chat-ai', 'HorseGPT', 'Ask anything about horses', 'Ask anything about horses and get answers from your own records and real results, with sources.', 'AI & Search', 'sparkles', 'teal', '/chat', 10, true, 'members', 1, '4+', '{microphone}', 'placeholder'),
  ('social-feed', 'Corral', 'Posts, groups & horse people', 'Share posts and photos, join groups and follow horse people and pages.', 'Community', 'newsfeed', 'teal', '/feed', 20, true, 'members', null, '13+', '{photos,notifications}', 'placeholder'),
  ('messages', 'BarnLine', 'Private chats & barn DMs', 'Private chats with your barn, friends and the people you do business with.', 'Community', 'envelope', 'teal', '/messages', 30, true, 'members', null, '13+', '{notifications,microphone}', 'placeholder'),
  ('my-horses', 'My horses', 'Profiles, pedigrees & shares', 'Every horse''s profile, pedigree, papers and ownership shares in one place.', 'Horses', 'horse', 'teal', '/horses', 40, true, 'members', 2, '4+', '{photos}', 'placeholder'),
  ('horse-health', 'Horse health', 'Coggins, shots & care logs', 'Coggins, shots, farrier visits, medicines and vet notes, with reminders.', 'Barn & Care', 'shield', 'teal', '/health', 50, true, 'members', null, '4+', '{notifications}', 'placeholder'),
  ('uploads-documents', 'Uploads', 'Scan Coggins, files & records', 'Snap or upload papers and files; the AI reads them and files them to the right horse.', 'Tools', 'doc', 'ink', '/uploads', 60, true, 'members', null, '4+', '{camera,photos,files}', 'placeholder'),
  ('barn-manager', 'Barn manager', 'Stalls, chores & team rounds', 'Run the barn: stalls, chores, feed and team rounds across every location.', 'Barn & Care', 'farm', 'ink', '/barn', 70, true, 'members', null, '4+', '{notifications}', 'placeholder'),
  ('today-reminders', 'Today', 'Daily tasks, alerts & schedule', 'Your day at a glance: tasks, reminders, events and what is due soon.', 'Barn & Care', 'today', 'teal', '/today', 80, true, 'members', 3, '4+', '{notifications}', 'placeholder'),
  ('results-standings', 'StatBook', 'Run times, standings & payouts', 'Run times, placings, standings and payouts from real event results.', 'Events', 'trophy', 'ink', '/results', 90, true, 'members', null, '4+', '{}', 'placeholder'),
  ('events-entries', 'ShowDay', 'Find shows, enter & stall up', 'Find shows and events, enter, book stalls and plan show day.', 'Events', 'ticket', 'teal', '/events', 100, true, 'members', 4, '4+', '{location,notifications}', 'placeholder'),
  ('producer-office', 'ShowOffice', 'Draws, payouts & check-in', 'For producers: entries, draws, check-in, results and payouts.', 'Business', 'flag', 'ink', '/producer', 110, true, 'members', null, '13+', '{camera}', 'placeholder'),
  ('riding-training', 'RideLog', 'Rides, goals & coach notes', 'Log rides, set goals and keep coach notes for every horse.', 'Horses', 'gauge', 'ink', '/ride', 120, true, 'members', null, '4+', '{location}', 'placeholder'),
  ('video-ai', 'RunClock', 'Video run clock & gait AI', 'Time runs from video and get AI notes on gait and form.', 'AI & Search', 'video', 'gold', '/video', 130, true, 'members', null, '4+', '{camera,photos}', 'placeholder'),
  ('breeding-stallions', 'Breeding', 'Sires, mares & futurities', 'Stallions, mares, foals, breeding records and futurity deadlines.', 'Horses', 'heart', 'cream', '/breeding', 140, true, 'members', null, '4+', '{notifications}', 'placeholder'),
  ('directory-services', 'HorsePages', 'Find vets, farriers & pros', 'Find and book vets, farriers, trainers and other horse pros near you.', 'Community', 'profiles', 'teal', '/directory', 150, true, 'members', null, '9+', '{location}', 'placeholder'),
  ('marketplace', 'TradingPost', 'Horses, tack, trailers & AI', 'Buy and sell horses, tack, trailers and more.', 'Business', 'gavel', 'ink', '/market', 160, true, 'members', null, '16+', '{photos}', 'placeholder'),
  ('money', 'BarnLedger', 'Expenses, bills & invoices', 'Track horse expenses, bills and invoices, ready for tax time.', 'Business', 'wallet', 'teal', '/money', 170, true, 'members', 5, '16+', '{camera}', 'placeholder'),
  ('learn', 'SaddleAcademy', 'Lessons, rules & horse news', 'Lessons, rulebooks and horse news from people who know.', 'Community', 'book', 'teal', '/learn', 180, true, 'members', null, '4+', '{}', 'placeholder'),
  ('racing-fan', 'PostTime', 'Free race picks & fan points', 'Free race picks for fun and points. No real-money bets.', 'Events', 'ribbon', 'gold', '/racing', 190, true, 'members', null, '18+', '{notifications}', 'placeholder'),
  ('tools', 'Tools', 'Calculators, arena & timers', 'Calculators, arena planner, timers and printable pages.', 'Tools', 'ruler', 'ink', '/tools', 200, true, 'members', null, '4+', '{}', 'placeholder'),
  ('travel-hauling', 'Travel', 'Trips, stops & haul weather', 'Plan hauls with stops, stabling and weather on the way.', 'Tools', 'map', 'teal', '/travel', 210, true, 'members', null, '4+', '{location}', 'placeholder'),
  ('cattle-stock', 'Cattle stock', 'Stock, roping cattle & rest', 'Keep track of roping and ranch cattle, their use and rest days.', 'Barn & Care', 'farm', 'teal', '/stock', 220, true, 'members', null, '4+', '{camera}', 'semi_approved'),
  ('invites-affiliates', 'InviteClub', 'Invite friends & earn rewards', 'Invite friends to HorseGPT and see your rewards.', 'Business', 'invite', 'teal', '/invite', 230, true, 'members', null, '13+', '{contacts}', 'placeholder'),
  ('corral', 'Barn Corral', 'Posts, groups & live rooms', 'Share posts, join groups and open live rooms.', 'Community', 'newsfeed', 'teal', '/corral', 240, true, 'members', null, '13+', '{photos,notifications}', 'placeholder'),
  ('horsepages', 'Open HorsePages', 'Public barn & horse pages', 'Find public horse, barn and ranch pages, including unclaimed ones.', 'Community', 'pin', 'teal', '/pages', 250, true, 'members', null, '9+', '{}', 'placeholder'),
  ('crm', 'Follow CRM', 'Follow people, barns & horses', 'Follow people, groups, barns and horses into a consent-gated CRM.', 'Business', 'user', 'teal', '/crm', 260, true, 'members', null, '13+', '{}', 'placeholder'),
  ('business-studio', 'Owner Studio', 'Codes, kits & schedulers', 'See visitor questions, discount codes, promo kits and scheduled posts.', 'Business', 'database', 'ink', '/business/studio', 270, true, 'members', null, '16+', '{}', 'placeholder'),
  ('yallsify', 'Ranch Sites', 'Hosted ranch sites', 'Host a ranch site and take Ask This Stallion questions.', 'Business', 'globe', 'teal', '/sites', 280, true, 'members', null, '9+', '{}', 'placeholder'),
  ('clubs', 'ClubBarn', 'Club pages for barns', 'Club pages for barns, youth groups and breed clubs.', 'Community', 'profiles', 'teal', '/clubs', 290, true, 'members', null, '13+', '{}', 'placeholder'),
  ('academy', 'Barn Explainers', 'Short barn skill videos', 'Short explainer videos for barn skills.', 'Community', 'book', 'teal', '/learn/academy', 300, true, 'members', null, '4+', '{}', 'placeholder'),
  ('app-store', 'Apps', 'Install & pin HorseGPT apps', 'Find, add and pin HorseGPT apps to your home and social dock.', 'Tools', 'appsGrid', 'teal', '/apps', 310, true, 'members', null, '4+', '{}', 'placeholder'),
  ('stablebook', 'StableBook', 'Profiles, pedigrees & shares', 'Every horse''s profile, pedigree, papers and ownership shares in one place.', 'Horses', 'horse', 'teal', '/horses', 320, true, 'members', null, '4+', '{photos}', 'placeholder'),
  ('papertrail', 'PaperTrail', 'Scan Coggins, files & records', 'Snap or upload papers and files; the reader files them to the right horse.', 'Tools', 'file', 'ink', '/papers', 330, true, 'members', null, '4+', '{camera,photos,files}', 'placeholder'),
  ('vetvault', 'VetVault', 'Coggins, shots & care logs', 'Coggins, shots, farrier visits, medicines and vet notes, with reminders.', 'Barn & Care', 'shield', 'teal', '/vet/vault', 340, true, 'members', null, '4+', '{notifications}', 'placeholder'),
  ('barnboss', 'BarnBoss', 'Stalls, chores & team rounds', 'Run the barn: stalls, chores, feed and team rounds across every location.', 'Barn & Care', 'farm', 'ink', '/barn/board', 350, true, 'members', null, '4+', '{notifications}', 'placeholder'),
  ('stallionrow', 'StallionRow', 'Sires, mares & futurities', 'Stallions, mares, foals, breeding records and futurity deadlines.', 'Horses', 'dna', 'cream', '/breeding/row', 360, true, 'members', null, '4+', '{notifications}', 'placeholder'),
  ('daysheet', 'DaySheet', 'Daily tasks, alerts & schedule', 'Your day at a glance: tasks, reminders, events and what is due soon.', 'Barn & Care', 'calendar', 'teal', '/today/sheet', 370, true, 'members', null, '4+', '{notifications}', 'placeholder'),
  ('haulroute', 'HaulRoute', 'Trips, stops & haul weather', 'Plan hauls with stops, stabling and weather on the way.', 'Tools', 'map', 'teal', '/haul', 380, true, 'members', null, '4+', '{location}', 'placeholder'),
  ('ranchsky', 'RanchSky', 'Barn weather & care alerts', 'Barn weather, heat and cold warnings, and horse-care tips.', 'Barn & Care', 'sun', 'teal', '/weather', 390, true, 'members', null, '4+', '{location}', 'placeholder'),
  ('herdbook', 'HerdBook', 'Stock, roping cattle & rest', 'Keep track of ranch stock on the same animal graph as horses.', 'Barn & Care', 'farm', 'teal', '/herd', 400, true, 'members', null, '4+', '{camera}', 'placeholder'),
  ('acrebook', 'AcreBook', 'Ranch, pasture & arena map', 'See ranch, pasture and arena parcels on one map.', 'Barn & Care', 'map', 'ink', '/acres', 410, true, 'members', null, '4+', '{location}', 'placeholder'),
  ('hayfield', 'HayField', 'Hay lots, cut & stored tons', 'Track hay lots from standing grass to stored bales.', 'Barn & Care', 'sun', 'teal', '/hay', 420, true, 'members', null, '4+', '{}', 'placeholder'),
  ('homestead', 'Homestead', 'Ranch house & home places', 'Keep ranch house and home places on the graph.', 'Barn & Care', 'farm', 'teal', '/homestead', 430, true, 'members', null, '4+', '{}', 'placeholder'),
  ('barnpets', 'BarnPets', 'Barn dogs, cats & companions', 'Barn dogs, cats and other companions on the same animal UUID.', 'Horses', 'heart', 'teal', '/pets', 440, true, 'members', null, '4+', '{photos}', 'placeholder'),
  ('safehaven', 'SafeHaven', 'Rescue intake & placement', 'Rescue intake, holds and placement for horses that need a home.', 'Horses', 'shield', 'teal', '/rescue', 450, true, 'members', null, '4+', '{}', 'placeholder'),
  ('ranchwatch', 'RanchWatch', 'Gates, cameras & alerts', 'Gate, camera and ranch alerts in one list.', 'Barn & Care', 'eye', 'ink', '/watch', 460, true, 'members', null, '4+', '{notifications}', 'placeholder'),
  ('barnkit', 'BarnKit', 'Tack, tools & barn gear', 'Tack, tools and barn gear checked in and out.', 'Tools', 'ruler', 'ink', '/kit', 470, true, 'members', null, '4+', '{}', 'placeholder'),
  ('brandbook', 'BrandBook', 'Brands, marks & inspections', 'Brand marks, inspections and haul papers for branded stock.', 'Horses', 'ribbon', 'teal', '/brands', 480, true, 'members', null, '4+', '{}', 'placeholder'),
  ('showoffice', 'Free ShowOffice', 'Flyer, draw, gate & payouts', 'Free producer office for flyers, draws, gate check-in, timing, and payouts.', 'Business', 'flag', 'ink', '/showoffice', 490, true, 'members', null, '13+', '{camera}', 'placeholder'),
  ('runclock', 'Practice Clock', 'Practice runs & split times', 'Time practice runs and splits on the phone.', 'Tools', 'clock', 'gold', '/clock', 500, true, 'members', null, '4+', '{}', 'placeholder'),
  ('ridelog', 'Drill RideLog', 'Training rides & drill notes', 'Log training rides and drills for every horse.', 'Horses', 'gauge', 'ink', '/ride/drills', 510, true, 'members', null, '4+', '{location}', 'placeholder'),
  ('posttime', 'Fan PostTime', 'Free race picks, no betting', 'Free race picks for fun and points. No real-money bets.', 'Events', 'ribbon', 'gold', '/racing/posttime', 520, true, 'members', null, '18+', '{notifications}', 'placeholder'),
  ('rideout', 'RideOut', 'Trail rides & GPS tracks', 'Trail rides with a simple GPS track.', 'Horses', 'map', 'teal', '/trails', 530, true, 'members', null, '4+', '{location}', 'placeholder'),
  ('prodesk', 'ProDesk', 'Vet, farrier, trainer desk', 'Client desk for vets, farriers, trainers, and haulers.', 'Business', 'shield', 'teal', '/pro', 540, true, 'members', null, '16+', '{}', 'placeholder'),
  ('accounts-signin', 'My Account', 'Sign-in, profile & parent view', 'Sign in, your profile, phone number and linked parent or child accounts.', 'Account', 'user', 'ink', '/account', 550, true, 'members', null, '4+', '{}', 'placeholder'),
  ('safety', 'Family Safety', 'Parent controls & minors', 'Parent controls, minors safety, blocks and reports.', 'Account', 'profiles', 'ink', '/safety/family', 560, true, 'members', null, '4+', '{}', 'placeholder'),
  ('trust-safety', 'Safety Center', 'Privacy, blocks & reports', 'Privacy, blocks, reports and control of your data.', 'Account', 'lock', 'ink', '/safety', 570, true, 'members', null, '4+', '{}', 'placeholder'),
  ('plans-billing', 'Membership', 'Plans, AI limits & billing', 'Your plan, AI limits, storage and billing.', 'Account', 'ribbon', 'ink', '/plans', 580, true, 'members', null, '4+', '{}', 'placeholder'),
  ('admin-studio', 'Build Studio', 'Asks, switches, proof & guards', 'Build control: asks, switches, rules and guards.', 'Admin', 'settings', 'ink', '/admin', 590, true, 'admins', null, '4+', '{}', 'placeholder'),
  ('admin-support', 'Admin Studio', 'Owner controls & support', 'Owner and staff controls and member support.', 'Admin', 'help', 'ink', '/admin', 600, true, 'admins', null, '4+', '{}', 'placeholder'),
  ('app-shell', 'App Shell', 'Menu, dock & top bar', 'The menu, dock and top bar every app sits in.', 'Tools', 'menu', 'ink', '/', 610, false, 'members', null, '4+', '{}', 'placeholder'),
  ('knowledge-vaults', 'Knowledge Vaults', 'Rulebooks & private notebooks', 'Cited rulebooks and private business notebooks.', 'Tools', 'book', 'ink', '/knowledge', 620, true, 'members', null, '4+', '{}', 'placeholder'),
  ('proactive-ai', 'Proactive AI', 'DaySheet cards and greeting', 'One-tap DaySheet cards from claimed graphs.', 'Tools', 'sparkles', 'ink', '/ai/proactive', 630, false, 'members', null, '4+', '{}', 'placeholder'),
  ('open-ag', 'Open Ag', 'MCP tools & public chat API', 'Open Ag network tools and metered public chat.', 'Tools', 'globe', 'ink', '/knowledge/open-ag', 640, false, 'members', null, '4+', '{}', 'placeholder'),
  ('ingestion', 'Ingestion', 'Scrapers & 3-way match', 'Continuous ingestion workers with Admin Studio kill switches.', 'Admin', 'database', 'ink', '/admin/ingestion', 650, true, 'admins', null, '4+', '{}', 'placeholder')
on conflict (app_key) do nothing;

-- Every app has a switch. These 35 had none; they start on, as they are today. One plain row each, so scripts/policy_check.py can read them.
insert into horsegpt.feature_flags (key, enabled, description) values
  ('app_corral', true, 'The Barn Corral app. Off: it leaves the Apps list and the menu, and its screens say it is off.'),
  ('app_horsepages', true, 'The Open HorsePages app. Off: it leaves the Apps list and the menu, and its screens say it is off.'),
  ('app_crm', true, 'The Follow CRM app. Off: it leaves the Apps list and the menu, and its screens say it is off.'),
  ('app_business_studio', true, 'The Owner Studio app. Off: it leaves the Apps list and the menu, and its screens say it is off.'),
  ('app_yallsify', true, 'The Ranch Sites app. Off: it leaves the Apps list and the menu, and its screens say it is off.'),
  ('app_clubs', true, 'The ClubBarn app. Off: it leaves the Apps list and the menu, and its screens say it is off.'),
  ('app_academy', true, 'The Barn Explainers app. Off: it leaves the Apps list and the menu, and its screens say it is off.'),
  ('app_stablebook', true, 'The StableBook app. Off: it leaves the Apps list and the menu, and its screens say it is off.'),
  ('app_papertrail', true, 'The PaperTrail app. Off: it leaves the Apps list and the menu, and its screens say it is off.'),
  ('app_vetvault', true, 'The VetVault app. Off: it leaves the Apps list and the menu, and its screens say it is off.'),
  ('app_barnboss', true, 'The BarnBoss app. Off: it leaves the Apps list and the menu, and its screens say it is off.'),
  ('app_stallionrow', true, 'The StallionRow app. Off: it leaves the Apps list and the menu, and its screens say it is off.'),
  ('app_daysheet', true, 'The DaySheet app. Off: it leaves the Apps list and the menu, and its screens say it is off.'),
  ('app_haulroute', true, 'The HaulRoute app. Off: it leaves the Apps list and the menu, and its screens say it is off.'),
  ('app_ranchsky', true, 'The RanchSky app. Off: it leaves the Apps list and the menu, and its screens say it is off.'),
  ('app_herdbook', true, 'The HerdBook app. Off: it leaves the Apps list and the menu, and its screens say it is off.'),
  ('app_acrebook', true, 'The AcreBook app. Off: it leaves the Apps list and the menu, and its screens say it is off.'),
  ('app_hayfield', true, 'The HayField app. Off: it leaves the Apps list and the menu, and its screens say it is off.'),
  ('app_homestead', true, 'The Homestead app. Off: it leaves the Apps list and the menu, and its screens say it is off.'),
  ('app_barnpets', true, 'The BarnPets app. Off: it leaves the Apps list and the menu, and its screens say it is off.'),
  ('app_safehaven', true, 'The SafeHaven app. Off: it leaves the Apps list and the menu, and its screens say it is off.'),
  ('app_ranchwatch', true, 'The RanchWatch app. Off: it leaves the Apps list and the menu, and its screens say it is off.'),
  ('app_barnkit', true, 'The BarnKit app. Off: it leaves the Apps list and the menu, and its screens say it is off.'),
  ('app_brandbook', true, 'The BrandBook app. Off: it leaves the Apps list and the menu, and its screens say it is off.'),
  ('app_showoffice', true, 'The Free ShowOffice app. Off: it leaves the Apps list and the menu, and its screens say it is off.'),
  ('app_runclock', true, 'The Practice Clock app. Off: it leaves the Apps list and the menu, and its screens say it is off.'),
  ('app_ridelog', true, 'The Drill RideLog app. Off: it leaves the Apps list and the menu, and its screens say it is off.'),
  ('app_posttime', true, 'The Fan PostTime app. Off: it leaves the Apps list and the menu, and its screens say it is off.'),
  ('app_rideout', true, 'The RideOut app. Off: it leaves the Apps list and the menu, and its screens say it is off.'),
  ('app_prodesk', true, 'The ProDesk app. Off: it leaves the Apps list and the menu, and its screens say it is off.'),
  ('app_safety', true, 'The Family Safety app. Off: it leaves the Apps list and the menu, and its screens say it is off.'),
  ('app_knowledge_vaults', true, 'The Knowledge Vaults app. Off: it leaves the Apps list and the menu, and its screens say it is off.'),
  ('app_proactive_ai', true, 'The Proactive AI app. Off: it leaves the Apps list and the menu, and its screens say it is off.'),
  ('app_open_ag', true, 'The Open Ag app. Off: it leaves the Apps list and the menu, and its screens say it is off.'),
  ('app_ingestion', true, 'The Ingestion app. Off: it leaves the Apps list and the menu, and its screens say it is off.')
on conflict (key) do nothing;

-- Admin already keeps the list of switches nobody can turn off. These three join it: a parent's controls, the plans pages, and the
-- Apps list, which is the phone's way to every other app.
insert into horsegpt.rule_facts (source, rule_key, label, about, choices) values
  ('switch', 'app_safety', 'App: family safety', 'Always on.', '{true}'),
  ('switch', 'app_plans_billing', 'App: plans and billing', 'Always on.', '{true}'),
  ('switch', 'app_app_store', 'App: the Apps list', 'Always on, so a member can always reach the other apps.', '{true}')
on conflict (source, rule_key) do nothing;

create table if not exists horsegpt.member_app_choices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  app_key text not null check (app_key ~ '^[a-z][a-z0-9-]{1,60}$'),
  pin_order integer check (pin_order between 1 and 100),
  pin_saved_at timestamptz,
  hidden boolean not null default false,
  on_page boolean not null default false,
  opens integer not null default 0 check (opens >= 0),
  last_opened_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, app_key)
);
create index if not exists idx_member_app_choices_app on horsegpt.member_app_choices (app_key);
alter table horsegpt.member_app_choices enable row level security;
alter table horsegpt.member_app_choices force row level security;
create policy member_app_choices_mine on horsegpt.member_app_choices for select to authenticated using (user_id = (select auth.uid()));
revoke all on horsegpt.member_app_choices from public, anon, authenticated;
grant select on horsegpt.member_app_choices to authenticated;
grant select, insert, update, delete on horsegpt.member_app_choices to service_role;
comment on table horsegpt.member_app_choices is 'What one member did with one app: pinned, hidden, shown on their page, how often opened. Only they can read it.';

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('app_pins_max', '8'::jsonb, false, false, 'How many apps one member can pin.', 'integer', 1, 40, null, false, 'Pinned apps per member', 'Apps', 'apps'),
  ('app_recent_max', '6'::jsonb, false, false, 'How many apps show under Opened lately on the Apps page. 0 hides the row.', 'integer', 0, 40, null, false, 'Apps under Opened lately', 'Apps', 'apps')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'app-store', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('app_pins_max', 'app_recent_max')
on conflict (key) do nothing;

-- One rule says who an app is on for: horsegpt.app_state(), the same answer the menus and every page obey. These two read it by app name.
create or replace function horsegpt.app_switch_key(p_app text)
returns text language sql immutable set search_path = '' as $$ select 'app_' || replace(p_app, '-', '_') $$;

create or replace function horsegpt.app_stays_on(p_app text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.rule_facts x where x.source = 'switch' and x.rule_key = horsegpt.app_switch_key(p_app) and x.choices = '{true}');
$$;

-- May this member pin or pick this app? Later files add the apps members make themselves.
create or replace function horsegpt.app_choosable(p_app text, p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.app_catalog a where a.app_key = p_app and a.in_store
                   and (a.audience = 'members' or horsegpt.is_admin()));
$$;

-- The whole Apps list for the member asking, with their own picks on each row. Until they change their pins they see the starting ones.
create or replace function horsegpt.app_list()
returns table (app_key text, name text, tagline text, description text, category text, icon text, tone text, home_path text, sort_order integer,
               in_store boolean, pinnable boolean, always_on boolean, audience text, age_rating text, permissions text[], approval text,
               is_on boolean, pin_order integer, hidden boolean, on_page boolean, opens integer, last_opened_at timestamptz)
language sql stable security definer set search_path = '' as $$
  with me as (select (select auth.uid()) as id),
       off as (select horsegpt.app_state() -> 'off' as keys),
       saved as (select exists (select 1 from horsegpt.member_app_choices c, me where c.user_id = me.id and c.pin_saved_at is not null) as yes)
  select a.app_key, a.name, a.tagline, a.description, a.category, a.icon, a.tone, a.home_path, a.sort_order, a.in_store, a.pinnable, horsegpt.app_stays_on(a.app_key),
         a.audience, a.age_rating, a.permissions, a.approval, not off.keys ? horsegpt.app_switch_key(a.app_key),
         case when saved.yes then c.pin_order else a.default_pin end,
         coalesce(c.hidden, false), coalesce(c.on_page, false), coalesce(c.opens, 0), c.last_opened_at
    from horsegpt.app_catalog a cross join me cross join off cross join saved
    left join horsegpt.member_app_choices c on c.user_id = me.id and c.app_key = a.app_key
   where horsegpt.is_member() and (a.audience = 'members' or horsegpt.is_admin())
   order by a.sort_order, a.app_key;
$$;

-- Saves the member's pins as one ordered list, so two phones never mix half a change.
create or replace function horsegpt.app_pins_save(p_apps text[])
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_apps text[]; v_app text; v_n integer := 0;
begin
  if v_me is null or not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if coalesce(cardinality(p_apps), 0) > 100 then raise exception 'HG_TOO_MANY: pins' using errcode = '54000'; end if;
  select coalesce(array_agg(x.app order by x.n), '{}') into v_apps
    from (select distinct on (u.app) u.app, u.n from unnest(p_apps) with ordinality u(app, n) where u.app is not null order by u.app, u.n) x;
  if cardinality(v_apps) > horsegpt.setting_int('app_pins_max', 8) then
    raise exception 'HG_TOO_MANY: pins' using errcode = '54000';
  end if;
  foreach v_app in array v_apps loop
    if not horsegpt.app_choosable(v_app, v_me)
       or exists (select 1 from horsegpt.app_catalog a where a.app_key = v_app and not a.pinnable) then
      raise exception 'HG_BAD_VALUE: this app cannot be pinned' using errcode = '22023';
    end if;
  end loop;
  perform pg_advisory_xact_lock(hashtextextended('app_pins:' || v_me, 0));
  update horsegpt.member_app_choices set pin_order = null, pin_saved_at = now() where user_id = v_me;
  -- An empty list is a choice too: the starting pins are written down as taken off, so they don't come back.
  insert into horsegpt.member_app_choices (user_id, app_key, pin_saved_at)
  select v_me, a.app_key, now() from horsegpt.app_catalog a where a.default_pin is not null
  on conflict (user_id, app_key) do nothing;
  foreach v_app in array v_apps loop
    v_n := v_n + 1;
    insert into horsegpt.member_app_choices (user_id, app_key, pin_order, pin_saved_at) values (v_me, v_app, v_n, now())
    on conflict (user_id, app_key) do update set pin_order = excluded.pin_order, pin_saved_at = excluded.pin_saved_at;
  end loop;
end $$;

create or replace function horsegpt.app_choice_set(p_app text, p_hidden boolean default null, p_on_page boolean default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if v_me is null or not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.app_choosable(p_app, v_me) then raise exception 'HG_NOT_FOUND: no such app' using errcode = '22023'; end if;
  insert into horsegpt.member_app_choices (user_id, app_key, hidden, on_page)
  values (v_me, p_app, coalesce(p_hidden, false), coalesce(p_on_page, false))
  on conflict (user_id, app_key) do update
    set hidden = coalesce(p_hidden, horsegpt.member_app_choices.hidden), on_page = coalesce(p_on_page, horsegpt.member_app_choices.on_page);
end $$;

-- Counts an open once a minute at most, so moving around inside an app is one visit.
create or replace function horsegpt.app_opened(p_app text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if v_me is null or not horsegpt.is_member() or not horsegpt.app_choosable(p_app, v_me) then return; end if;
  insert into horsegpt.member_app_choices (user_id, app_key, opens, last_opened_at) values (v_me, p_app, 1, now())
  on conflict (user_id, app_key) do update set opens = horsegpt.member_app_choices.opens + 1, last_opened_at = now()
   where horsegpt.member_app_choices.last_opened_at is null or horsegpt.member_app_choices.last_opened_at < now() - interval '1 minute';
end $$;

-- The apps a member chose to show on their page. Never says what they pinned, hid or opened.
create or replace function horsegpt.member_page_apps(p_user uuid)
returns table (app_key text, name text, tagline text, icon text, tone text, home_path text)
language sql stable security definer set search_path = '' as $$
  select a.app_key, a.name, a.tagline, a.icon, a.tone, a.home_path
    from horsegpt.member_app_choices c join horsegpt.app_catalog a on a.app_key = c.app_key
   where c.user_id = p_user and c.on_page and a.in_store and a.audience = 'members' and horsegpt.is_member()
     and horsegpt.account_active(p_user) and not horsegpt.blocked_either(p_user) and not (select horsegpt.app_state() -> 'off') ? horsegpt.app_switch_key(a.app_key)
   order by a.sort_order;
$$;

create or replace function horsegpt.admin_app_list()
returns table (app_key text, name text, tagline text, description text, category text, icon text, tone text, home_path text, sort_order integer,
               in_store boolean, pinnable boolean, always_on boolean, audience text, default_pin integer, approval text, switch_key text,
               enabled boolean, rollout_pct integer, some_only boolean, pinned_by bigint, opened_30d bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  return query
    select a.app_key, a.name, a.tagline, a.description, a.category, a.icon, a.tone, a.home_path, a.sort_order, a.in_store, a.pinnable, horsegpt.app_stays_on(a.app_key),
           a.audience, a.default_pin, a.approval, f.key, coalesce(f.enabled, true), coalesce(f.rollout_pct, 100),
           cardinality(f.target_roles) > 0 or cardinality(f.target_plans) > 0,
           (select count(*) from horsegpt.member_app_choices c where c.app_key = a.app_key and c.pin_order is not null),
           (select count(*) from horsegpt.member_app_choices c where c.app_key = a.app_key and c.last_opened_at > now() - interval '30 days')
      from horsegpt.app_catalog a left join horsegpt.feature_flags f on f.key = horsegpt.app_switch_key(a.app_key)
     order by a.sort_order, a.app_key;
end $$;

-- One admin edit of one app. Only the named fields can change; on, off and who it is on for stay with admin_set_flag and admin_switch_audience; the address and the age mark come from the code. Only the Owner can mark an app approved.
create or replace function horsegpt.admin_app_save(p_app text, p_patch jsonb, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  a horsegpt.app_catalog%rowtype; v_bad text; v_after jsonb;
  v_fields constant text[] := array['name', 'tagline', 'description', 'category', 'icon', 'tone', 'in_store', 'pinnable', 'default_pin', 'approval'];
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' or p_patch = '{}'::jsonb then raise exception 'HG_BAD_VALUE: nothing to change' using errcode = '22023'; end if;
  select k into v_bad from jsonb_object_keys(p_patch) k where k <> all (v_fields) limit 1;
  if v_bad is not null then raise exception 'HG_BAD_VALUE: %', v_bad using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < horsegpt.audit_reason_min() then raise exception 'HG_BAD_VALUE: reason' using errcode = '22023'; end if;
  select * into a from horsegpt.app_catalog where app_key = p_app for update;
  if not found then raise exception 'HG_NOT_FOUND: no such app' using errcode = '22023'; end if;
  if p_patch ? 'approval' and p_patch ->> 'approval' is distinct from a.approval and (p_patch ->> 'approval' = 'approved' or a.approval = 'approved')
     and not horsegpt.is_owner() then
    raise exception 'Only the Owner can approve an app or take that back' using errcode = '42501';
  end if;
  if horsegpt.app_stays_on(p_app) and coalesce((p_patch ->> 'in_store')::boolean, true) is false and a.audience = 'members' then
    raise exception 'HG_BAD_VALUE: this app has to stay in the list' using errcode = '22023';
  end if;
  update horsegpt.app_catalog c set
    name = coalesce(btrim(p_patch ->> 'name'), c.name), tagline = coalesce(btrim(p_patch ->> 'tagline'), c.tagline),
    description = coalesce(btrim(p_patch ->> 'description'), c.description), category = coalesce(btrim(p_patch ->> 'category'), c.category),
    icon = coalesce(p_patch ->> 'icon', c.icon), tone = coalesce(p_patch ->> 'tone', c.tone),
    in_store = coalesce((p_patch ->> 'in_store')::boolean, c.in_store), pinnable = coalesce((p_patch ->> 'pinnable')::boolean, c.pinnable),
    default_pin = case when p_patch ? 'default_pin' then (p_patch ->> 'default_pin')::integer else c.default_pin end,
    approval = coalesce(p_patch ->> 'approval', c.approval), updated_at = now(), updated_by = (select auth.uid())
   where c.app_key = p_app returning to_jsonb(c) into v_after;
  perform horsegpt.audit_write('app.save', 'app', p_app,
    (select jsonb_object_agg(k, to_jsonb(a) -> k) from jsonb_object_keys(p_patch) k),
    (select jsonb_object_agg(k, v_after -> k) from jsonb_object_keys(p_patch) k), p_reason);
end $$;

-- The order of every app, sent whole, so the list can't end up half moved.
create or replace function horsegpt.admin_apps_order(p_apps text[], p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_before jsonb;
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < horsegpt.audit_reason_min() then raise exception 'HG_BAD_VALUE: reason' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('app_catalog_order', 0));
  if (select array_agg(a.app_key order by a.app_key) from horsegpt.app_catalog a)
     is distinct from (select array_agg(u order by u) from unnest(p_apps) u) then
    raise exception 'HG_STALE: the list changed, open it again' using errcode = '40001';
  end if;
  select jsonb_agg(a.app_key order by a.sort_order, a.app_key) into v_before from horsegpt.app_catalog a;
  update horsegpt.app_catalog a set sort_order = u.n * 10, updated_at = now(), updated_by = (select auth.uid())
    from unnest(p_apps) with ordinality u(k, n) where a.app_key = u.k and a.sort_order <> u.n * 10;
  perform horsegpt.audit_write('app.order', 'app', 'all', v_before, to_jsonb(p_apps), p_reason);
end $$;

revoke all on function horsegpt.app_switch_key(text), horsegpt.app_stays_on(text), horsegpt.app_choosable(text, uuid) from public, anon, authenticated;
revoke all on function horsegpt.app_list(), horsegpt.app_pins_save(text[]), horsegpt.app_choice_set(text, boolean, boolean), horsegpt.app_opened(text),
  horsegpt.member_page_apps(uuid), horsegpt.admin_app_list(), horsegpt.admin_app_save(text, jsonb, text), horsegpt.admin_apps_order(text[], text)
  from public, anon, authenticated;
grant execute on function horsegpt.app_list(), horsegpt.app_pins_save(text[]), horsegpt.app_choice_set(text, boolean, boolean), horsegpt.app_opened(text),
  horsegpt.member_page_apps(uuid), horsegpt.admin_app_list(), horsegpt.admin_app_save(text, jsonb, text), horsegpt.admin_apps_order(text[], text)
  to authenticated;
create trigger member_app_choices_node after delete on horsegpt.member_app_choices for each row execute function core.sync_node_trigger();
