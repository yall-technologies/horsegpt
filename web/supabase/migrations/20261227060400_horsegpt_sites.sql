-- Ranch websites: a public page a business builds from what it already keeps here, with a contact form, news, visit counts and its own address later.
-- Undo: supabase/undo/UNDO_20261227060400_horsegpt_sites.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('sites_max', '5'::jsonb, false, false, 'How many websites one business page can have.', 'integer', 1, 100, null, false, 'Websites per page', 'Business', 'sites'),
  ('site_blocks_max', '20'::jsonb, false, false, 'How many text parts one website can hold.', 'integer', 1, 100, null, false, 'Parts on a website', 'Business', 'parts'),
  ('site_news_max', '200'::jsonb, false, false, 'How many news posts one website can keep.', 'integer', 1, 5000, null, false, 'News posts per website', 'Business', 'posts'),
  ('site_leads_visitor_day', '5'::jsonb, false, false, 'How many times one visitor can use contact forms on ranch websites in a day.', 'integer', 1, 100, null, false, 'Messages one visitor can send a day', 'Business', 'messages'),
  ('site_leads_site_day', '100'::jsonb, false, false, 'How many contact forms one website takes in a day before it stops, to keep out junk.', 'integer', 1, 10000, null, false, 'Messages one website takes a day', 'Business', 'messages'),
  ('site_items_shown', '12'::jsonb, false, false, 'How many horses, sales, offers, shows and news posts each list on a website shows.', 'integer', 1, 100, null, false, 'Items in each list', 'Business', 'items'),
  ('site_imports_day', '20'::jsonb, false, false, 'How many old web pages can be read into one website in a day.', 'integer', 1, 1000, null, false, 'Old pages read a day', 'Business', 'pages')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'yallsify', s.category, s.value_kind,
       case when s.value_kind = 'text' then jsonb_build_object('max_length', s.max_length) else jsonb_build_object('min', s.min_value, 'max', s.max_value) end,
       s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('sites_max', 'site_blocks_max', 'site_news_max', 'site_leads_visitor_day', 'site_leads_site_day', 'site_items_shown', 'site_imports_day')
on conflict (key) do nothing;
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('public_sites', true, false, 'Ranch websites open for people without an account.'),
  ('site_import', true, false, 'An owner can bring words in from their old website.'),
  ('site_domains', false, false, 'A ranch website can answer at the owner''s own web address. Needs the address added at the web host first.')
on conflict (key) do nothing;

alter table horsegpt.yallsify_sites
  add column if not exists page_id uuid references horsegpt.profiles (id) on delete cascade,
  add column if not exists tagline text check (tagline is null or char_length(tagline) <= 160),
  add column if not exists look text not null default 'barn' check (look in ('barn', 'hay', 'sky', 'ink')),
  add column if not exists blocks jsonb not null default '[]'::jsonb check (jsonb_typeof(blocks) = 'array' and pg_column_size(blocks) <= 60000),
  add column if not exists phone text check (phone is null or char_length(phone) <= 30),
  add column if not exists email text check (email is null or char_length(email) <= 200),
  add column if not exists address text check (address is null or char_length(address) <= 200),
  add column if not exists hours text check (hours is null or char_length(hours) <= 300),
  add column if not exists shows text[] not null default '{horses,sales,offers,events,news,answers}',
  add column if not exists contact_form boolean not null default true,
  add column if not exists domain text check (domain is null or domain ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$'),
  add column if not exists domain_key text,
  add column if not exists domain_ok_at timestamptz,
  add column if not exists import_day date,
  add column if not exists import_count integer not null default 0 check (import_count >= 0),
  add column if not exists hidden_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();
create index if not exists yallsify_sites_page_idx on horsegpt.yallsify_sites (page_id);
create unique index if not exists yallsify_sites_domain_idx on horsegpt.yallsify_sites (domain) where domain_ok_at is not null;
create policy yallsify_sites_desk on horsegpt.yallsify_sites for select to authenticated using (page_id in (select horsegpt.my_page_ids()));
create or replace function horsegpt.site_row_open(p_owner uuid, p_page uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select horsegpt.flag_on('public_sites') and horsegpt.public_owner_ok(p_owner) and (p_page is null or horsegpt.social_page_visible(p_page));
$$;
revoke all on function horsegpt.site_row_open(uuid, uuid) from public, anon, authenticated;
grant execute on function horsegpt.site_row_open(uuid, uuid) to authenticated, service_role;
-- A site an admin hid, one owned by somebody under 18, one whose page is private, or any site while websites are switched off never shows to others, whatever its published mark says.
create policy yallsify_sites_open on horsegpt.yallsify_sites as restrictive for select to anon, authenticated using (owner_id = (select auth.uid()) or page_id in (select horsegpt.my_page_ids()) or (hidden_at is null and horsegpt.site_row_open(owner_id, page_id)));

create table if not exists horsegpt.site_leads (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references horsegpt.yallsify_sites (id) on delete cascade,
  page_id uuid not null references horsegpt.profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 120),
  phone text check (phone is null or phone ~ '^[0-9]{7,15}$'),
  email text check (email is null or (char_length(email) <= 200 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  message text not null check (char_length(btrim(message)) between 2 and 2000),
  about text check (about is null or char_length(about) <= 160),
  may_contact boolean not null default false,
  visitor text not null check (char_length(visitor) <= 64),
  status text not null default 'new' check (status in ('new', 'kept', 'junk')),
  person_id uuid references horsegpt.crm_people (id) on delete set null,
  created_at timestamptz not null default now(),
  check (phone is not null or email is not null)
);
create index if not exists site_leads_page_idx on horsegpt.site_leads (page_id, created_at desc);
create index if not exists site_leads_site_idx on horsegpt.site_leads (site_id, created_at desc);
create index if not exists site_leads_visitor_idx on horsegpt.site_leads (visitor, created_at desc);
create table if not exists horsegpt.site_news (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references horsegpt.yallsify_sites (id) on delete cascade,
  page_id uuid not null references horsegpt.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 3 and 120),
  body text not null check (char_length(btrim(body)) between 1 and 8000),
  shown boolean not null default true,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists site_news_site_idx on horsegpt.site_news (site_id, created_at desc);
create table if not exists horsegpt.site_visits (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references horsegpt.yallsify_sites (id) on delete cascade,
  page_id uuid not null references horsegpt.profiles (id) on delete cascade,
  day date not null default current_date,
  came_from text not null default 'link' check (came_from in ('link', 'search', 'social', 'code')),
  visits integer not null default 0 check (visits >= 0),
  unique (site_id, day, came_from)
);
alter table horsegpt.site_leads enable row level security;
alter table horsegpt.site_leads force row level security;
alter table horsegpt.site_news enable row level security;
alter table horsegpt.site_news force row level security;
alter table horsegpt.site_visits enable row level security;
alter table horsegpt.site_visits force row level security;
revoke all on horsegpt.site_leads, horsegpt.site_news, horsegpt.site_visits from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.site_leads, horsegpt.site_news, horsegpt.site_visits to service_role;
create policy site_leads_desk on horsegpt.site_leads for select to authenticated using (page_id in (select horsegpt.my_page_ids()));
grant select on horsegpt.site_leads to authenticated;
create policy site_news_desk on horsegpt.site_news for select to authenticated using (page_id in (select horsegpt.my_page_ids()));
grant select on horsegpt.site_news to authenticated;
create policy site_visits_desk on horsegpt.site_visits for select to authenticated using (page_id in (select horsegpt.my_page_ids()));
grant select on horsegpt.site_visits to authenticated;
insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('site_leads', 'id', '{id}', 'crm_subscription_consent', 'site_lead', null, 'name', null, 'belongs_to', true, true, 'Somebody who filled in the contact form on a ranch website. The page''s team reads it and adds them to its contact list.'),
  ('site_news', 'id', '{id}', 'post_media_content', 'site_news', null, 'title', 'created_by', 'created_by', true, true, 'A news post on a ranch website.'),
  ('site_visits', 'id', '{id}', 'document_artifact', 'site_visit', null, null, null, 'belongs_to', true, true, 'How many times a ranch website was opened on a day, and from where. Nothing about the visitor is kept.')
on conflict (home_table) do nothing;
create trigger site_leads_node after delete on horsegpt.site_leads for each row execute function core.sync_node_trigger();
comment on table horsegpt.site_leads is 'Somebody who filled in the contact form on a ranch website. The page''s team reads it and adds them to its contact list.';
create trigger site_news_node after delete on horsegpt.site_news for each row execute function core.sync_node_trigger();
comment on table horsegpt.site_news is 'A news post on a ranch website.';
create trigger site_visits_node after delete on horsegpt.site_visits for each row execute function core.sync_node_trigger();
comment on table horsegpt.site_visits is 'How many times a ranch website was opened on a day, and from where. Nothing about the visitor is kept.';

-- A website belongs to its page: when the page changes hands, so does the website. An own web address was proven by the last owner, so it comes off.
create or replace function horsegpt.site_page_moved() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.yallsify_sites s set owner_id = coalesce(new.owner_id, s.owner_id), published = s.published and new.owner_id is not null, domain = null, domain_key = null, domain_ok_at = null, updated_at = now() where s.page_id = new.id;
  return null;
end $$;
create trigger site_page_moved after update of owner_id on horsegpt.profiles for each row when (old.owner_id is distinct from new.owner_id) execute function horsegpt.site_page_moved();
revoke all on function horsegpt.site_page_moved() from public, anon, authenticated;
grant execute on function horsegpt.site_page_moved() to service_role;

create or replace function horsegpt.site_save(p_page uuid, p_site uuid, p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_owner uuid; v_max int := horsegpt.setting_int('sites_max', 5); v_blocks jsonb; v_slug text := lower(btrim(p ->> 'slug')); v_shows text[];
begin
  if not horsegpt.speaks_for_page(p_page) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  select p2.owner_id into v_owner from horsegpt.profiles p2 where p2.id = p_page;
  if not horsegpt.public_owner_ok(v_owner) then raise exception 'HG_ADULTS_ONLY' using errcode = '42501'; end if;
  if v_slug in ('new', 'admin', 'api', 'help', 'mine') then raise exception 'HG_ADDRESS_TAKEN' using errcode = '22023'; end if;
  if exists (select 1 from horsegpt.yallsify_sites s where s.slug = v_slug and s.id is distinct from p_site) then raise exception 'HG_ADDRESS_TAKEN' using errcode = '22023'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('title', left(btrim(coalesce(b ->> 'title', '')), 120), 'body', left(btrim(coalesce(b ->> 'body', '')), 4000))), '[]') into v_blocks
    from (select b from jsonb_array_elements(coalesce(p -> 'blocks', '[]')) b where btrim(coalesce(b ->> 'body', '')) <> '' limit horsegpt.setting_int('site_blocks_max', 20)) x;
  select coalesce(array_agg(x), '{}') into v_shows from jsonb_array_elements_text(coalesce(p -> 'shows', '[]')) x where x in ('horses', 'sales', 'offers', 'events', 'news', 'answers');
  if p_site is null then
    perform pg_advisory_xact_lock(hashtextextended('site_save' || p_page::text, 0));
    if (select count(*) from horsegpt.yallsify_sites s where s.page_id = p_page) >= v_max then raise exception 'HG_RATE_LIMIT: % at most', v_max using errcode = '54000'; end if;
    insert into horsegpt.yallsify_sites (owner_id, page_id, slug, title) values (v_owner, p_page, v_slug, btrim(p ->> 'title')) returning id into v_id;
  else
    select s.id into v_id from horsegpt.yallsify_sites s where s.id = p_site and s.page_id = p_page for update;
    if v_id is null then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  end if;
  update horsegpt.yallsify_sites s set slug = v_slug, title = btrim(p ->> 'title'), tagline = nullif(btrim(coalesce(p ->> 'tagline', '')), ''), look = coalesce(p ->> 'look', s.look), blocks = v_blocks, phone = nullif(btrim(coalesce(p ->> 'phone', '')), ''),
    email = nullif(lower(btrim(coalesce(p ->> 'email', ''))), ''), address = nullif(btrim(coalesce(p ->> 'address', '')), ''), hours = nullif(btrim(coalesce(p ->> 'hours', '')), ''), shows = v_shows, contact_form = coalesce((p ->> 'contact_form')::boolean, true), updated_at = now() where s.id = v_id;
  return v_id;
end $$;

create or replace function horsegpt.site_publish(p_site uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.yallsify_sites s set published = coalesce(p_on, false), updated_at = now() where s.id = p_site and horsegpt.speaks_for_page(s.page_id);
  if not found then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
end $$;
create or replace function horsegpt.site_drop(p_site uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from horsegpt.yallsify_sites s where s.id = p_site and not s.published and horsegpt.speaks_for_page(s.page_id);
  if not found then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
end $$;
create or replace function horsegpt.site_domain_ask(p_site uuid, p_domain text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_key text := 'horsegpt-site-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 20); v_dom text := nullif(regexp_replace(lower(btrim(coalesce(p_domain, ''))), '^www\.', ''), '');
begin
  if not horsegpt.flag_on('site_domains') then raise exception 'HG_OFF' using errcode = '42501'; end if;
  if v_dom ~ '(^|\.)horsegpt\.' then raise exception 'HG_ADDRESS_TAKEN' using errcode = '22023'; end if;
  update horsegpt.yallsify_sites s set domain = v_dom, domain_key = case when v_dom is null then null when s.domain = v_dom then s.domain_key else v_key end, domain_ok_at = case when s.domain is not distinct from v_dom then s.domain_ok_at end, updated_at = now()
   where s.id = p_site and horsegpt.speaks_for_page(s.page_id) returning s.domain_key into v_key;
  if not found then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  return v_key;
end $$;
-- The server calls this only after it found the site's own key in the address's public records.
create or replace function horsegpt.site_domain_ok(p_site uuid, p_domain text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.yallsify_sites s set domain_ok_at = null where s.domain = p_domain and s.id <> p_site;
  update horsegpt.yallsify_sites s set domain_ok_at = now() where s.id = p_site and s.domain = p_domain;
end $$;
create or replace function horsegpt.site_for_domain(p_domain text) returns text
language sql stable security definer set search_path = '' as $$
  select s.slug from horsegpt.yallsify_sites s where s.domain = regexp_replace(lower(p_domain), '^www\.', '') and s.domain_ok_at is not null and s.published and s.hidden_at is null and horsegpt.flag_on('site_domains');
$$;
-- One read of an old web page: counts it, and refuses when the switch is off, the site isn't yours or the day's number is used up.
create or replace function horsegpt.site_import_take(p_site uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_page uuid; v_used int; v_max int := horsegpt.setting_int('site_imports_day', 20);
begin
  if not horsegpt.flag_on('site_import') then raise exception 'HG_OFF' using errcode = '42501'; end if;
  select s.page_id, case when s.import_day = current_date then s.import_count else 0 end into v_page, v_used from horsegpt.yallsify_sites s where s.id = p_site for update;
  if v_page is null or not horsegpt.speaks_for_page(v_page) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  if v_used >= v_max then raise exception 'HG_DAY_LIMIT' using errcode = '54000'; end if;
  update horsegpt.yallsify_sites s set import_day = current_date, import_count = v_used + 1 where s.id = p_site;
end $$;
revoke all on function horsegpt.site_import_take(uuid) from public, anon, authenticated;
grant execute on function horsegpt.site_import_take(uuid) to authenticated, service_role;

create or replace function horsegpt.site_news_save(p_site uuid, p_news uuid, p_title text, p_body text, p_shown boolean default true, p_drop boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_page uuid; v_id uuid; v_max int := horsegpt.setting_int('site_news_max', 200);
begin
  select s.page_id into v_page from horsegpt.yallsify_sites s where s.id = p_site;
  if v_page is null or not horsegpt.speaks_for_page(v_page) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  if p_drop then delete from horsegpt.site_news n where n.id = p_news and n.site_id = p_site; return p_news; end if;
  if p_news is null then
    if (select count(*) from horsegpt.site_news n where n.site_id = p_site) >= v_max then raise exception 'HG_RATE_LIMIT: % at most', v_max using errcode = '54000'; end if;
    insert into horsegpt.site_news (site_id, page_id, title, body, shown, created_by) values (p_site, v_page, btrim(p_title), btrim(p_body), coalesce(p_shown, true), (select auth.uid())) returning id into v_id;
  else
    update horsegpt.site_news n set title = btrim(p_title), body = btrim(p_body), shown = coalesce(p_shown, true) where n.id = p_news and n.site_id = p_site returning n.id into v_id;
    if v_id is null then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  end if;
  return v_id;
end $$;

-- Everything a visitor without an account may see, and nothing else: what the owner typed for the site, horses and sales already marked public, live offers for anybody, coming shows, news and answers chosen to show.
create or replace function horsegpt.site_public(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s horsegpt.yallsify_sites%rowtype; n int := horsegpt.setting_int('site_items_shown', 12); pg record;
begin
  select * into s from horsegpt.yallsify_sites x where x.slug = lower(p_slug) and x.published and x.hidden_at is null and x.page_id is not null and horsegpt.public_owner_ok(x.owner_id) and horsegpt.flag_on('public_sites');
  if not found then return null; end if;
  select p.slug, p.name, p.photo_path into pg from horsegpt.profiles p where p.id = s.page_id and p.hidden_at is null and p.visibility <> 'private' and not p.is_minor;
  if pg.slug is null then return null; end if;
  return jsonb_build_object('id', s.id, 'slug', s.slug, 'title', s.title, 'tagline', s.tagline, 'look', s.look, 'blocks', s.blocks, 'phone', s.phone, 'email', s.email, 'address', s.address, 'hours', s.hours, 'contact_form', s.contact_form, 'page_slug', pg.slug, 'page_name', pg.name,
    'horses', case when 'horses' = any (s.shows) then (select coalesce(jsonb_agg(x), '[]') from (select a.name, a.breed, a.sex, a.color, a.foal_year, a.sire, a.dam from horsegpt.animals a where a.farm_id = s.page_id and a.audience = 'public' and a.hidden_at is null and horsegpt.public_owner_ok(a.owner_id) and (not horsegpt.is_test_account(a.owner_id) or horsegpt.is_test_account(s.owner_id)) order by a.name limit n) x) end,
    'sales', case when 'sales' = any (s.shows) then (select coalesce(jsonb_agg(x), '[]') from (select l.id, l.title, l.kind, l.price_cents, l.price_mode, l.breed, l.sex, l.foal_year, l.city, l.state, left(l.description, 300) as words from horsegpt.listings l where l.profile_id = s.page_id and l.status = 'active' and l.expires_at > now() and horsegpt.public_owner_ok(l.seller_id) and (not horsegpt.is_test_account(l.seller_id) or horsegpt.is_test_account(s.owner_id)) order by l.created_at desc limit n) x) end,
    'offers', case when 'offers' = any (s.shows) and horsegpt.flag_on('page_offers') then (select coalesce(jsonb_agg(x), '[]') from (select o.title, o.details, o.kind, o.percent_off, o.amount_cents, o.ends_on from horsegpt.page_offers o where o.page_id = s.page_id and o.status = 'live' and not o.followers_only and o.starts_on <= horsegpt.day_first() and (o.ends_on is null or o.ends_on >= horsegpt.day_last()) and (o.max_uses is null or o.max_uses > (select count(*) from horsegpt.page_offer_uses u where u.offer_id = o.id)) order by o.ends_on nulls last limit n) x) end,
    'events', case when 'events' = any (s.shows) then (select coalesce(jsonb_agg(x), '[]') from (select e.name, e.slug, e.kind, e.starts_on, e.ends_on, e.venue, e.city, e.state from horsegpt.events e where e.producer_profile_id = s.page_id and e.status in ('published', 'live') and e.hidden_at is null and coalesce(e.ends_on, e.starts_on) >= horsegpt.day_last() order by e.starts_on limit n) x) end,
    'news', case when 'news' = any (s.shows) then (select coalesce(jsonb_agg(x), '[]') from (select w.id, w.title, w.body, w.created_at from horsegpt.site_news w where w.site_id = s.id and w.shown order by w.created_at desc limit n) x) end,
    'answers', case when 'answers' = any (s.shows) then (select coalesce(jsonb_agg(x), '[]') from (select q.question, q.answer from horsegpt.business_ai_questions q where q.business_id = s.page_id and q.show_public and q.answer is not null order by q.answered_at desc limit n) x) end);
end $$;

create or replace function horsegpt.site_visit(p_slug text, p_from text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into horsegpt.site_visits (site_id, page_id, came_from, visits) select s.id, s.page_id, case when p_from in ('search', 'social', 'code') then p_from else 'link' end, 1 from horsegpt.yallsify_sites s where s.slug = lower(p_slug) and s.published and s.page_id is not null
  on conflict (site_id, day, came_from) do update set visits = horsegpt.site_visits.visits + 1;
end $$;

-- From the public form, through the site's server: p_visitor is a one-way mark of the visitor's connection, used only to hold back junk.
create or replace function horsegpt.site_lead_add(p_slug text, p jsonb, p_visitor text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare s horsegpt.yallsify_sites%rowtype; v_id uuid; v_phone text := horsegpt.crm_digits(p ->> 'phone');
begin
  select * into s from horsegpt.yallsify_sites x where x.slug = lower(p_slug) and x.published and x.contact_form and x.hidden_at is null and x.page_id is not null and horsegpt.public_owner_ok(x.owner_id) and horsegpt.flag_on('public_sites');
  if not found then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if nullif(btrim(coalesce(p ->> 'phone', '')), '') is not null and v_phone is null then raise exception 'HG_BAD_PHONE' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.site_leads l where l.visitor = p_visitor and l.created_at > now() - interval '1 day') >= horsegpt.setting_int('site_leads_visitor_day', 5)
     or (select count(*) from horsegpt.site_leads l where l.site_id = s.id and l.created_at > now() - interval '1 day') >= horsegpt.setting_int('site_leads_site_day', 100) then raise exception 'HG_DAY_LIMIT' using errcode = '54000'; end if;
  insert into horsegpt.site_leads (site_id, page_id, name, phone, email, message, about, may_contact, visitor)
  values (s.id, s.page_id, btrim(p ->> 'name'), v_phone, nullif(lower(btrim(coalesce(p ->> 'email', ''))), ''), btrim(p ->> 'message'), nullif(btrim(coalesce(p ->> 'about', '')), ''), coalesce((p ->> 'may_contact')::boolean, false), p_visitor) returning id into v_id;
  perform horsegpt.page_team_tell(s.page_id, 'site_lead', 'New message from your website', btrim(p ->> 'name') || ': ' || left(btrim(p ->> 'message'), 200), '/sites/mine/messages?page=' || s.page_id, 'site_lead', v_id);
  return v_id;
end $$;

-- Keep puts the visitor on the contact list, or ties the message to the person already there. Somebody who didn't say yes to being contacted is kept as answer only.
create or replace function horsegpt.site_lead_set(p_lead uuid, p_status text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare l horsegpt.site_leads%rowtype; v_person uuid;
begin
  select * into l from horsegpt.site_leads x where x.id = p_lead for update;
  if l.id is null or not horsegpt.speaks_for_page(l.page_id) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  if p_status = 'kept' and l.person_id is null then
    select k.id into v_person from horsegpt.crm_people k where k.page_id = l.page_id and ((l.phone is not null and k.phone = l.phone) or (l.email is not null and lower(k.email) = l.email)) limit 1;
    if v_person is null then v_person := horsegpt.crm_save(l.page_id, null, jsonb_build_object('name', l.name, 'phone', l.phone, 'email', l.email, 'source', 'site')); 
      if not l.may_contact then update horsegpt.crm_people k set do_not_contact = true, about = 'Wrote from the website. Answer their message only: they didn''t say yes to more.' where k.id = v_person; end if;
    end if;
    update horsegpt.crm_people k set hidden_at = null where k.id = v_person and k.hidden_at is not null;
    -- The follow-up already planned with somebody on the list stays as it is.
    perform horsegpt.crm_note_add(v_person, 'note', left('From the website: ' || l.message, 2000), k.next_on, k.next_what) from horsegpt.crm_people k where k.id = v_person;
  end if;
  update horsegpt.site_leads x set status = p_status, person_id = coalesce(v_person, x.person_id) where x.id = l.id;
  return coalesce(v_person, l.person_id);
end $$;

-- A printed code opens the page's public website when it has one, so somebody without an account sees something; otherwise the member page.
create or replace function horsegpt.kit_scan(p_code text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_page uuid; v_to text;
begin
  update horsegpt.studio_promo_kits k set scans = k.scans + 1, last_scan_at = now() where k.code = lower(p_code) returning k.business_id into v_page;
  if v_page is null then return null; end if;
  select '/sites/' || s.slug || '?from=code' into v_to from horsegpt.yallsify_sites s
   where s.page_id = v_page and s.published and s.hidden_at is null and horsegpt.flag_on('public_sites') and horsegpt.site_public(s.slug) is not null order by s.updated_at desc limit 1;
  return coalesce(v_to, (select '/profiles/' || p.slug from horsegpt.profiles p where p.id = v_page));
end $$;

-- A member's question from the public website, now told to the people who run its page. Under 18 is refused, the same as page_ask.
create or replace function horsegpt.yallsify_ask(p_site uuid, p_question text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_page uuid;
begin
  if not horsegpt.is_member() then raise exception 'HG_SIGNED_OUT: sign in to ask' using errcode = '42501'; end if;
  if horsegpt.is_minor_account((select auth.uid())) then raise exception 'HG_ASK_PARENT' using errcode = '42501'; end if;
  select s.page_id into v_page from horsegpt.yallsify_sites s where s.id = p_site and s.hidden_at is null and (s.published or s.owner_id = (select auth.uid())) and not horsegpt.blocked_either(s.owner_id);
  if not found then raise exception 'HG_NOT_FOUND: site' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.yallsify_questions q where q.asker_id = (select auth.uid()) and q.created_at > now() - interval '1 day') >= horsegpt.setting_int('page_questions_per_day', 20) then raise exception 'HG_DAY_LIMIT' using errcode = '54000'; end if;
  insert into horsegpt.yallsify_questions (site_id, asker_id, question) values (p_site, (select auth.uid()), btrim(p_question)) returning id into v_id;
  if v_page is not null then perform horsegpt.page_team_tell(v_page, 'site_question', 'New question from your website', left(btrim(p_question), 200), '/sites/mine/messages?page=' || v_page, 'site_question', v_id); end if;
  return v_id;
end $$;
create or replace function horsegpt.site_questions(p_page uuid) returns table (id uuid, site_id uuid, who text, question text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.speaks_for_page(p_page) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  return query select q.id, q.site_id, coalesce(horsegpt.safe_name(q.asker_id), 'Someone who has left'), q.question, q.created_at
    from horsegpt.yallsify_questions q join horsegpt.yallsify_sites s on s.id = q.site_id where s.page_id = p_page and not horsegpt.blocked_either(q.asker_id) order by q.created_at desc limit 200;
end $$;
revoke all on function horsegpt.site_questions(uuid) from public, anon, authenticated;
grant execute on function horsegpt.site_questions(uuid) to authenticated, service_role;

create or replace function horsegpt.site_board(p_page uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.speaks_for_page(p_page) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  return jsonb_build_object('days', horsegpt.setting_int('studio_look_back_days', 30), 'sites', (select count(*) from horsegpt.yallsify_sites s where s.page_id = p_page and s.published), 'leads', (select count(*) from horsegpt.site_leads l where l.page_id = p_page and l.status = 'new'),
    'visits', (select coalesce(sum(v.visits), 0) from horsegpt.site_visits v where v.page_id = p_page and v.day > current_date - horsegpt.setting_int('studio_look_back_days', 30)),
    'from', (select coalesce(jsonb_object_agg(x.came_from, x.n), '{}') from (select v.came_from, sum(v.visits) as n from horsegpt.site_visits v where v.page_id = p_page and v.day > current_date - horsegpt.setting_int('studio_look_back_days', 30) group by 1) x));
end $$;

revoke all on function horsegpt.site_save(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function horsegpt.site_save(uuid, uuid, jsonb) to authenticated, service_role;
revoke all on function horsegpt.site_publish(uuid, boolean) from public, anon, authenticated;
grant execute on function horsegpt.site_publish(uuid, boolean) to authenticated, service_role;
revoke all on function horsegpt.site_drop(uuid) from public, anon, authenticated;
grant execute on function horsegpt.site_drop(uuid) to authenticated, service_role;
revoke all on function horsegpt.site_domain_ask(uuid, text) from public, anon, authenticated;
grant execute on function horsegpt.site_domain_ask(uuid, text) to authenticated, service_role;
revoke all on function horsegpt.site_domain_ok(uuid, text) from public, anon, authenticated;
grant execute on function horsegpt.site_domain_ok(uuid, text) to service_role;
revoke all on function horsegpt.site_for_domain(text) from public, anon, authenticated;
grant execute on function horsegpt.site_for_domain(text) to service_role;
revoke all on function horsegpt.site_news_save(uuid, uuid, text, text, boolean, boolean) from public, anon, authenticated;
grant execute on function horsegpt.site_news_save(uuid, uuid, text, text, boolean, boolean) to authenticated, service_role;
revoke all on function horsegpt.site_public(text) from public, anon, authenticated;
grant execute on function horsegpt.site_public(text) to service_role;
revoke all on function horsegpt.site_visit(text, text) from public, anon, authenticated;
grant execute on function horsegpt.site_visit(text, text) to service_role;
revoke all on function horsegpt.site_lead_add(text, jsonb, text) from public, anon, authenticated;
grant execute on function horsegpt.site_lead_add(text, jsonb, text) to service_role;
revoke all on function horsegpt.site_lead_set(uuid, text) from public, anon, authenticated;
grant execute on function horsegpt.site_lead_set(uuid, text) to authenticated, service_role;
revoke all on function horsegpt.site_board(uuid) from public, anon, authenticated;
grant execute on function horsegpt.site_board(uuid) to authenticated, service_role;
