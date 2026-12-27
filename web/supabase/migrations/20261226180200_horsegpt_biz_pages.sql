-- Business pages: what a visitor sees, what the business and its team change, finding a pro with filters, fixes others suggest, and saving a page to my pros.
-- Undo: supabase/undo/UNDO_20261226180200_horsegpt_biz_pages.sql

create or replace function horsegpt.biz_shown(p_page uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.social_page_visible(p_page) and exists (select 1 from horsegpt.profiles p where p.id = p_page and not p.is_minor and horsegpt.test_row_visible(p.owner_id)
    and p.kind::text in ('farm', 'business', 'trainer', 'organization', 'producer'));
$$;

-- How others see a member's name here: first name and an initial, only initials for anybody under 18.
create or replace function horsegpt.biz_name(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select case when horsegpt.is_minor_account(a.user_id) then left(a.first_name, 1) || '. ' || left(a.last_name, 1) || '.' else a.first_name || ' ' || left(a.last_name, 1) || '.' end
    from horsegpt.accounts a where a.user_id = p_user), 'A member');
$$;

create or replace function horsegpt.biz_open_now(p_hours jsonb, p_tz text)
returns boolean language sql stable set search_path = '' as $$
  select case when jsonb_array_length(coalesce(p_hours, '[]')) = 0 then null else exists (select 1 from jsonb_array_elements(p_hours) h, (select now() at time zone p_tz as t) n
    where (h->>'dow')::int = extract(dow from n.t)::int and to_char(n.t, 'HH24:MI') >= h->>'start' and to_char(n.t, 'HH24:MI') < h->>'end') end;
$$;

create or replace function horsegpt.biz_check_hours(p_hours jsonb, p_tz text)
returns void language plpgsql stable set search_path = '' as $$
declare h jsonb;
begin
  perform horsegpt.biz_need(jsonb_typeof(p_hours) = 'array' and exists (select 1 from pg_catalog.pg_timezone_names z where z.name = p_tz), 'HG_BAD_TIMES');
  for h in select * from jsonb_array_elements(p_hours) loop
    perform horsegpt.biz_need((h->>'dow') ~ '^[0-6]$' and (h->>'start') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' and (h->>'end') ~ '^(([01][0-9]|2[0-3]):[0-5][0-9]|24:00)$' and (h->>'end') > (h->>'start'), 'HG_BAD_TIMES');
  end loop;
end $$;

-- Miles between two points.
create or replace function horsegpt.biz_miles(p_lat numeric, p_lng numeric, q_lat numeric, q_lng numeric)
returns numeric language sql immutable set search_path = '' as $$
  select case when p_lat is null or p_lng is null or q_lat is null or q_lng is null then null else
    (3959 * 2 * asin(least(1, sqrt(power(sin(radians(q_lat - p_lat) / 2), 2) + cos(radians(p_lat)) * cos(radians(q_lat)) * power(sin(radians(q_lng - p_lng) / 2), 2)))))::numeric end;
$$;

-- How fast a business answers: an unanswered request counts as time still passing, so silence never looks quick.
create or replace function horsegpt.biz_reply_mark(p_page uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case when count(*) < horsegpt.setting_int('reply_badge_min', 3) then null
    when avg(x.m) <= horsegpt.setting_int('reply_badge_hour_minutes', 60) then 'hour' when avg(x.m) <= horsegpt.setting_int('reply_badge_hours_minutes', 240) then 'hours'
    when avg(x.m) <= horsegpt.setting_int('reply_badge_day_minutes', 1440) then 'day' end
  from (select extract(epoch from coalesce(a.replied_at, now()) - a.sent_at) / 60 as m from horsegpt.biz_ask_pros a
         where a.profile_id = p_page and a.sent_at > now() - interval '1 day' * horsegpt.setting_int('reply_badge_days', 90)) x;
$$;

create or replace function horsegpt.biz_stars(p_page uuid)
returns table (stars numeric, reviews integer, recommends integer) language sql stable security definer set search_path = '' as $$
  select round(avg(r.stars), 1), count(*)::int, (count(*) filter (where r.recommends))::int from horsegpt.biz_reviews r
   where r.profile_id = p_page and r.hidden_at is null and r.dropped_at is null and horsegpt.account_active(r.reviewer_id) and horsegpt.flag_on('directory_reviews');
$$;

-- Only the lists' own words can go on a page: live ones, or one this member proposed.
create or replace function horsegpt.biz_words(p_list text, p_keys jsonb, p_max integer)
returns text[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(x.key order by x.n), '{}') from (select t.key, min(k.n) as n from jsonb_array_elements_text(coalesce(p_keys, '[]')) with ordinality k(v, n)
    join horsegpt.biz_terms t on t.list = p_list and t.key = k.v and (t.state = 'live' or t.added_by = (select auth.uid())) group by t.key order by 2 limit p_max) x;
$$;

-- Tells members who saved a search this page now fits. A page tells the same member once in 30 days.
create or replace function horsegpt.biz_tell_searches(p_page uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare p horsegpt.profiles%rowtype; r record;
begin
  select * into p from horsegpt.profiles x where x.id = p_page and x.hidden_at is null and x.visibility = 'members' and x.service_kind is not null;
  if p.id is null then return; end if;
  for r in select distinct s.user_id from horsegpt.biz_searches s where (s.fits is null or s.fits = p.service_kind) and (s.state is null or s.state = p.state) and s.user_id <> p.owner_id
      and not exists (select 1 from horsegpt.notifications n where n.user_id = s.user_id and n.kind = 'directory_match' and n.ref_id = p.id and n.created_at > now() - interval '30 days') limit 500 loop
    perform horsegpt.notify(r.user_id, 'reminders', 'directory_match', p.name || ' is taking clients', concat_ws(', ', p.city, p.state), '/profiles/' || p.slug, p.owner_id, 'profile', p.id);
  end loop;
end $$;

-- Saves what a business page says. Only the parts sent are changed.
create or replace function horsegpt.biz_save(p_page uuid, p jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v_was text; v_new boolean; v_tz text;
begin
  perform horsegpt.biz_need(horsegpt.runs_business(p_page), 'HG_NOT_YOURS');
  insert into horsegpt.biz_details (profile_id) values (p_page) on conflict (profile_id) do nothing;
  select d.accepting, d.tz into v_was, v_tz from horsegpt.biz_details d where d.profile_id = p_page for update;
  if p ? 'hours' then perform horsegpt.biz_check_hours(p->'hours', coalesce(p->>'tz', v_tz)); end if;
  update horsegpt.biz_details d set
    categories = case when p ? 'categories' then horsegpt.biz_words('category', p->'categories', 10) else d.categories end,
    tags = case when p ? 'tags' then horsegpt.biz_words('tag', p->'tags', horsegpt.setting_int('business_tags_max', 12)) else d.tags end,
    pays = case when p ? 'pays' then horsegpt.biz_words('pay', p->'pays', 20) else d.pays end,
    accepting = case when p ? 'accepting' then nullif(p->>'accepting', '') else d.accepting end,
    accepting_note = case when p ? 'accepting_note' then nullif(btrim(p->>'accepting_note'), '') else d.accepting_note end,
    comes_to_you = case when p ? 'comes_to_you' then (p->>'comes_to_you')::boolean else d.comes_to_you end,
    area_miles = case when p ? 'area_miles' then (p->>'area_miles')::int else d.area_miles end,
    area_note = case when p ? 'area_note' then nullif(btrim(p->>'area_note'), '') else d.area_note end,
    hours = case when p ? 'hours' then p->'hours' else d.hours end, tz = coalesce(p->>'tz', d.tz),
    hours_note = case when p ? 'hours_note' then nullif(btrim(p->>'hours_note'), '') else d.hours_note end,
    phone = case when p ? 'phone' then nullif(btrim(p->>'phone'), '') else d.phone end,
    email = case when p ? 'email' then nullif(lower(btrim(p->>'email')), '') else d.email end,
    address = case when p ? 'address' then nullif(btrim(p->>'address'), '') else d.address end,
    hidden_facts = case when p ? 'hidden_facts' then array(select jsonb_array_elements_text(p->'hidden_facts')) else d.hidden_facts end,
    since_year = case when p ? 'since_year' then (p->>'since_year')::int else d.since_year end,
    takes_quotes = coalesce((p->>'takes_quotes')::boolean, d.takes_quotes), closed = coalesce((p->>'closed')::boolean, d.closed),
    goal = case when p ? 'goal' then nullif(btrim(p->>'goal'), '') else d.goal end,
    goal_count = case when p ? 'goal' then (p->>'goal_count')::int else d.goal_count end,
    goal_from = case when p ? 'goal' then coalesce(d.goal_from, current_date) else d.goal_from end,
    replies = case when p ? 'replies' then array(select left(btrim(x), 500) from jsonb_array_elements_text(p->'replies') x where btrim(x) <> '' limit 20) else d.replies end,
    updated_at = now()
   where d.profile_id = p_page returning d.accepting = 'yes' and v_was is distinct from 'yes' into v_new;
  if v_new then perform horsegpt.biz_tell_searches(p_page); end if;
end $$;

-- Adds or changes one service, photo, place, paper, travel day or deal on a page, each up to its Admin limit.
create or replace function horsegpt.biz_put(p_page uuid, p_kind text, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid := nullif(p->>'id', '')::uuid; v_n int; v_max int;
begin
  perform horsegpt.biz_need(horsegpt.runs_business(p_page), 'HG_NOT_YOURS');
  perform horsegpt.biz_need(p_kind in ('service', 'photo', 'place', 'paper', 'day', 'deal'), 'HG_BAD_WORD');
  -- A number the app never gave out is refused, so it can't be used to get past a limit.
  perform horsegpt.biz_need(v_id is null or case p_kind when 'service' then exists (select 1 from horsegpt.biz_services x where x.id = v_id and x.profile_id = p_page) when 'photo' then exists (select 1 from horsegpt.biz_photos x where x.id = v_id and x.profile_id = p_page)
    when 'place' then exists (select 1 from horsegpt.biz_places x where x.id = v_id and x.profile_id = p_page) when 'paper' then exists (select 1 from horsegpt.biz_papers x where x.id = v_id and x.profile_id = p_page)
    when 'day' then exists (select 1 from horsegpt.biz_travel_days x where x.id = v_id and x.profile_id = p_page) else exists (select 1 from horsegpt.biz_deals x where x.id = v_id and x.profile_id = p_page) end, 'HG_NOT_FOUND');
  if v_id is null then
    perform pg_advisory_xact_lock(hashtext('biz_put' || p_page::text));
    select case p_kind when 'service' then (select count(*) from horsegpt.biz_services x where x.profile_id = p_page) when 'photo' then (select count(*) from horsegpt.biz_photos x where x.profile_id = p_page)
      when 'place' then (select count(*) from horsegpt.biz_places x where x.profile_id = p_page) when 'paper' then (select count(*) from horsegpt.biz_papers x where x.profile_id = p_page)
      when 'day' then (select count(*) from horsegpt.biz_travel_days x where x.profile_id = p_page and x.day >= current_date) else (select count(*) from horsegpt.biz_deals x where x.profile_id = p_page and x.ends_on >= current_date) end,
     horsegpt.setting_int(case p_kind when 'service' then 'business_services_max' when 'photo' then 'business_photos_max' when 'place' then 'business_places_max' when 'paper' then 'business_credentials_max' when 'day' then 'route_days_max' else 'business_deals_max' end, 20)
      into v_n, v_max;
    if v_n >= v_max then raise exception 'HG_LIMIT: % at most', v_max using errcode = '54000'; end if;
    v_id := gen_random_uuid();
  end if;
  if p_kind = 'service' then
    perform horsegpt.biz_need(nullif(p->>'offer', '') is null or exists (select 1 from horsegpt.booking_offers o where o.id = (p->>'offer')::uuid and o.profile_id = p_page), 'HG_NOT_FOUND');
    insert into horsegpt.biz_services as s (id, profile_id, name, details, price_cents, price_to_cents, unit, offer_id, sort)
    values (v_id, p_page, btrim(p->>'name'), nullif(btrim(p->>'details'), ''), (p->>'price_cents')::int, (p->>'price_to_cents')::int, nullif(p->>'unit', ''), nullif(p->>'offer', '')::uuid, coalesce((p->>'sort')::int, 100))
    on conflict (id) do update set name = excluded.name, details = excluded.details, price_cents = excluded.price_cents, price_to_cents = excluded.price_to_cents, unit = excluded.unit, offer_id = excluded.offer_id, sort = excluded.sort
     where s.profile_id = p_page returning s.id into v_id;
  elsif p_kind = 'photo' then
    perform horsegpt.biz_need(p->>'path' like v_me::text || '/%', 'HG_NOT_YOURS');
    insert into horsegpt.biz_photos as s (id, profile_id, added_by, path, caption) values (v_id, p_page, v_me, p->>'path', nullif(btrim(p->>'caption'), ''))
    on conflict (id) do update set caption = excluded.caption where s.profile_id = p_page returning s.id into v_id;
  elsif p_kind = 'place' then
    insert into horsegpt.biz_places as s (id, profile_id, label, address, city, state, phone) values (v_id, p_page, btrim(p->>'label'), nullif(btrim(p->>'address'), ''), nullif(btrim(p->>'city'), ''), nullif(upper(btrim(p->>'state')), ''), nullif(btrim(p->>'phone'), ''))
    on conflict (id) do update set label = excluded.label, address = excluded.address, city = excluded.city, state = excluded.state, phone = excluded.phone where s.profile_id = p_page returning s.id into v_id;
  elsif p_kind = 'paper' then
    insert into horsegpt.biz_papers as s (id, profile_id, kind, name, issuer, number, runs_out) values (v_id, p_page, coalesce(p->>'kind', 'license'), btrim(p->>'name'), nullif(btrim(p->>'issuer'), ''), nullif(btrim(p->>'number'), ''), nullif(p->>'runs_out', '')::date)
    -- A changed paper has to be checked again.
    on conflict (id) do update set kind = excluded.kind, name = excluded.name, issuer = excluded.issuer, number = excluded.number, runs_out = excluded.runs_out, checked_at = null, checked_by = null, warned_at = null where s.profile_id = p_page returning s.id into v_id;
  elsif p_kind = 'day' then
    perform horsegpt.biz_need((p->>'day')::date >= current_date and (p->>'day')::date < current_date + 366, 'HG_BAD_DAY');
    insert into horsegpt.biz_travel_days as s (id, profile_id, day, area, state, spots, note) values (v_id, p_page, (p->>'day')::date, btrim(p->>'area'), nullif(upper(btrim(p->>'state')), ''), (p->>'spots')::int, nullif(btrim(p->>'note'), ''))
    on conflict (profile_id, day, area) do update set state = excluded.state, spots = excluded.spots, note = excluded.note returning s.id into v_id;
  else
    perform horsegpt.biz_need((p->>'ends_on')::date >= current_date, 'HG_BAD_DAY');
    insert into horsegpt.biz_deals as s (id, profile_id, title, details, ends_on) values (v_id, p_page, btrim(p->>'title'), nullif(btrim(p->>'details'), ''), (p->>'ends_on')::date)
    on conflict (id) do update set title = excluded.title, details = excluded.details, ends_on = excluded.ends_on where s.profile_id = p_page returning s.id into v_id;
  end if;
  perform horsegpt.biz_need(v_id is not null, 'HG_NOT_FOUND');
  return v_id;
end $$;

-- Takes one of them off the page. Hands back a photo's file so the app can delete it too.
create or replace function horsegpt.biz_drop(p_page uuid, p_kind text, p_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_path text;
begin
  perform horsegpt.biz_need(horsegpt.runs_business(p_page), 'HG_NOT_YOURS');
  if p_kind = 'service' then delete from horsegpt.biz_services x where x.id = p_id and x.profile_id = p_page;
  elsif p_kind = 'photo' then delete from horsegpt.biz_photos x where x.id = p_id and x.profile_id = p_page returning x.path into v_path;
  elsif p_kind = 'place' then delete from horsegpt.biz_places x where x.id = p_id and x.profile_id = p_page;
  elsif p_kind = 'paper' then delete from horsegpt.biz_papers x where x.id = p_id and x.profile_id = p_page;
  elsif p_kind = 'day' then delete from horsegpt.biz_travel_days x where x.id = p_id and x.profile_id = p_page;
  elsif p_kind = 'deal' then delete from horsegpt.biz_deals x where x.id = p_id and x.profile_id = p_page; end if;
  return v_path;
end $$;

-- Everything a visitor may see on one business page. A mobile pro's own address never shows. Private parts come only to the business.
create or replace function horsegpt.biz_page(p_page uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_runs boolean := horsegpt.runs_business(p_page); d horsegpt.biz_details%rowtype; v_claimed boolean;
begin
  if not v_runs and not horsegpt.biz_shown(p_page) then return null; end if;
  select * into d from horsegpt.biz_details x where x.profile_id = p_page;
  select p.claim_status in ('claimed', 'verified') into v_claimed from horsegpt.profiles p where p.id = p_page;
  return jsonb_build_object('id', p_page, 'runs', v_runs, 'claimed', v_claimed,
    'categories', coalesce(d.categories, '{}'), 'tags', coalesce(d.tags, '{}'), 'pays', coalesce(d.pays, '{}'), 'accepting', d.accepting, 'accepting_note', d.accepting_note,
    'comes_to_you', coalesce(d.comes_to_you, false), 'area_miles', d.area_miles, 'area_note', d.area_note, 'hours', coalesce(d.hours, '[]'), 'hours_note', d.hours_note, 'tz', coalesce(d.tz, 'America/Denver'),
    'open_now', horsegpt.biz_open_now(d.hours, d.tz), 'since_year', d.since_year, 'takes_quotes', v_claimed and coalesce(d.takes_quotes, true), 'closed', coalesce(d.closed, false), 'hidden_facts', coalesce(d.hidden_facts, '{}'),
    'phone', case when v_runs or not coalesce('phone' = any (d.hidden_facts), false) then d.phone end, 'email', case when v_runs or not coalesce('email' = any (d.hidden_facts), false) then d.email end,
    'address', case when v_runs or not (coalesce('address' = any (d.hidden_facts), false) or coalesce(d.comes_to_you, false)) then d.address end,
    'reply', horsegpt.biz_reply_mark(p_page), 'rating', (select to_jsonb(s) from horsegpt.biz_stars(p_page) s),
    'saved', exists (select 1 from horsegpt.providers v where v.source_profile_id = p_page and v.created_by = (select auth.uid())),
    'services', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'details', s.details, 'price_cents', s.price_cents, 'price_to_cents', s.price_to_cents, 'unit', s.unit, 'sort', s.sort,
        'offer_id', (select o.id from horsegpt.booking_offers o where o.id = s.offer_id and o.active)) order by s.sort, s.created_at) from horsegpt.biz_services s where s.profile_id = p_page), '[]'),
    'offers', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'title', o.title, 'minutes', o.minutes, 'price_cents', o.price_cents) order by o.created_at) from horsegpt.booking_offers o where o.profile_id = p_page and o.active), '[]'),
    'photos', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'path', h.path, 'caption', h.caption) order by h.sort, h.created_at desc) from horsegpt.biz_photos h where h.profile_id = p_page and (v_runs or not horsegpt.blocked_either(h.added_by))), '[]'),
    'places', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'label', l.label, 'city', l.city, 'state', l.state,
        -- A place keeps the page's own rules: a mobile pro's address never shows, and neither does a fact the business keeps off.
        'address', case when v_runs or not (coalesce('address' = any (d.hidden_facts), false) or coalesce(d.comes_to_you, false)) then l.address end, 'phone', case when v_runs or not coalesce('phone' = any (d.hidden_facts), false) then l.phone end) order by l.created_at) from horsegpt.biz_places l where l.profile_id = p_page), '[]'),
    'papers', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'kind', c.kind, 'name', c.name, 'issuer', c.issuer, 'number', case when v_runs then c.number end, 'runs_out', c.runs_out, 'checked', c.checked_at is not null) order by c.created_at)
        from horsegpt.biz_papers c where c.profile_id = p_page and (v_runs or c.runs_out is null or c.runs_out >= current_date)), '[]'),
    'days', case when horsegpt.flag_on('directory_travel_days') then coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'day', t.day, 'area', t.area, 'state', t.state, 'spots', t.spots, 'note', t.note,
        'asked', (select count(*) from horsegpt.biz_asks a where a.travel_day_id = t.id and a.state_now <> 'closed')) order by t.day) from horsegpt.biz_travel_days t where t.profile_id = p_page and t.day >= current_date), '[]') else '[]' end,
    'deals', case when horsegpt.flag_on('directory_deals') then coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'title', x.title, 'details', x.details, 'ends_on', x.ends_on) order by x.ends_on) from horsegpt.biz_deals x
        where x.profile_id = p_page and x.ends_on >= current_date and x.starts_on <= current_date), '[]') else '[]' end)
   || case when v_runs then jsonb_build_object('goal', d.goal, 'goal_count', d.goal_count, 'goal_from', d.goal_from, 'replies', coalesce(d.replies, '{}'),
        'goal_done', case when d.goal is not null then (select count(*) from horsegpt.biz_jobs j where j.profile_id = p_page and j.stage in ('done', 'paid') and j.done_at >= d.goal_from) end,
        'edits', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'field', e.field, 'said', e.said, 'note', e.note, 'at', e.created_at) order by e.created_at) from horsegpt.biz_edits e where e.profile_id = p_page and e.state = 'new'), '[]')) else '{}' end;
end $$;

-- What a list of results adds to each business: from listing numbers, page ids, or both.
create or replace function horsegpt.biz_cards(p_refs text[], p_ids uuid[] default '{}')
returns table (ref text, id uuid, slug text, claimed boolean, accepting text, comes_to_you boolean, open_now boolean, stars numeric, reviews integer, reply text, photo text)
language sql stable security definer set search_path = '' as $$
  select p.directory_ref, p.id, p.slug, p.claim_status in ('claimed', 'verified'), d.accepting, coalesce(d.comes_to_you, false), horsegpt.biz_open_now(d.hours, d.tz), t.stars, t.reviews, horsegpt.biz_reply_mark(p.id),
         (select h.path from horsegpt.biz_photos h where h.profile_id = p.id and not horsegpt.blocked_either(h.added_by) order by h.sort, h.created_at desc limit 1)
    from horsegpt.profiles p left join horsegpt.biz_details d on d.profile_id = p.id cross join lateral horsegpt.biz_stars(p.id) t
   where (p.directory_ref = any (p_refs[1:100]) or p.id = any (p_ids[1:100])) and horsegpt.biz_shown(p.id);
$$;

-- Find a pro among businesses that have their own page, with every filter. A pro who travels counts as near when I am inside their area.
create or replace function horsegpt.biz_find(p jsonb)
returns table (id uuid, slug text, name text, page_kind text, service_kind text, city text, state text, photo_path text, verified boolean, about text, miles numeric, saved boolean, total integer)
language sql stable security definer set search_path = '' as $$
  with f as (select (p->>'lat')::numeric as lat, (p->>'lng')::numeric as lng, coalesce((p->>'miles')::numeric, horsegpt.setting_int('directory_radius_miles', 50)) as reach,
      nullif(btrim(p->>'q'), '') as q, nullif(p->>'kind', '') as kind, nullif(upper(p->>'state'), '') as state, lower(nullif(btrim(p->>'city'), '')) as city, nullif(p->>'tag', '') as tag, nullif(p->>'category', '') as category,
      coalesce((p->>'accepting')::boolean, false) as accepting, coalesce((p->>'comes')::boolean, false) as comes, coalesce((p->>'open')::boolean, false) as open_only, coalesce((p->>'verified')::boolean, false) as verified,
      coalesce((p->>'stars')::numeric, 0) as stars, coalesce(p->>'sort', '') as sort),
  hit as (select x.id, x.slug, x.name, x.kind::text as page_kind, x.service_kind, x.city, x.state, x.photo_path, x.verified_at is not null as verified, left(x.about, 200) as about,
      -- A mobile pro, or one keeping the map off, is measured from the middle of an area about 7 miles wide, so nobody can work out a home from it.
      case when coalesce(d.comes_to_you, false) or coalesce('map' = any (d.hidden_facts), false) then horsegpt.biz_miles(f.lat, f.lng, round(x.lat, 1), round(x.lng, 1)) else horsegpt.biz_miles(f.lat, f.lng, x.lat, x.lng) end as miles, d.comes_to_you, d.area_miles, f.lat, f.reach, f.sort, t.stars as got, t.reviews
    from horsegpt.profiles x cross join f left join horsegpt.biz_details d on d.profile_id = x.id cross join lateral horsegpt.biz_stars(x.id) t
   where x.service_kind is not null and x.hidden_at is null and x.visibility = 'members' and (f.kind is null or x.service_kind = f.kind) and (f.state is null or x.state = f.state) and (f.city is null or lower(x.city) = f.city)
     and (f.q is null or position(lower(f.q) in lower(x.name)) > 0 or position(lower(f.q) in lower(coalesce(x.about, ''))) > 0
       or exists (select 1 from horsegpt.biz_services s where s.profile_id = x.id and position(lower(f.q) in lower(s.name || ' ' || coalesce(s.details, ''))) > 0)
       or exists (select 1 from horsegpt.biz_terms w where w.list = 'tag' and w.key = any (d.tags) and position(lower(f.q) in lower(w.label)) > 0))
     and (f.tag is null or f.tag = any (d.tags)) and (f.category is null or f.category = any (d.categories)) and (not f.accepting or d.accepting = 'yes') and (not f.comes or d.comes_to_you)
     and (not f.open_only or horsegpt.biz_open_now(d.hours, d.tz)) and (not f.verified or x.verified_at is not null) and coalesce(d.closed, false) = false and (f.stars = 0 or t.stars >= f.stars) and horsegpt.biz_shown(x.id))
  select h.id, h.slug, h.name, h.page_kind, h.service_kind, h.city, h.state, h.photo_path, h.verified, h.about, round(h.miles),
         exists (select 1 from horsegpt.providers v where v.source_profile_id = h.id and v.created_by = (select auth.uid())), (count(*) over ())::int
    from hit h where h.lat is null or h.miles <= greatest(h.reach, case when h.comes_to_you then h.area_miles else 0 end)
   order by case when h.sort = 'rating' then h.got end desc nulls last, case when h.sort = 'rating' then h.reviews end desc nulls last, round(h.miles) nulls last, not h.verified, h.name, h.id
   limit greatest(1, least(coalesce((p->>'limit')::int, 40), 100)) offset greatest(0, coalesce((p->>'skip')::int, 0));
$$;

create or replace function horsegpt.biz_seen(p_page uuid, p_what text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_what not in ('view', 'call', 'text', 'email', 'directions', 'website', 'save') or horsegpt.runs_business(p_page) or not horsegpt.biz_shown(p_page) then return; end if;
  insert into horsegpt.biz_counts as c (profile_id, what) values (p_page, p_what) on conflict (profile_id, day, what) do update set n = c.n + 1;
end $$;

create or replace function horsegpt.biz_edit_suggest(p_page uuid, p_field text, p_said text, p_note text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid; p horsegpt.profiles%rowtype;
begin
  perform horsegpt.biz_need(horsegpt.biz_shown(p_page), 'HG_NOT_FOUND');
  perform horsegpt.biz_need((select count(*) from horsegpt.biz_edits e where e.user_id = v_me and e.created_at > now() - interval '1 day') < horsegpt.setting_int('business_edits_per_day', 20), 'HG_DAY_LIMIT');
  insert into horsegpt.biz_edits (profile_id, user_id, field, said, note) values (p_page, v_me, p_field, left(btrim(coalesce(nullif(p_said, ''), 'yes')), 300), nullif(left(btrim(coalesce(p_note, '')), 500), '')) returning id into v_id;
  select * into p from horsegpt.profiles x where x.id = p_page;
  if p.claim_status in ('claimed', 'verified') then perform horsegpt.notify(p.owner_id, 'account', 'business_fix', 'Somebody suggested a fix to ' || p.name, null, '/directory/pro/' || p_page || '/page', v_me, 'profile', p_page); end if;
  return v_id;
end $$;

-- The business says yes or no to a fix; staff do while nobody has claimed the page. A yes changes that one fact.
create or replace function horsegpt.biz_edit_decide(p_edit uuid, p_use boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare e horsegpt.biz_edits%rowtype; v text;
begin
  select * into e from horsegpt.biz_edits x where x.id = p_edit for update;
  perform horsegpt.biz_need(e.id is not null and (horsegpt.runs_business(e.profile_id) or (horsegpt.is_admin() and exists (select 1 from horsegpt.profiles p where p.id = e.profile_id and p.claim_status in ('unclaimed', 'pending')))), 'HG_NOT_YOURS');
  perform horsegpt.biz_need(e.state = 'new', 'HG_CLOSED');
  if p_use then
    v := btrim(e.said);
    if e.field in ('name', 'city', 'state', 'website') then
      perform horsegpt.biz_need(case e.field when 'state' then upper(v) ~ '^[A-Z]{2}$' when 'website' then v ~ '^https://[^ ]+$' when 'name' then char_length(v) between 2 and 120 else char_length(v) <= 80 end, 'HG_BAD_FIX');
      update horsegpt.profiles p set name = case when e.field = 'name' then v else p.name end, city = case when e.field = 'city' then v else p.city end, state = case when e.field = 'state' then upper(v) else p.state end, website = case when e.field = 'website' then v else p.website end where p.id = e.profile_id;
    elsif e.field <> 'other' then
      insert into horsegpt.biz_details (profile_id) values (e.profile_id) on conflict (profile_id) do nothing;
      update horsegpt.biz_details d set phone = case when e.field = 'phone' then v else d.phone end, email = case when e.field = 'email' then lower(v) else d.email end, address = case when e.field = 'address' then left(v, 200) else d.address end,
        hours_note = case when e.field = 'hours' then left(v, 200) else d.hours_note end, closed = case when e.field = 'closed' then true else d.closed end, updated_at = now() where d.profile_id = e.profile_id;
    end if;
  end if;
  update horsegpt.biz_edits set state = case when p_use then 'used' else 'declined' end, decided_by = (select auth.uid()), decided_at = now() where id = e.id;
  if p_use then perform horsegpt.notify(e.user_id, 'account', 'business_fix_used', 'Your fix was used. Thank you.', null, (select '/profiles/' || p.slug from horsegpt.profiles p where p.id = e.profile_id), (select auth.uid()), 'profile', e.profile_id); end if;
end $$;

-- Saves any business page to my own pros, claimed or not, with the phone and email it shows.
create or replace function horsegpt.directory_save(p_profile uuid)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid; p record; d jsonb := horsegpt.biz_page(p_profile);
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select x.id, x.name, x.slug, x.service_kind, x.city, x.state into p from horsegpt.profiles x where x.id = p_profile and d is not null;
  if p.id is null then raise exception 'HG_NOT_FOUND: that page is not in the directory' using errcode = '22023'; end if;
  select v.id into v_id from horsegpt.providers v where v.source_profile_id = p.id and v.created_by = v_me and v.barn_id is null;
  if v_id is not null then return v_id; end if;
  insert into horsegpt.providers (created_by, kind, name, city, state, phone, email, notes, source_profile_id)
  values (v_me, case when p.service_kind in ('vet', 'farrier', 'dentist', 'chiropractor', 'therapist', 'trainer', 'hauler', 'feed_store', 'breeding_station', 'insurance') then p.service_kind else 'other' end,
          p.name, p.city, p.state, d->>'phone', d->>'email', 'From the HorseGPT directory: /profiles/' || p.slug, p.id) returning id into v_id;
  perform horsegpt.biz_seen(p.id, 'save');
  return v_id;
end $$;

-- Businesses I run, for the pro side.
create or replace function horsegpt.my_businesses()
returns table (id uuid, name text, slug text, page_kind text, service_kind text, accepting text) language sql stable security definer set search_path = '' as $$
  select p.id, p.name, p.slug, p.kind::text, p.service_kind, d.accepting from horsegpt.profiles p left join horsegpt.biz_details d on d.profile_id = p.id
   where p.kind::text in ('farm', 'business', 'trainer', 'organization', 'producer') and (p.owner_id = (select auth.uid()) or horsegpt.can_act_for(p.owner_id) or p.id in (select m.profile_id from horsegpt.org_members m where m.user_id = (select auth.uid()) and m.status = 'active' and m.role = 'admin'))
     and horsegpt.runs_business(p.id) order by p.service_kind is null, p.name limit 100;
$$;

revoke all on function horsegpt.biz_shown(uuid), horsegpt.biz_name(uuid), horsegpt.biz_open_now(jsonb, text), horsegpt.biz_check_hours(jsonb, text), horsegpt.biz_miles(numeric, numeric, numeric, numeric), horsegpt.biz_reply_mark(uuid), horsegpt.biz_stars(uuid),
  horsegpt.biz_words(text, jsonb, integer), horsegpt.biz_tell_searches(uuid), horsegpt.biz_save(uuid, jsonb), horsegpt.biz_put(uuid, text, jsonb), horsegpt.biz_drop(uuid, text, uuid), horsegpt.biz_page(uuid), horsegpt.biz_cards(text[], uuid[]), horsegpt.biz_find(jsonb),
  horsegpt.biz_seen(uuid, text), horsegpt.biz_edit_suggest(uuid, text, text, text), horsegpt.biz_edit_decide(uuid, boolean), horsegpt.directory_save(uuid), horsegpt.my_businesses() from public, anon, authenticated;
grant execute on function horsegpt.biz_save(uuid, jsonb), horsegpt.biz_put(uuid, text, jsonb), horsegpt.biz_drop(uuid, text, uuid), horsegpt.biz_page(uuid), horsegpt.biz_cards(text[], uuid[]), horsegpt.biz_find(jsonb), horsegpt.biz_seen(uuid, text),
  horsegpt.biz_edit_suggest(uuid, text, text, text), horsegpt.biz_edit_decide(uuid, boolean), horsegpt.directory_save(uuid), horsegpt.my_businesses() to authenticated;
