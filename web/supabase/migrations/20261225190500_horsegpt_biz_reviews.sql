-- Reviews and recommendations, Barn Faves, saved searches, a business's numbers, sponsored businesses, and what staff decide.
-- Undo: supabase/undo/UNDO_20261225190500_horsegpt_biz_reviews.sql

-- Whether this member has really used the business through HorseGPT: a finished job, or a booking that has passed.
create or replace function horsegpt.biz_used(p_page uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.biz_jobs j where j.profile_id = p_page and j.client_id = p_user and j.stage in ('done', 'paid'))
      or exists (select 1 from horsegpt.offer_bookings b join horsegpt.booking_offers o on o.id = b.offer_id where o.profile_id = p_page and b.booker_id = p_user and b.status = 'confirmed' and b.ends_at < now() and coalesce(b.outcome, 'done') = 'done');
$$;

create or replace function horsegpt.biz_review_save(p_page uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid; v_points jsonb; v_new boolean; v_photos text[];
begin
  perform horsegpt.biz_need(horsegpt.flag_on('directory_reviews'), 'HG_OFF');
  perform horsegpt.biz_need(horsegpt.biz_shown(p_page), 'HG_NOT_FOUND');
  perform horsegpt.biz_need(not horsegpt.runs_business(p_page) and not exists (select 1 from horsegpt.org_members m where m.profile_id = p_page and m.user_id = v_me and m.status = 'active' and m.role in ('admin', 'staff')), 'HG_OWN_REVIEW');
  v_new := not exists (select 1 from horsegpt.biz_reviews r where r.profile_id = p_page and r.reviewer_id = v_me);
  perform horsegpt.biz_need(not v_new or (select count(*) from horsegpt.biz_reviews r where r.reviewer_id = v_me and r.created_at > now() - interval '1 day') < horsegpt.setting_int('business_reviews_per_day', 10), 'HG_DAY_LIMIT');
  select coalesce(jsonb_object_agg(e.key, e.value::int), '{}') into v_points from jsonb_each_text(coalesce(p->'points', '{}')) e join horsegpt.biz_terms t on t.list = 'review_point' and t.key = e.key and t.state = 'live' where e.value ~ '^[1-5]$';
  v_photos := array(select x from jsonb_array_elements_text(coalesce(p->'photos', '[]')) x limit horsegpt.setting_int('review_photos_max', 6));
  perform horsegpt.biz_need(not exists (select 1 from unnest(v_photos) x where x not like v_me::text || '/%'), 'HG_NOT_YOURS');
  insert into horsegpt.biz_reviews as r (profile_id, reviewer_id, stars, points, recommends, body, what, photos)
  values (p_page, v_me, (p->>'stars')::int, v_points, coalesce((p->>'recommends')::boolean, (p->>'stars')::int >= 3), nullif(left(btrim(coalesce(p->>'body', '')), 2000), ''), nullif(left(btrim(coalesce(p->>'what', '')), 80), ''), v_photos)
  -- A changed review keeps the reply and stays hidden if staff hid it.
  on conflict (profile_id, reviewer_id) do update set stars = excluded.stars, points = excluded.points, recommends = excluded.recommends, body = excluded.body, what = excluded.what,
    photos = case when cardinality(excluded.photos) > 0 or r.dropped_at is not null then excluded.photos else r.photos end, reply = case when r.dropped_at is null then r.reply end, dropped_at = null, edited_at = now()
  returning r.id into v_id;
  if v_new then perform horsegpt.notify(p.owner_id, 'reminders', 'business_review', 'New review of ' || p.name || ': ' || (p_page_stars.n) || ' stars', null, '/profiles/' || p.slug || '#reviews', v_me, 'profile', p.id)
    from horsegpt.profiles p, (select (p->>'stars')::int as n) p_page_stars where p.id = p_page and p.claim_status in ('claimed', 'verified'); end if;
  return v_id;
end $$;

-- Finishes taking a review down once staff are done with it: a hidden one loses its words and keeps the mark, any other goes.
create or replace function horsegpt.biz_review_clear(p_review uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from horsegpt.biz_review_flags f where f.review_id = p_review and f.state = 'new') then return; end if;
  delete from horsegpt.biz_reviews r where r.id = p_review and r.dropped_at is not null and r.hidden_at is null;
  update horsegpt.biz_reviews r set body = null, what = null, points = '{}', photos = '{}', reply = null, replied_at = null where r.id = p_review and r.dropped_at is not null;
end $$;

create or replace function horsegpt.biz_review_drop(p_page uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare r horsegpt.biz_reviews%rowtype;
begin
  select * into r from horsegpt.biz_reviews x where x.profile_id = p_page and x.reviewer_id = (select auth.uid()) for update;
  if r.id is null then return; end if;
  -- One staff hid, or are still looking at, leaves every screen but keeps its mark and its reports, so posting it again can't wash them off.
  if r.hidden_at is null and not exists (select 1 from horsegpt.biz_review_flags f where f.review_id = r.id and f.state = 'new') then delete from horsegpt.biz_reviews x where x.id = r.id; return; end if;
  update horsegpt.biz_reviews x set dropped_at = now() where x.id = r.id;
  perform horsegpt.biz_review_clear(r.id);
end $$;

-- The business answers a review once. It can fix its own words, never the review.
create or replace function horsegpt.biz_review_reply(p_review uuid, p_reply text)
returns void language plpgsql security definer set search_path = '' as $$
declare r horsegpt.biz_reviews%rowtype; v text := nullif(left(btrim(coalesce(p_reply, '')), 1000), '');
begin
  select * into r from horsegpt.biz_reviews x where x.id = p_review for update;
  perform horsegpt.biz_need(r.id is not null and r.dropped_at is null and horsegpt.runs_business(r.profile_id), 'HG_NOT_YOURS');
  update horsegpt.biz_reviews set reply = v, replied_at = case when v is null then null else now() end where id = r.id;
  if r.reply is null and v is not null then perform horsegpt.notify(r.reviewer_id, 'reminders', 'review_reply', p.name || ' answered your review', null, '/profiles/' || p.slug || '#reviews', (select auth.uid()), 'profile', p.id) from horsegpt.profiles p where p.id = r.profile_id; end if;
end $$;

create or replace function horsegpt.biz_review_flag(p_review uuid, p_reason text, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare r horsegpt.biz_reviews%rowtype;
begin
  select * into r from horsegpt.biz_reviews x where x.id = p_review and x.hidden_at is null and x.dropped_at is null;
  perform horsegpt.biz_need(r.id is not null and (horsegpt.biz_shown(r.profile_id) or horsegpt.runs_business(r.profile_id)) and r.reviewer_id <> (select auth.uid()), 'HG_NOT_FOUND');
  perform horsegpt.biz_need((select count(*) from horsegpt.biz_review_flags f where f.user_id = (select auth.uid()) and f.created_at > now() - interval '1 day') < horsegpt.setting_int('reports_per_day', 10), 'HG_DAY_LIMIT');
  insert into horsegpt.biz_review_flags (review_id, user_id, reason, note) values (p_review, (select auth.uid()), p_reason, nullif(left(btrim(coalesce(p_note, '')), 500), '')) on conflict (review_id, user_id) do nothing;
end $$;

-- Reviews of one page: those from members I follow first, then ones who really booked, then the newest.
create or replace function horsegpt.biz_reviews_of(p_page uuid, p_skip integer default 0)
returns setof jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', r.id, 'who', horsegpt.biz_name(r.reviewer_id), 'mine', r.reviewer_id = (select auth.uid()), 'stars', r.stars, 'points', r.points, 'recommends', r.recommends, 'body', r.body, 'what', r.what, 'photos', r.photos, 'reply', r.reply, 'replied_at', r.replied_at,
      'at', r.created_at, 'edited', r.edited_at is not null, 'hidden', r.hidden_at is not null, 'used', u.used, 'known', f.known, 'handle', case when horsegpt.is_minor_account(r.reviewer_id) then null else (select h.handle from horsegpt.handles h where h.target_kind = 'member' and h.target_id = r.reviewer_id) end)
    from horsegpt.biz_reviews r cross join lateral (select horsegpt.biz_used(p_page, r.reviewer_id) as used) u
    cross join lateral (select exists (select 1 from horsegpt.follows w where w.follower = (select auth.uid()) and w.target_kind = 'member' and w.target_id = r.reviewer_id) as known) f
   where r.profile_id = p_page and (horsegpt.biz_shown(p_page) or horsegpt.runs_business(p_page)) and horsegpt.flag_on('directory_reviews') and horsegpt.account_active(r.reviewer_id) and not horsegpt.blocked_either(r.reviewer_id) and horsegpt.test_row_visible(r.reviewer_id)
     and r.dropped_at is null and (r.hidden_at is null or r.reviewer_id = (select auth.uid()))
   order by r.reviewer_id = (select auth.uid()) desc, f.known desc, u.used desc, r.created_at desc limit 20 offset greatest(0, coalesce(p_skip, 0));
$$;

-- The average of each review point, and the spread of stars.
create or replace function horsegpt.biz_review_points(p_page uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  with r as (select x.* from horsegpt.biz_reviews x where x.profile_id = p_page and x.hidden_at is null and x.dropped_at is null and horsegpt.account_active(x.reviewer_id) and horsegpt.flag_on('directory_reviews') and (horsegpt.biz_shown(p_page) or horsegpt.runs_business(p_page)))
  select jsonb_build_object('points', coalesce((select jsonb_object_agg(y.key, y.v) from (select e.key, round(avg(e.value::numeric), 1) as v from r, jsonb_each_text(r.points) e group by 1) y), '{}'), 'spread', coalesce((select jsonb_object_agg(z.stars, z.n) from (select r.stars, count(*) as n from r group by 1) z), '{}'),
    'friends', (select count(distinct w.target_id) from horsegpt.follows w where w.follower = (select auth.uid()) and w.target_kind = 'member' and (w.target_id in (select r.reviewer_id from r where r.recommends) or horsegpt.biz_used(p_page, w.target_id))));
$$;

-- Who would you recommend.
create or replace function horsegpt.biz_want_save(p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid;
begin
  perform horsegpt.biz_need(horsegpt.is_member(), 'HG_SIGN_IN');
  perform horsegpt.biz_need(horsegpt.flag_on('directory_wants'), 'HG_OFF');
  if nullif(p->>'close', '') is not null then update horsegpt.biz_wants w set closed_at = now() where w.id = (p->>'close')::uuid and w.user_id = v_me returning w.id into v_id; perform horsegpt.biz_need(v_id is not null, 'HG_NOT_FOUND'); return v_id; end if;
  perform horsegpt.biz_need((select count(*) from horsegpt.biz_wants w where w.user_id = v_me and w.created_at > now() - interval '1 day') < horsegpt.setting_int('pro_wants_per_day', 5), 'HG_DAY_LIMIT');
  insert into horsegpt.biz_wants (user_id, what, details, fits, city, state) values (v_me, btrim(p->>'what'), nullif(btrim(p->>'details'), ''), nullif(p->>'fits', ''), nullif(btrim(p->>'city'), ''), nullif(upper(btrim(p->>'state')), '')) returning id into v_id;
  return v_id;
end $$;

create or replace function horsegpt.biz_want_answer(p_want uuid, p_page uuid, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); w horsegpt.biz_wants%rowtype; v_new uuid;
begin
  select * into w from horsegpt.biz_wants x where x.id = p_want and x.closed_at is null and not horsegpt.blocked_either(x.user_id);
  perform horsegpt.biz_need(w.id is not null and horsegpt.is_member() and horsegpt.biz_shown(p_page), 'HG_NOT_FOUND');
  perform horsegpt.biz_need((select count(*) from horsegpt.biz_want_answers a where a.user_id = v_me and a.created_at > now() - interval '1 day') < 100, 'HG_DAY_LIMIT');
  insert into horsegpt.biz_want_answers (want_id, user_id, profile_id, note) values (p_want, v_me, p_page, nullif(left(btrim(coalesce(p_note, '')), 500), '')) on conflict (want_id, user_id, profile_id) do nothing returning id into v_new;
  if v_new is not null then perform horsegpt.notify(w.user_id, 'reminders', 'want_answered', 'Somebody recommended ' || p.name, w.what, '/directory/ask-around/' || w.id, v_me, 'want', w.id) from horsegpt.profiles p where p.id = p_page; end if;
end $$;

create or replace function horsegpt.biz_wants_list(p_want uuid default null, p_state text default null)
returns setof jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', w.id, 'what', w.what, 'details', w.details, 'fits', w.fits, 'city', case when w.user_id = (select auth.uid()) or not horsegpt.is_minor_account(w.user_id) then w.city end, 'state', w.state, 'at', w.created_at, 'closed', w.closed_at is not null, 'mine', w.user_id = (select auth.uid()), 'who', horsegpt.biz_name(w.user_id),
      'answers', coalesce((select jsonb_agg(x.j order by x.n desc, x.name) from (select p.name, count(*) as n, jsonb_build_object('id', p.id, 'name', p.name, 'slug', p.slug, 'city', p.city, 'state', p.state, 'votes', count(*), 'owner_said', bool_or(a.user_id = p.owner_id and p.claim_status in ('claimed', 'verified')),
          'notes', coalesce(jsonb_agg(jsonb_build_object('who', horsegpt.biz_name(a.user_id), 'note', a.note) order by a.created_at) filter (where a.note is not null), '[]'), 'stars', (select s.stars from horsegpt.biz_stars(p.id) s)) as j
        from horsegpt.biz_want_answers a join horsegpt.profiles p on p.id = a.profile_id where a.want_id = w.id and horsegpt.account_active(a.user_id) and not horsegpt.blocked_either(a.user_id) and horsegpt.biz_shown(p.id) group by p.id) x), '[]'))
    from horsegpt.biz_wants w where horsegpt.is_member() and horsegpt.flag_on('directory_wants') and (w.user_id = (select auth.uid()) or (horsegpt.account_active(w.user_id) and not horsegpt.blocked_either(w.user_id) and horsegpt.test_row_visible(w.user_id)))
     and case when p_want is not null then w.id = p_want else (w.closed_at is null and w.created_at > now() - interval '90 days' and (p_state is null or w.state = p_state)) end order by w.created_at desc limit 60;
$$;

-- Barn Faves: one vote a year for each kind of business.
create or replace function horsegpt.biz_fave_vote(p_page uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); p horsegpt.profiles%rowtype; v_year int := extract(year from now())::int;
begin
  perform horsegpt.biz_need(horsegpt.flag_on('directory_faves'), 'HG_OFF');
  select * into p from horsegpt.profiles x where x.id = p_page and horsegpt.biz_shown(x.id);
  perform horsegpt.biz_need(p.id is not null and p.service_kind is not null and p.state is not null, 'HG_NO_VOTE');
  perform horsegpt.biz_need(not horsegpt.runs_business(p_page), 'HG_OWN_REVIEW');
  if exists (select 1 from horsegpt.biz_faves f where f.user_id = v_me and f.year = v_year and f.fits = p.service_kind and f.profile_id = p_page) then
    delete from horsegpt.biz_faves f where f.user_id = v_me and f.year = v_year and f.fits = p.service_kind; return 'off';
  end if;
  insert into horsegpt.biz_faves (user_id, profile_id, fits, state, year) values (v_me, p_page, p.service_kind, p.state, v_year) on conflict (user_id, year, fits) do update set profile_id = excluded.profile_id, state = excluded.state, voted_at = now();
  return 'on';
end $$;

create or replace function horsegpt.biz_faves_list(p_year integer, p_state text default null)
returns table (fits text, place bigint, id uuid, name text, slug text, city text, state text, votes integer) language sql stable security definer set search_path = '' as $$
  select x.fits, x.place, x.id, x.name, x.slug, x.city, x.state, x.votes from (
    select f.fits, rank() over (partition by f.fits order by count(*) desc) as place, p.id, p.name, p.slug, p.city, p.state, count(*)::int as votes from horsegpt.biz_faves f join horsegpt.profiles p on p.id = f.profile_id
     where f.year = p_year and (p_state is null or f.state = p_state) and horsegpt.flag_on('directory_faves') and horsegpt.account_active(f.user_id) and horsegpt.biz_shown(p.id) group by f.fits, p.id having count(*) >= horsegpt.setting_int('fave_min_votes', 3)) x
   where x.place <= 3 order by x.fits, x.place, x.name;
$$;
create or replace function horsegpt.biz_my_vote(p_page uuid)
returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from horsegpt.biz_faves f where f.profile_id = p_page and f.user_id = (select auth.uid()) and f.year = extract(year from now())::int); $$;

create or replace function horsegpt.biz_search_save(p_name text, p_query text, p_fits text, p_state text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid;
begin
  perform horsegpt.biz_need(horsegpt.is_member(), 'HG_SIGN_IN');
  if (select count(*) from horsegpt.biz_searches s where s.user_id = v_me) >= horsegpt.setting_int('search_alerts_max', 20) then raise exception 'HG_LIMIT: % at most', horsegpt.setting_int('search_alerts_max', 20) using errcode = '54000'; end if;
  insert into horsegpt.biz_searches as s (user_id, name, query, fits, state) values (v_me, left(btrim(p_name), 100), coalesce(p_query, ''), nullif(p_fits, ''), nullif(upper(p_state), '')) on conflict (user_id, query) do update set name = excluded.name returning s.id into v_id;
  return v_id;
end $$;
create or replace function horsegpt.biz_search_drop(p_id uuid)
returns void language sql security definer set search_path = '' as $$ delete from horsegpt.biz_searches s where s.id = p_id and s.user_id = (select auth.uid()); $$;

-- How a page is doing: totals for these days and the ones before, and what is waiting right now.
create or replace function horsegpt.biz_numbers(p_page uuid, p_days integer default 30)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_days int := greatest(1, least(coalesce(p_days, 30), 365));
begin
  perform horsegpt.biz_need(horsegpt.runs_business(p_page), 'HG_NOT_YOURS');
  return jsonb_build_object(
    'now', coalesce((select jsonb_object_agg(x.what, x.n) from (select c.what, sum(c.n)::int as n from horsegpt.biz_counts c where c.profile_id = p_page and c.day > current_date - v_days group by 1) x), '{}'),
    'before', coalesce((select jsonb_object_agg(x.what, x.n) from (select c.what, sum(c.n)::int as n from horsegpt.biz_counts c where c.profile_id = p_page and c.day <= current_date - v_days and c.day > current_date - 2 * v_days group by 1) x), '{}'),
    'asks_waiting', (select count(*) from horsegpt.biz_ask_pros x join horsegpt.biz_asks a on a.id = x.ask_id where x.profile_id = p_page and x.replied_at is null and a.state_now = 'open' and a.closes_at > now()),
    'quotes_out', (select count(*) from horsegpt.biz_quotes q where q.profile_id = p_page and q.state = 'sent' and q.good_until >= current_date), 'quotes_sent', (select count(*) from horsegpt.biz_quotes q where q.profile_id = p_page and q.sent_at > now() - make_interval(days => v_days)),
    'quotes_won', (select count(*) from horsegpt.biz_quotes q where q.profile_id = p_page and q.state = 'accepted' and q.decided_at > now() - make_interval(days => v_days)),
    'jobs_open', (select count(*) from horsegpt.biz_jobs j where j.profile_id = p_page and j.stage in ('yes', 'set', 'doing')), 'unpaid_cents', (select coalesce(sum(j.total_cents), 0) from horsegpt.biz_jobs j where j.profile_id = p_page and j.stage = 'done'),
    'paid_cents', (select coalesce(sum(j.total_cents), 0) from horsegpt.biz_jobs j where j.profile_id = p_page and j.stage = 'paid' and j.paid_at > now() - make_interval(days => v_days)),
    'bookings_waiting', (select count(*) from horsegpt.offer_bookings b join horsegpt.booking_offers o on o.id = b.offer_id where o.profile_id = p_page and b.status = 'requested' and b.starts_at > now()),
    'coming_up', coalesce((select jsonb_agg(x.j order by x.at) from (select b.starts_at as at, jsonb_build_object('kind', 'booking', 'at', b.starts_at, 'what', o.title, 'who', horsegpt.biz_name(b.booker_id), 'horse', b.horse_name, 'tz', o.tz) as j from horsegpt.offer_bookings b join horsegpt.booking_offers o on o.id = b.offer_id where o.profile_id = p_page and b.status = 'confirmed' and b.ends_at > now()
        union all select j2.set_for, jsonb_build_object('kind', 'job', 'at', j2.set_for, 'what', j2.what, 'who', horsegpt.biz_name(j2.client_id), 'horse', null, 'tz', coalesce((select d.tz from horsegpt.biz_details d where d.profile_id = p_page), 'America/Denver')) from horsegpt.biz_jobs j2 where j2.profile_id = p_page and j2.stage in ('set', 'doing') and j2.set_for > now() - interval '12 hours' order by 1 limit 10) x), '[]'),
    'due', coalesce((select jsonb_agg(x) from (select c.id, c.name, max(w.visit_on) as last_on, coalesce(min(w.next_on) filter (where w.next_on >= current_date - 60), max(w.visit_on) + c.every_weeks * 7) as next_on from horsegpt.biz_clients c join horsegpt.biz_workbooks w on w.client_id = c.id where c.profile_id = p_page and c.gone_at is null group by c.id
        having coalesce(min(w.next_on) filter (where w.next_on >= current_date - 60), max(w.visit_on) + c.every_weeks * 7) <= current_date + 14 order by 4 limit 20) x), '[]'),
    'rating', (select to_jsonb(s) from horsegpt.biz_stars(p_page) s), 'followers', (select count(*) from horsegpt.follows f where f.target_kind = 'profile' and f.target_id = p_page), 'reply', horsegpt.biz_reply_mark(p_page));
end $$;

-- Sponsored businesses for a search. Always labeled, never mixed into the order of the results.
create or replace function horsegpt.biz_sponsored(p_kind text default null, p_state text default null)
returns table (id uuid, name text, slug text, city text, state text, service_kind text) language sql stable security definer set search_path = '' as $$
  select p.id, p.name, p.slug, p.city, p.state, p.service_kind from horsegpt.biz_sponsors s join horsegpt.profiles p on p.id = s.profile_id
   where horsegpt.flag_on('directory_sponsored') and current_date between s.starts_on and s.ends_on and (s.fits is null or s.fits = p_kind) and (s.state is null or s.state = p_state) and horsegpt.biz_shown(p.id) order by s.created_at limit 2;
$$;

-- Everything waiting for staff.
create or replace function horsegpt.admin_biz_waiting()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform horsegpt.biz_need(horsegpt.is_admin(), 'HG_NOT_YOURS');
  return jsonb_build_object(
    'fixes', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'page', p.name, 'slug', p.slug, 'field', e.field, 'said', e.said, 'note', e.note, 'at', e.created_at) order by e.created_at) from horsegpt.biz_edits e join horsegpt.profiles p on p.id = e.profile_id where e.state = 'new' and p.claim_status in ('unclaimed', 'pending')), '[]'),
    'flags', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'page', p.name, 'slug', p.slug, 'reason', f.reason, 'note', f.note, 'stars', r.stars, 'body', r.body, 'at', f.created_at) order by f.created_at) from horsegpt.biz_review_flags f join horsegpt.biz_reviews r on r.id = f.review_id join horsegpt.profiles p on p.id = r.profile_id where f.state = 'new'), '[]'),
    'papers', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'page', p.name, 'slug', p.slug, 'name', c.name, 'issuer', c.issuer, 'number', c.number, 'runs_out', c.runs_out, 'at', c.created_at) order by c.created_at) from horsegpt.biz_papers c join horsegpt.profiles p on p.id = c.profile_id where c.checked_at is null and c.number is not null and (c.runs_out is null or c.runs_out >= current_date)), '[]'),
    'words', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'list', t.list, 'label', t.label, 'at', t.created_at) order by t.created_at) from horsegpt.biz_terms t where t.state = 'proposed'), '[]'),
    'sponsors', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'page', p.name, 'slug', p.slug, 'fits', s.fits, 'state', s.state, 'starts_on', s.starts_on, 'ends_on', s.ends_on) order by s.ends_on desc) from horsegpt.biz_sponsors s join horsegpt.profiles p on p.id = s.profile_id where s.ends_on >= current_date), '[]'));
end $$;

-- One decision by staff, logged with its reason.
create or replace function horsegpt.admin_biz_decide(p_kind text, p_id uuid, p_yes boolean, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_review uuid;
begin
  perform horsegpt.biz_need(horsegpt.is_admin(), 'HG_NOT_YOURS');
  perform horsegpt.biz_need(char_length(btrim(coalesce(p_reason, ''))) >= 3, 'HG_WHY');
  if p_kind = 'fix' then perform horsegpt.biz_edit_decide(p_id, p_yes);
  elsif p_kind = 'word' then update horsegpt.biz_terms t set state = case when p_yes then 'live' else 'off' end where t.id = p_id and t.state = 'proposed';
  elsif p_kind = 'paper' then
    if p_yes then update horsegpt.biz_papers c set checked_at = now(), checked_by = v_me where c.id = p_id;
    else perform horsegpt.notify(p.owner_id, 'account', 'paper_not_found', 'We couldn''t confirm: ' || c.name, left(p_reason, 300), '/directory/pro/' || p.id || '/page', v_me, 'profile', p.id) from horsegpt.biz_papers c join horsegpt.profiles p on p.id = c.profile_id where c.id = p_id;
      update horsegpt.biz_papers c set number = null where c.id = p_id; end if;
  elsif p_kind = 'flag' then
    update horsegpt.biz_review_flags f set state = case when p_yes then 'hidden' else 'kept' end, decided_by = v_me, decided_at = now() where f.id = p_id and f.state = 'new' returning f.review_id into v_review;
    if p_yes and v_review is not null then
      update horsegpt.biz_reviews r set hidden_at = now(), hidden_by = v_me where r.id = v_review;
      update horsegpt.biz_review_flags f set state = 'hidden', decided_by = v_me, decided_at = now() where f.review_id = v_review and f.state = 'new';
      perform horsegpt.notify(r.reviewer_id, 'safety', 'review_hidden', 'Your review was hidden', left(p_reason, 300), null, v_me, 'review', r.id) from horsegpt.biz_reviews r where r.id = v_review;
    end if;
    perform horsegpt.biz_review_clear(v_review);
  elsif p_kind = 'sponsor' then update horsegpt.biz_sponsors s set ends_on = greatest(s.starts_on, current_date - 1) where s.id = p_id and not p_yes;
  else perform horsegpt.biz_need(false, 'HG_BAD_WORD'); end if;
  perform horsegpt.audit_write('directory_' || p_kind || case when p_yes then '_yes' else '_no' end, 'biz_' || p_kind, p_id::text, null, null, p_reason);
end $$;

create or replace function horsegpt.admin_sponsor_add(p_slug text, p_kind text, p_state text, p_until date, p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_page uuid;
begin
  perform horsegpt.biz_need(horsegpt.is_admin(), 'HG_NOT_YOURS');
  select p.id into v_page from horsegpt.profiles p where p.slug = p_slug and p.claim_status in ('claimed', 'verified');
  perform horsegpt.biz_need(v_page is not null, 'HG_NOT_FOUND');
  perform horsegpt.biz_need(p_until >= current_date, 'HG_BAD_DAY');
  insert into horsegpt.biz_sponsors (profile_id, fits, state, ends_on, added_by) values (v_page, nullif(p_kind, ''), nullif(upper(p_state), ''), p_until, (select auth.uid())) returning id into v_id;
  perform horsegpt.audit_write('directory_sponsor_added', 'biz_sponsor', v_id::text, null, jsonb_build_object('page', v_page, 'until', p_until), p_reason);
  return v_id;
end $$;

-- What this app keeps about me, for My data: my own side as a member, and everything the businesses I own wrote down.
create or replace function horsegpt.my_directory_data()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'reviews', coalesce((select jsonb_agg(to_jsonb(r) - 'reviewer_id' - 'hidden_by') from horsegpt.biz_reviews r where r.reviewer_id = u.me), '[]'), 'quote_requests', coalesce((select jsonb_agg(to_jsonb(a) - 'asker_id') from horsegpt.biz_asks a where a.asker_id = u.me), '[]'),
    'jobs', coalesce((select jsonb_agg(to_jsonb(j) - 'client_id') from horsegpt.biz_jobs j where j.client_id = u.me), '[]'), 'recommendation_questions', coalesce((select jsonb_agg(to_jsonb(w) - 'user_id') from horsegpt.biz_wants w where w.user_id = u.me), '[]'),
    'recommendations', coalesce((select jsonb_agg(to_jsonb(a) - 'user_id') from horsegpt.biz_want_answers a where a.user_id = u.me), '[]'), 'favorite_votes', coalesce((select jsonb_agg(to_jsonb(f) - 'user_id') from horsegpt.biz_faves f where f.user_id = u.me), '[]'),
    'saved_searches', coalesce((select jsonb_agg(to_jsonb(s) - 'user_id') from horsegpt.biz_searches s where s.user_id = u.me), '[]'), 'suggested_fixes', coalesce((select jsonb_agg(to_jsonb(e) - 'user_id' - 'decided_by') from horsegpt.biz_edits e where e.user_id = u.me), '[]'),
    'waiting_lists', coalesce((select jsonb_agg(to_jsonb(w) - 'user_id') from horsegpt.biz_waits w where w.user_id = u.me), '[]'), 'packs', coalesce((select jsonb_agg(to_jsonb(p) - 'holder_id') from horsegpt.biz_passes p where p.holder_id = u.me), '[]'),
    'visits_shared_with_me', coalesce((select jsonb_agg(to_jsonb(w) - 'written_by' - 'client_id') from horsegpt.biz_workbooks w join horsegpt.biz_clients c on c.id = w.client_id where c.user_id = u.me and w.shared_at is not null), '[]'),
    'days_off', coalesce((select jsonb_agg(to_jsonb(f) - 'owner_id') from horsegpt.biz_days_off f where f.owner_id = u.me), '[]'),
    'my_businesses', coalesce((select jsonb_agg(jsonb_build_object('name', p.name, 'page', (select to_jsonb(d) - 'profile_id' from horsegpt.biz_details d where d.profile_id = p.id),
      'services', coalesce((select jsonb_agg(to_jsonb(x) - 'profile_id') from horsegpt.biz_services x where x.profile_id = p.id), '[]'),
      'places', coalesce((select jsonb_agg(to_jsonb(x) - 'profile_id') from horsegpt.biz_places x where x.profile_id = p.id), '[]'),
      'photos', coalesce((select jsonb_agg(to_jsonb(x) - 'profile_id' - 'added_by') from horsegpt.biz_photos x where x.profile_id = p.id), '[]'),
      'papers', coalesce((select jsonb_agg(to_jsonb(x) - 'profile_id' - 'checked_by') from horsegpt.biz_papers x where x.profile_id = p.id), '[]'),
      'travel_days', coalesce((select jsonb_agg(to_jsonb(x) - 'profile_id') from horsegpt.biz_travel_days x where x.profile_id = p.id), '[]'),
      'deals', coalesce((select jsonb_agg(to_jsonb(x) - 'profile_id') from horsegpt.biz_deals x where x.profile_id = p.id), '[]'),
      'clients', coalesce((select jsonb_agg(to_jsonb(x) - 'profile_id' - 'user_id') from horsegpt.biz_clients x where x.profile_id = p.id), '[]'),
      'visits', coalesce((select jsonb_agg(to_jsonb(x) - 'profile_id' - 'written_by') from horsegpt.biz_workbooks x where x.profile_id = p.id), '[]'),
      'quotes', coalesce((select jsonb_agg(to_jsonb(x) - 'profile_id') from horsegpt.biz_quotes x where x.profile_id = p.id), '[]'),
      'jobs', coalesce((select jsonb_agg(to_jsonb(x) - 'profile_id' - 'client_id') from horsegpt.biz_jobs x where x.profile_id = p.id), '[]')) order by p.name)
      from horsegpt.profiles p where p.owner_id = u.me and p.claim_status in ('claimed', 'verified') and (p.service_kind is not null or exists (select 1 from horsegpt.biz_details d where d.profile_id = p.id))), '[]'))
  from (select (select auth.uid()) as me) u where u.me is not null;
$$;

revoke all on function horsegpt.biz_used(uuid, uuid), horsegpt.biz_review_save(uuid, jsonb), horsegpt.biz_review_drop(uuid), horsegpt.biz_review_reply(uuid, text), horsegpt.biz_review_flag(uuid, text, text), horsegpt.biz_reviews_of(uuid, integer), horsegpt.biz_review_points(uuid), horsegpt.biz_want_save(jsonb),
  horsegpt.biz_want_answer(uuid, uuid, text), horsegpt.biz_wants_list(uuid, text), horsegpt.biz_fave_vote(uuid), horsegpt.biz_faves_list(integer, text), horsegpt.biz_my_vote(uuid), horsegpt.biz_search_save(text, text, text, text), horsegpt.biz_search_drop(uuid), horsegpt.biz_numbers(uuid, integer),
  horsegpt.biz_sponsored(text, text), horsegpt.admin_biz_waiting(), horsegpt.admin_biz_decide(text, uuid, boolean, text), horsegpt.admin_sponsor_add(text, text, text, date, text), horsegpt.my_directory_data(), horsegpt.biz_review_clear(uuid) from public, anon, authenticated;
grant execute on function horsegpt.biz_review_save(uuid, jsonb), horsegpt.biz_review_drop(uuid), horsegpt.biz_review_reply(uuid, text), horsegpt.biz_review_flag(uuid, text, text), horsegpt.biz_reviews_of(uuid, integer), horsegpt.biz_review_points(uuid), horsegpt.biz_want_save(jsonb),
  horsegpt.biz_want_answer(uuid, uuid, text), horsegpt.biz_wants_list(uuid, text), horsegpt.biz_fave_vote(uuid), horsegpt.biz_faves_list(integer, text), horsegpt.biz_my_vote(uuid), horsegpt.biz_search_save(text, text, text, text), horsegpt.biz_search_drop(uuid), horsegpt.biz_numbers(uuid, integer),
  horsegpt.biz_sponsored(text, text), horsegpt.admin_biz_waiting(), horsegpt.admin_biz_decide(text, uuid, boolean, text), horsegpt.admin_sponsor_add(text, text, text, date, text), horsegpt.my_directory_data() to authenticated;
