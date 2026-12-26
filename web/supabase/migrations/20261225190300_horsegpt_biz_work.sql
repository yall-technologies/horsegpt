-- Asking for a price, answering with a quote, the job from yes to paid, and a business's own clients and visit workbooks.
-- No money moves here: the two settle it themselves and the job only says so. Asking is for adults; a parent asks for a child.
-- Undo: supabase/undo/UNDO_20261225190300_horsegpt_biz_work.sql

-- One shape for a request on every screen. A business sees who asks by first name and an initial, never a phone, an email or a map point.
create or replace function horsegpt.biz_ask_card(p_ask uuid, p_page uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', a.id, 'what', a.what, 'details', a.details, 'fits', a.fits, 'readiness', a.readiness, 'when_text', a.when_text, 'city', a.city, 'state', a.state, 'horse_names', a.horse_names,
    'horses', cardinality(a.horse_ids), 'photos', a.photos, 'open_to_all', a.open_to_all, 'state_now', case when a.state_now = 'open' and a.closes_at < now() then 'closed' else a.state_now end, 'closes_at', a.closes_at, 'at', a.created_at,
    'travel_day', (select jsonb_build_object('day', t.day, 'area', t.area) from horsegpt.biz_travel_days t where t.id = a.travel_day_id),
    'who', horsegpt.biz_name(a.asker_id), 'handle', (select m.handle from horsegpt.handles m where m.target_kind = 'member' and m.target_id = a.asker_id))
   || case when p_page is null then '{}' else jsonb_build_object('mine', (select jsonb_build_object('state', x.state, 'seen_at', x.seen_at) from horsegpt.biz_ask_pros x where x.ask_id = a.id and x.profile_id = p_page),
        'quote', (select to_jsonb(q) - 'profile_id' - 'ask_id' from horsegpt.biz_quotes q where q.ask_id = a.id and q.profile_id = p_page),
        'job', (select j.id from horsegpt.biz_jobs j where j.ask_id = a.id and j.profile_id = p_page limit 1)) end
  from horsegpt.biz_asks a where a.id = p_ask;
$$;

-- Whether a request that is open to every pro nearby reaches this business: same kind of work, and close enough or the same state.
create or replace function horsegpt.biz_ask_fits(p_ask uuid, p_page uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.biz_asks a join horsegpt.profiles p on p.id = p_page left join horsegpt.biz_details d on d.profile_id = p.id
    where a.id = p_ask and a.open_to_all and a.state_now = 'open' and a.closes_at > now() and p.claim_status in ('claimed', 'verified') and p.hidden_at is null and p.service_kind is not null and p.owner_id <> a.asker_id
      and (a.fits is null or a.fits = p.service_kind) and coalesce(d.takes_quotes, true) and coalesce(d.accepting, 'yes') <> 'no' and horsegpt.account_active(a.asker_id) and horsegpt.account_active(p.owner_id)
      and not exists (select 1 from horsegpt.blocks b where (b.blocker = a.asker_id and b.blocked = p.owner_id) or (b.blocker = p.owner_id and b.blocked = a.asker_id))
      and coalesce(horsegpt.biz_miles(a.lat, a.lng, p.lat, p.lng) <= greatest(horsegpt.setting_int('ask_reach_miles', 100), case when d.comes_to_you then d.area_miles else 0 end), a.state is not null and a.state = p.state));
$$;

create or replace function horsegpt.biz_ask_send(p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid; v_pages uuid[]; v_day uuid := nullif(p->>'travel_day', '')::uuid; v_page uuid; v_horses uuid[]; r record;
begin
  perform horsegpt.biz_need(horsegpt.is_member(), 'HG_SIGN_IN');
  perform horsegpt.biz_need(horsegpt.flag_on('directory_quotes'), 'HG_OFF');
  perform horsegpt.biz_need(not horsegpt.is_minor_account(v_me), 'HG_ADULTS');
  perform horsegpt.biz_need((select count(*) from horsegpt.biz_asks a where a.asker_id = v_me and a.created_at > now() - interval '1 day') < horsegpt.setting_int('asks_per_day', 10), 'HG_DAY_LIMIT');
  v_pages := array(select distinct x::uuid from jsonb_array_elements_text(coalesce(p->'pages', '[]')) x);
  if v_day is not null then
    select t.profile_id into v_page from horsegpt.biz_travel_days t where t.id = v_day and t.day >= current_date and (t.spots is null or t.spots > (select count(*) from horsegpt.biz_asks a where a.travel_day_id = t.id and a.state_now <> 'closed'));
    perform horsegpt.biz_need(v_page is not null, 'HG_FULL_DAY');
    v_pages := array[v_page];
  end if;
  perform horsegpt.biz_need(cardinality(v_pages) > 0 or coalesce((p->>'open_to_all')::boolean, false), 'HG_PICK_ONE');
  if cardinality(v_pages) > horsegpt.setting_int('ask_pros_max', 5) then raise exception 'HG_LIMIT: % at most', horsegpt.setting_int('ask_pros_max', 5) using errcode = '54000'; end if;
  foreach v_page in array v_pages loop
    perform horsegpt.biz_need(horsegpt.biz_shown(v_page) and not horsegpt.runs_business(v_page) and (horsegpt.biz_page(v_page)->>'takes_quotes')::boolean, 'HG_NO_QUOTES');
  end loop;
  v_horses := array(select an.id from horsegpt.animals an where an.id::text in (select jsonb_array_elements_text(coalesce(p->'horses', '[]'))) and horsegpt.can_edit_horse(an.id) limit 50);
  perform horsegpt.biz_need(not exists (select 1 from jsonb_array_elements_text(coalesce(p->'photos', '[]')) x where x not like v_me::text || '/%'), 'HG_NOT_YOURS');
  insert into horsegpt.biz_asks (asker_id, what, details, fits, readiness, when_text, city, state, lat, lng, horse_ids, horse_names, photos, open_to_all, travel_day_id, closes_at)
  values (v_me, btrim(p->>'what'), nullif(btrim(p->>'details'), ''), nullif(p->>'fits', ''), nullif(p->>'readiness', ''), nullif(btrim(p->>'when_text'), ''), nullif(btrim(p->>'city'), ''), nullif(upper(btrim(p->>'state')), ''), (p->>'lat')::numeric, (p->>'lng')::numeric,
    v_horses, left(nullif(concat_ws(', ', (select string_agg(coalesce(an.barn_name, an.name), ', ' order by an.name) from horsegpt.animals an where an.id = any (v_horses)), nullif(btrim(p->>'horse_names'), '')), ''), 500),
    array(select jsonb_array_elements_text(coalesce(p->'photos', '[]')) limit horsegpt.setting_int('ask_photos_max', 8)), coalesce((p->>'open_to_all')::boolean, false), v_day, now() + interval '1 day' * horsegpt.setting_int('ask_days_open', 30))
  returning id into v_id;
  insert into horsegpt.biz_ask_pros (ask_id, profile_id) select v_id, x from unnest(v_pages) x;
  insert into horsegpt.biz_counts as c (profile_id, what) select x, 'ask' from unnest(v_pages) x on conflict (profile_id, day, what) do update set n = c.n + 1;
  for r in select pr.id, pr.owner_id, pr.name from horsegpt.profiles pr where pr.id = any (v_pages)
    union select pr.id, pr.owner_id, pr.name from horsegpt.profiles pr where (p->>'open_to_all')::boolean and pr.service_kind is not null and horsegpt.biz_ask_fits(v_id, pr.id) limit 200 loop
    perform horsegpt.notify(r.owner_id, 'reminders', 'quote_request', 'Quote request: ' || btrim(p->>'what'), concat_ws(', ', nullif(btrim(p->>'city'), ''), nullif(upper(btrim(p->>'state')), '')), '/directory/pro/' || r.id || '/asks/' || v_id, v_me, 'quote_request', v_id);
  end loop;
  return v_id;
end $$;

-- My requests, newest first, each with the quotes that came back.
create or replace function horsegpt.my_asks(p_ask uuid default null)
returns setof jsonb language sql stable security definer set search_path = '' as $$
  select horsegpt.biz_ask_card(a.id, null) || jsonb_build_object('sent_to', coalesce((select jsonb_agg(jsonb_build_object('id', x.profile_id, 'name', p.name, 'slug', p.slug, 'state', x.state, 'seen', x.seen_at is not null, 'job', (select j.id from horsegpt.biz_jobs j where j.ask_id = a.id and j.profile_id = p.id limit 1),
      'stars', (select s.stars from horsegpt.biz_stars(p.id) s), 'reviews', (select s.reviews from horsegpt.biz_stars(p.id) s),
      'quote', (select to_jsonb(q) - 'profile_id' - 'ask_id' || jsonb_build_object('late', q.good_until < current_date) from horsegpt.biz_quotes q where q.ask_id = a.id and q.profile_id = p.id and q.state <> 'withdrawn')) order by x.replied_at nulls last, p.name)
      from horsegpt.biz_ask_pros x join horsegpt.profiles p on p.id = x.profile_id where x.ask_id = a.id), '[]'))
  from horsegpt.biz_asks a where a.asker_id = (select auth.uid()) and (p_ask is null or a.id = p_ask) order by a.created_at desc limit 100;
$$;

-- Requests for one business: the ones sent to it and the open ones nearby it hasn't answered.
create or replace function horsegpt.biz_asks_for(p_page uuid, p_ask uuid default null)
returns setof jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform horsegpt.biz_need(horsegpt.runs_business(p_page), 'HG_NOT_YOURS');
  return query select horsegpt.biz_ask_card(a.id, p_page) || jsonb_build_object('sent_to_us', x.id is not null)
    from horsegpt.biz_asks a left join horsegpt.biz_ask_pros x on x.ask_id = a.id and x.profile_id = p_page
   where (p_ask is null or a.id = p_ask) and horsegpt.account_active(a.asker_id) and (x.id is not null or horsegpt.biz_ask_fits(a.id, p_page)) order by (x.replied_at is null) desc, a.created_at desc limit 200;
end $$;

create or replace function horsegpt.biz_ask_seen(p_page uuid, p_ask uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform horsegpt.biz_need(horsegpt.runs_business(p_page), 'HG_NOT_YOURS');
  update horsegpt.biz_ask_pros x set seen_at = now() where x.ask_id = p_ask and x.profile_id = p_page and x.seen_at is null;
end $$;

-- A business puts somebody on its client list once: when a quote is taken or a booking is made.
create or replace function horsegpt.biz_client_from(p_page uuid, p_user uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if p_page is null or p_user is null then return null; end if;
  insert into horsegpt.biz_clients as c (profile_id, user_id, name) values (p_page, p_user, horsegpt.biz_name(p_user)) on conflict (profile_id, user_id) do update set gone_at = null returning c.id into v_id;
  return v_id;
end $$;

-- A quote, or a new one in its place, or a polite no.
create or replace function horsegpt.biz_quote_send(p_page uuid, p_ask uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; a horsegpt.biz_asks%rowtype; v_lines jsonb; v_total bigint; v_name text; v_until date := coalesce(nullif(p->>'good_until', '')::date, current_date + horsegpt.setting_int('quote_days', 30));
begin
  perform horsegpt.biz_need(horsegpt.runs_business(p_page), 'HG_NOT_YOURS');
  select * into a from horsegpt.biz_asks x where x.id = p_ask for update;
  perform horsegpt.biz_need(a.id is not null and (exists (select 1 from horsegpt.biz_ask_pros x where x.ask_id = p_ask and x.profile_id = p_page) or horsegpt.biz_ask_fits(p_ask, p_page)), 'HG_NOT_FOUND');
  perform horsegpt.biz_need(a.state_now = 'open' and a.closes_at > now() and horsegpt.account_active(a.asker_id), 'HG_CLOSED');
  select pr.name into v_name from horsegpt.profiles pr where pr.id = p_page;
  insert into horsegpt.biz_ask_pros as x (ask_id, profile_id, state, seen_at, replied_at) values (p_ask, p_page, case when p->>'pass' = 'true' then 'passed' else 'quoted' end, now(), now())
    on conflict (ask_id, profile_id) do update set state = excluded.state, seen_at = coalesce(x.seen_at, now()), replied_at = coalesce(x.replied_at, now());
  if p->>'pass' = 'true' then
    update horsegpt.biz_quotes q set state = 'withdrawn', decided_at = now() where q.ask_id = p_ask and q.profile_id = p_page and q.state = 'sent';
    perform horsegpt.notify(a.asker_id, 'reminders', 'quote_passed', v_name || ' can''t take this one', a.what, '/directory/asks/' || a.id, (select auth.uid()), 'quote_request', a.id);
    return null;
  end if;
  select jsonb_agg(jsonb_build_object('what', left(btrim(l->>'what'), 120), 'qty', greatest(1, least(coalesce((l->>'qty')::int, 1), 10000)), 'cents', greatest(0, least((l->>'cents')::bigint, 100000000)))) into v_lines from jsonb_array_elements(coalesce(p->'lines', '[]')) l where btrim(coalesce(l->>'what', '')) <> '' and l->>'cents' is not null;
  perform horsegpt.biz_need(v_lines is not null, 'HG_EMPTY');
  if jsonb_array_length(v_lines) > horsegpt.setting_int('quote_lines_max', 30) then raise exception 'HG_LIMIT: % at most', horsegpt.setting_int('quote_lines_max', 30) using errcode = '54000'; end if;
  perform horsegpt.biz_need(v_until >= current_date, 'HG_BAD_DAY');
  select sum((l->>'qty')::bigint * (l->>'cents')::bigint) into v_total from jsonb_array_elements(v_lines) l;
  insert into horsegpt.biz_quotes as q (ask_id, profile_id, lines, total_cents, note, when_text, good_until) values (p_ask, p_page, v_lines, v_total, nullif(btrim(p->>'note'), ''), nullif(btrim(p->>'when_text'), ''), v_until)
    on conflict (ask_id, profile_id) do update set lines = excluded.lines, total_cents = excluded.total_cents, note = excluded.note, when_text = excluded.when_text, good_until = excluded.good_until, state = 'sent', sent_at = now(), decided_at = null where q.state <> 'accepted' returning q.id into v_id;
  perform horsegpt.biz_need(v_id is not null, 'HG_CLOSED');
  perform horsegpt.notify(a.asker_id, 'reminders', 'quote_sent', v_name || ' sent you a quote', a.what || ': $' || to_char(v_total / 100.0, 'FM999,999,990.00'), '/directory/asks/' || a.id, (select auth.uid()), 'quote_request', a.id);
  return v_id;
end $$;

-- The member's side of a request: take a quote, turn one down, or close the request. Taking one turns the others down and starts the job.
create or replace function horsegpt.biz_ask_answer(p_ask uuid, p_what text, p_quote uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); a horsegpt.biz_asks%rowtype; q horsegpt.biz_quotes%rowtype; v_job uuid; r record;
begin
  select * into a from horsegpt.biz_asks x where x.id = p_ask and x.asker_id = v_me for update;
  perform horsegpt.biz_need(a.id is not null, 'HG_NOT_FOUND');
  if p_what = 'close' then
    perform horsegpt.biz_need(a.state_now = 'open', 'HG_CLOSED');
    update horsegpt.biz_asks set state_now = 'closed' where id = a.id;
    update horsegpt.biz_quotes x set state = 'declined', decided_at = now() where x.ask_id = a.id and x.state = 'sent';
    return null;
  end if;
  select * into q from horsegpt.biz_quotes x where x.id = p_quote and x.ask_id = a.id for update;
  perform horsegpt.biz_need(q.id is not null and p_what in ('accept', 'decline'), 'HG_NOT_FOUND');
  perform horsegpt.biz_need(a.state_now = 'open' and q.state = 'sent', 'HG_CLOSED');
  if p_what = 'decline' then
    update horsegpt.biz_quotes set state = 'declined', decided_at = now() where id = q.id;
    perform horsegpt.notify(pr.owner_id, 'reminders', 'quote_declined', 'Quote not taken: ' || a.what, null, '/directory/pro/' || pr.id || '/asks/' || a.id, v_me, 'quote_request', a.id) from horsegpt.profiles pr where pr.id = q.profile_id;
    return null;
  end if;
  perform horsegpt.biz_need(q.good_until >= current_date, 'HG_LATE_QUOTE');
  update horsegpt.biz_quotes x set state = case when x.id = q.id then 'accepted' else 'declined' end, decided_at = now() where x.ask_id = a.id and x.state = 'sent';
  update horsegpt.biz_asks set state_now = 'hired' where id = a.id;
  insert into horsegpt.biz_jobs (ask_id, quote_id, profile_id, client_id, what, total_cents) values (a.id, q.id, q.profile_id, v_me, a.what, q.total_cents) returning id into v_job;
  perform horsegpt.biz_client_from(q.profile_id, v_me);
  for r in select pr.id, pr.owner_id, x.id = q.id as won from horsegpt.biz_quotes x join horsegpt.profiles pr on pr.id = x.profile_id where x.ask_id = a.id and x.decided_at = now() loop
    perform horsegpt.notify(r.owner_id, 'reminders', case when r.won then 'quote_accepted' else 'quote_declined' end, case when r.won then 'They said yes: ' else 'Quote not taken: ' end || a.what, null, '/directory/pro/' || r.id || case when r.won then '/jobs' else '/asks/' || a.id end, v_me, 'quote_request', a.id);
  end loop;
  return v_job;
end $$;

-- Jobs: mine as the client, or one business's.
create or replace function horsegpt.biz_jobs_of(p_page uuid default null, p_job uuid default null)
returns setof jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if p_page is not null then perform horsegpt.biz_need(horsegpt.runs_business(p_page), 'HG_NOT_YOURS'); end if;
  return query select to_jsonb(j) - 'client_id' || jsonb_build_object('who', horsegpt.biz_name(j.client_id), 'handle', (select m.handle from horsegpt.handles m where m.target_kind = 'member' and m.target_id = j.client_id), 'business', p.name, 'slug', p.slug, 'runs', horsegpt.runs_business(p.id),
      'client_ref', (select c.id from horsegpt.biz_clients c where c.profile_id = p.id and c.user_id = j.client_id and horsegpt.runs_business(p.id)), 'lines', (select q.lines from horsegpt.biz_quotes q where q.id = j.quote_id),
      'reviewed', exists (select 1 from horsegpt.biz_reviews r where r.profile_id = p.id and r.reviewer_id = j.client_id and r.dropped_at is null))
    from horsegpt.biz_jobs j join horsegpt.profiles p on p.id = j.profile_id
   where (p_job is null or j.id = p_job) and case when p_page is not null then j.profile_id = p_page when p_job is not null then j.client_id = (select auth.uid()) or horsegpt.runs_business(p.id) else j.client_id = (select auth.uid()) end
   order by (j.stage in ('paid', 'off')), j.set_for nulls first, j.created_at desc limit 200;
end $$;

-- Moves a job one step. The business sets the day, starts, finishes and marks it paid; either side can call it off or say the other didn't come.
create or replace function horsegpt.biz_job_move(p_job uuid, p_to text, p_set_for timestamptz default null, p_note text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); j horsegpt.biz_jobs%rowtype; p horsegpt.profiles%rowtype; v_runs boolean; v_say text;
begin
  select * into j from horsegpt.biz_jobs x where x.id = p_job for update;
  v_runs := horsegpt.runs_business(j.profile_id);
  perform horsegpt.biz_need(j.id is not null and (v_runs or j.client_id = v_me), 'HG_NOT_FOUND');
  perform horsegpt.biz_need(j.stage <> 'off' and (j.stage <> 'paid' or p_to = 'done'), 'HG_CLOSED');
  perform horsegpt.biz_need(p_to in ('set', 'doing', 'done', 'paid', 'off', 'no_show'), 'HG_BAD_WORD');
  perform horsegpt.biz_need(v_runs or p_to in ('off', 'no_show'), 'HG_NOT_YOURS');
  perform horsegpt.biz_need(p_to <> 'set' or p_set_for is not null, 'HG_BAD_DAY');
  perform horsegpt.biz_need(p_to <> 'off' or j.stage in ('yes', 'set', 'doing'), 'HG_CLOSED');
  perform horsegpt.biz_need(p_to <> 'no_show' or (j.stage = 'set' and j.set_for < now()), 'HG_TOO_SOON');
  select * into p from horsegpt.profiles x where x.id = j.profile_id;
  update horsegpt.biz_jobs x set stage = case when p_to = 'no_show' then 'off' else p_to end, set_for = case when p_to = 'set' then p_set_for else x.set_for end,
    done_at = case when p_to = 'done' then coalesce(x.done_at, now()) when p_to = 'paid' then coalesce(x.done_at, now()) else x.done_at end, paid_at = case when p_to = 'paid' then now() when p_to = 'done' then null else x.paid_at end,
    off_by = case when p_to in ('off', 'no_show') then case when v_runs then 'business' else 'client' end else x.off_by end, no_show = case when p_to = 'no_show' then case when v_runs then 'client' else 'business' end else x.no_show end,
    note = coalesce(nullif(left(btrim(coalesce(p_note, '')), 1000), ''), x.note), updated_at = now() where x.id = j.id;
  v_say := case p_to when 'set' then p.name || ' set a day: ' when 'doing' then p.name || ' started: ' when 'done' then p.name || ' finished: ' when 'paid' then 'Marked paid: ' when 'off' then 'Called off: ' else 'Marked as a no-show: ' end || j.what;
  perform horsegpt.notify(case when v_runs then j.client_id else p.owner_id end, 'reminders', 'job_' || p_to, v_say, case when p_to = 'set' then to_char(p_set_for at time zone coalesce((select d.tz from horsegpt.biz_details d where d.profile_id = p.id), 'America/Denver'), 'Dy Mon DD, HH12:MI AM')
    when p_to in ('done', 'paid') and v_runs then 'How did it go? Leave a review.' end, case when v_runs then '/directory/asks/jobs' else '/directory/pro/' || p.id || '/jobs' end, v_me, 'job', j.id);
  return p_to;
end $$;

-- Clients.
create or replace function horsegpt.biz_client_save(p_page uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid := nullif(p->>'id', '')::uuid;
begin
  perform horsegpt.biz_need(horsegpt.runs_business(p_page), 'HG_NOT_YOURS');
  perform horsegpt.biz_need(v_id is null or exists (select 1 from horsegpt.biz_clients x where x.id = v_id and x.profile_id = p_page), 'HG_NOT_FOUND');
  if v_id is null then
    perform pg_advisory_xact_lock(hashtext('biz_client' || p_page::text));
    if (select count(*) from horsegpt.biz_clients c where c.profile_id = p_page) >= horsegpt.setting_int('business_clients_max', 2000) then raise exception 'HG_LIMIT: % at most', horsegpt.setting_int('business_clients_max', 2000) using errcode = '54000'; end if;
    v_id := gen_random_uuid();
  end if;
  insert into horsegpt.biz_clients as c (id, profile_id, name, phone, email, place, gate_note, note, every_weeks)
  values (v_id, p_page, btrim(p->>'name'), nullif(btrim(p->>'phone'), ''), nullif(lower(btrim(p->>'email')), ''), nullif(btrim(p->>'place'), ''), nullif(btrim(p->>'gate_note'), ''), nullif(btrim(p->>'note'), ''), (p->>'every_weeks')::int)
  on conflict (id) do update set name = excluded.name, phone = excluded.phone, email = excluded.email, place = excluded.place, gate_note = excluded.gate_note, note = excluded.note, every_weeks = excluded.every_weeks,
    gone_at = case when p->>'gone' = 'true' then now() else null end, updated_at = now() where c.profile_id = p_page returning c.id into v_id;
  perform horsegpt.biz_need(v_id is not null, 'HG_NOT_FOUND');
  return v_id;
end $$;

create or replace function horsegpt.biz_clients_of(p_page uuid, p_client uuid default null)
returns setof jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform horsegpt.biz_need(horsegpt.runs_business(p_page), 'HG_NOT_YOURS');
  return query select to_jsonb(c) - 'user_id' - 'profile_id' || jsonb_build_object('member', c.user_id is not null, 'handle', case when not horsegpt.is_minor_account(c.user_id) then (select m.handle from horsegpt.handles m where m.target_kind = 'member' and m.target_id = c.user_id) end,
      'last_on', v.last_on, 'next_on', coalesce(v.next_on, v.last_on + c.every_weeks * 7), 'visits', v.n, 'horses', coalesce((select jsonb_agg(distinct w.horse_name) from horsegpt.biz_workbooks w where w.client_id = c.id), '[]'),
      'named', coalesce((select jsonb_agg(distinct jsonb_build_object('id', an.id, 'name', coalesce(an.barn_name, an.name))) from horsegpt.biz_asks a join horsegpt.biz_ask_pros x on x.ask_id = a.id and x.profile_id = p_page join horsegpt.animals an on an.id = any (a.horse_ids) where a.asker_id = c.user_id), '[]'))
    from horsegpt.biz_clients c left join lateral (select max(w.visit_on) as last_on, min(w.next_on) filter (where w.next_on >= current_date) as next_on, count(*)::int as n from horsegpt.biz_workbooks w where w.client_id = c.id) v on true
   where c.profile_id = p_page and (p_client is null or c.id = p_client) order by c.gone_at is not null, coalesce(v.next_on, v.last_on + c.every_weeks * 7) nulls last, lower(c.name) limit 2000;
end $$;

-- A visit. It stays with the business until it is shared, and a horse is linked only when its owner named it in a request to this business.
create or replace function horsegpt.biz_workbook_save(p_page uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid := nullif(p->>'id', '')::uuid; c horsegpt.biz_clients%rowtype; v_animal uuid := nullif(p->>'animal', '')::uuid; v_share boolean := coalesce((p->>'share')::boolean, false); v_name text; v_was timestamptz;
begin
  perform horsegpt.biz_need(horsegpt.runs_business(p_page), 'HG_NOT_YOURS');
  perform horsegpt.biz_need(horsegpt.flag_on('directory_workbooks'), 'HG_OFF');
  select * into c from horsegpt.biz_clients x where x.id = nullif(p->>'client', '')::uuid and x.profile_id = p_page;
  perform horsegpt.biz_need(c.id is not null, 'HG_NOT_FOUND');
  -- A visit stays with the client it was written for.
  perform horsegpt.biz_need(v_id is null or exists (select 1 from horsegpt.biz_workbooks x where x.id = v_id and x.profile_id = p_page and x.client_id = c.id), 'HG_NOT_FOUND');
  if v_id is null then
    perform pg_advisory_xact_lock(hashtext('biz_visit' || p_page::text));
    if (select count(*) from horsegpt.biz_workbooks x where x.profile_id = p_page and x.created_at > now() - interval '1 day') >= horsegpt.setting_int('business_visits_per_day', 200) then raise exception 'HG_DAY_LIMIT' using errcode = '54000'; end if;
    v_id := gen_random_uuid();
  end if;
  perform horsegpt.biz_need(not v_share or c.user_id is not null, 'HG_NOT_A_MEMBER');
  if v_animal is not null then
    select coalesce(an.barn_name, an.name) into v_name from horsegpt.animals an where an.id = v_animal and exists (select 1 from horsegpt.biz_asks a join horsegpt.biz_ask_pros x on x.ask_id = a.id and x.profile_id = p_page where a.asker_id = c.user_id and an.id = any (a.horse_ids));
    perform horsegpt.biz_need(v_name is not null, 'HG_NOT_FOUND');
  end if;
  perform horsegpt.biz_need(not exists (select 1 from jsonb_array_elements_text(coalesce(p->'photos', '[]')) x where x not like v_me::text || '/%' and not exists (select 1 from horsegpt.biz_workbooks o where o.id = v_id and x = any (o.photos))), 'HG_NOT_YOURS');
  select w.shared_at into v_was from horsegpt.biz_workbooks w where w.id = v_id;
  insert into horsegpt.biz_workbooks as w (id, profile_id, client_id, written_by, kind, animal_id, horse_name, visit_on, answers, photos, next_on, shared_at)
  values (v_id, p_page, c.id, v_me, p->>'kind', v_animal, coalesce(v_name, btrim(p->>'horse_name')), coalesce(nullif(p->>'visit_on', '')::date, current_date), coalesce(p->'answers', '{}'), array(select jsonb_array_elements_text(coalesce(p->'photos', '[]')) limit 30), nullif(p->>'next_on', '')::date, case when v_share then now() end)
  on conflict (id) do update set kind = excluded.kind, animal_id = excluded.animal_id, horse_name = excluded.horse_name, visit_on = excluded.visit_on, answers = excluded.answers, photos = excluded.photos, next_on = excluded.next_on,
    -- Once the client has it in their records it can't be taken back.
    shared_at = case when w.kept_at is not null then w.shared_at when v_share then coalesce(w.shared_at, now()) end, updated_at = now() where w.profile_id = p_page returning w.id into v_id;
  perform horsegpt.biz_need(v_id is not null, 'HG_NOT_FOUND');
  if v_share and v_was is null then perform horsegpt.notify(c.user_id, 'reminders', 'visit_shared', pr.name || ' shared a visit: ' || coalesce(v_name, btrim(p->>'horse_name')), null, '/directory/asks/visits', v_me, 'visit', v_id) from horsegpt.profiles pr where pr.id = p_page; end if;
  return v_id;
end $$;

-- Visits: a business's own, or the ones shared with me.
create or replace function horsegpt.biz_workbooks_of(p_page uuid default null, p_client uuid default null)
returns setof jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if p_page is not null then perform horsegpt.biz_need(horsegpt.runs_business(p_page), 'HG_NOT_YOURS'); end if;
  -- What the business calls a client is its own note, so the client's side leaves it out.
  return query select to_jsonb(w) - 'written_by' - 'profile_id' - 'client_id' || jsonb_build_object('business', p.name, 'slug', p.slug) || case when p_page is not null then jsonb_build_object('client', c.name, 'client_id', w.client_id) else '{}' end
    from horsegpt.biz_workbooks w join horsegpt.profiles p on p.id = w.profile_id left join horsegpt.biz_clients c on c.id = w.client_id
   where case when p_page is not null then w.profile_id = p_page and (p_client is null or w.client_id = p_client) else w.shared_at is not null and c.user_id = (select auth.uid()) end order by w.visit_on desc, w.created_at desc limit 300;
end $$;

-- Who may open a photo of a visit or a quote request: the ones who can read the visit or the request, nobody else.
create or replace function horsegpt.biz_file_can(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and (
    exists (select 1 from horsegpt.biz_workbooks w left join horsegpt.biz_clients c on c.id = w.client_id where w.photos @> array[p_name] and (horsegpt.runs_business(w.profile_id) or (w.shared_at is not null and c.user_id = (select auth.uid()))))
    or exists (select 1 from horsegpt.biz_asks a where a.photos @> array[p_name] and horsegpt.account_active(a.asker_id) and (exists (select 1 from horsegpt.biz_ask_pros x where x.ask_id = a.id and horsegpt.runs_business(x.profile_id))
      or (a.open_to_all and exists (select 1 from horsegpt.my_businesses() b where horsegpt.biz_ask_fits(a.id, b.id))))));
$$;
create policy horsegpt_records_directory_select on storage.objects for select to authenticated using (bucket_id = 'records' and horsegpt.biz_file_can(name));

-- The owner puts a shared visit into their own horse's records. It goes in as theirs, once.
create or replace function horsegpt.biz_visit_keep(p_visit uuid, p_animal uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare w horsegpt.biz_workbooks%rowtype; v_me uuid := (select auth.uid()); k record; v_title text; v_pro uuid;
begin
  select x.* into w from horsegpt.biz_workbooks x join horsegpt.biz_clients c on c.id = x.client_id where x.id = p_visit and x.shared_at is not null and c.user_id = v_me for update of x;
  perform horsegpt.biz_need(w.id is not null, 'HG_NOT_FOUND');
  perform horsegpt.biz_need(w.kept_at is null, 'HG_CLOSED');
  select r.kind, r.area_code, coalesce(t.label, 'Visit') as label into k from horsegpt.care_record_kinds r left join horsegpt.biz_terms t on t.list = 'workbook' and t.key = w.kind where r.kind = coalesce(t.care_kind, 'note_health');
  perform horsegpt.biz_need(horsegpt.can_edit_horse(p_animal, k.area_code), 'HG_NOT_FOUND');
  select k.label || ': ' || p.name into v_title from horsegpt.profiles p where p.id = w.profile_id;
  select v.id into v_pro from horsegpt.providers v where v.created_by = v_me and v.source_profile_id = w.profile_id limit 1;
  insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on, title, details, provider_id, next_due_on, created_by)
  values (p_animal, k.area_code, k.kind, w.visit_on, left(v_title, 200), jsonb_build_object('notes', (select string_agg(e.key || ': ' || e.value, chr(10)) from jsonb_each_text(w.answers) e where e.value <> '')), v_pro, w.next_on, v_me);
  update horsegpt.biz_workbooks set kept_at = now(), animal_id = p_animal where id = w.id;
end $$;

revoke all on function horsegpt.biz_ask_card(uuid, uuid), horsegpt.biz_ask_fits(uuid, uuid), horsegpt.biz_ask_send(jsonb), horsegpt.my_asks(uuid), horsegpt.biz_asks_for(uuid, uuid), horsegpt.biz_ask_seen(uuid, uuid), horsegpt.biz_client_from(uuid, uuid), horsegpt.biz_quote_send(uuid, uuid, jsonb),
  horsegpt.biz_ask_answer(uuid, text, uuid), horsegpt.biz_jobs_of(uuid, uuid), horsegpt.biz_job_move(uuid, text, timestamptz, text), horsegpt.biz_client_save(uuid, jsonb), horsegpt.biz_clients_of(uuid, uuid), horsegpt.biz_workbook_save(uuid, jsonb), horsegpt.biz_workbooks_of(uuid, uuid), horsegpt.biz_visit_keep(uuid, uuid), horsegpt.biz_file_can(text) from public, anon, authenticated;
grant execute on function horsegpt.biz_ask_send(jsonb), horsegpt.my_asks(uuid), horsegpt.biz_asks_for(uuid, uuid), horsegpt.biz_ask_seen(uuid, uuid), horsegpt.biz_quote_send(uuid, uuid, jsonb), horsegpt.biz_ask_answer(uuid, text, uuid), horsegpt.biz_jobs_of(uuid, uuid),
  horsegpt.biz_job_move(uuid, text, timestamptz, text), horsegpt.biz_client_save(uuid, jsonb), horsegpt.biz_clients_of(uuid, uuid), horsegpt.biz_workbook_save(uuid, jsonb), horsegpt.biz_workbooks_of(uuid, uuid), horsegpt.biz_visit_keep(uuid, uuid), horsegpt.biz_file_can(text) to authenticated;
