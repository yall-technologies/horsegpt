-- Name cleanup, part 7: results and events. Every barrel result now carries an event link, a real event name when any source has one, and no
-- made-up horse. Lists can be read past row 500 (p_offset). Producers, venues and towns open the list of their events.
-- horsegpt_results_for gains one optional argument, so it is replaced, not overloaded; the live site's calls keep working.
drop function if exists public.horsegpt_results_for(text, text, text, text, integer);
create or replace function public.horsegpt_results_for(p_key text, p_kind text, p_src text, p_ref text, p_limit integer default 300, p_offset integer default 0)
returns table(event_date date, event_name text, event_src text, event_ref text, city text, state text, class_name text, discipline text, go_round text,
  place text, time_sec numeric, score numeric, money numeric, horse text, horse_ref text, rider text, rider_ref text, sire text, source_label text, source_url text)
language plpgsql stable security definer set search_path to '' as $function$
declare n int := least(greatest(coalesce(p_limit, 300), 1), 500); o int := least(greatest(coalesce(p_offset, 0), 0), 50000);
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_src = 'barrel' then
    if p_kind = 'horse' and horsegpt_read.names_no_horse(p_ref) then return; end if;
    return query
    select horsegpt_read.d(r.event_date), coalesce(case when e.wpra_id is not null then e.name end, r.event_name, e.name, r.class_name), 'barrel',
           r.ref, coalesce(r.city, e.city), coalesce(r.state, e.state), r.class_name,
           'Barrel racing', null::text, r.place, r.time_sec, null::numeric,
           case when horsegpt_read.barrel_dupe(r.source_platform, r.rider_key, r.event_date, r.payout) then null else r.payout end,
           case when p.id is null then r.horse_name end, case when p.id is null then r.horse_key end, r.rider_name, r.rider_key, r.sire,
           coalesce(r.source_platform, 'Barrel results'), r.source_url
    from (select x.*, coalesce(x.source_event_id, 'wpra-' || c.wpra_id, horsegpt_read.names_event_ref(x.event_name, x.event_date)) ref
          from barrel_db.results_money x left join horsegpt_read.ent_wpra_class c on x.source_event_id is null and x.source_platform = 'wpra.com'
            and c.raw_name = x.event_name and c.raw_date = x.event_date and c.class_name = x.class_name
          where (p_kind = 'horse' and x.horse_key = p_ref) or (p_kind = 'rider' and x.rider_key = p_ref)
          order by horsegpt_read.d(x.event_date) desc nulls last, x.source_event_id, x.event_name, x.class_name, x.place, x.horse_key, x.source_result_id
          limit n offset o) r
    left join horsegpt_read.ent_event e on e.event_ref = r.ref
    left join horsegpt_read.ent_placeholder p on p.is_on and p.name_norm = horsegpt_read.ent_norm(r.horse_key)
    order by horsegpt_read.d(r.event_date) desc nulls last, r.source_event_id, r.event_name, r.class_name, r.place, r.horse_key, r.source_result_id;
  elsif p_src = 'equine' then
    return query
    select e.start_date, e.name, 'equine', e.id::text, e.city, e.state, coalesce(r.extra->>'class', c.class_name_raw), d.name,
           r.extra->>'go_round', r.place_raw, r.time_sec, r.score, r.payout,
           coalesce(h.name, r.horse_name_raw), r.horse_id::text, coalesce(p.display_name, r.rider_name_raw), r.rider_id::text,
           coalesce(h.sire_name, r.sire_name_raw), coalesce(s.name, r.extra->>'sub_discipline', 'Published results'), coalesce(r.source_url, e.source_url)
    from equine_db.results r
    left join equine_db.events e on e.id = r.event_id
    left join equine_db.event_classes c on c.id = r.event_class_id
    left join equine_db.disciplines d on d.id = r.discipline_id
    left join equine_db.horses h on h.id = r.horse_id
    left join equine_db.people p on p.id = r.rider_id
    left join equine_db.sources s on s.id = r.source_id
    where ((p_kind = 'horse' and r.horse_id = p_ref::bigint) or (p_kind = 'rider' and r.rider_id = p_ref::bigint))
      and p_ref ~ '^\d{1,18}$' and r.status::text <> 'rejected' and coalesce(r.row_type,'') not in ('standings','aggregate')
    order by e.start_date desc nulls last, r.id limit n offset o;
  elsif p_src = 'prca' and p_kind = 'rider' then
    return query
    select * from (
      select coalesce(ro.start_date, nullif(substr(x.ride_timestamp, 1, 10), '')::date) dt, coalesce(ro.name, 'PRCA rodeo ' || x.rodeo_id),
             'prca'::text, x.rodeo_id, ro.city, ro.state, ec.event, ec.event, x.go_round, nullif(x.place, '0'),
             case when ec.timed then nullif(x.mark, 0) end, case when not ec.timed then nullif(x.mark, 0) end, nullif(x.payoff_grid, 0),
             null::text, null::text, x.contestant_name, p_ref, null::text, 'PRCA results'::text, null::text
      from prca_db.runs x left join prca_db.rodeos ro on ro.rodeo_id = x.rodeo_id left join prca_db.event_codes ec on ec.code = x.event_code
      where x.contestant_id in (p_ref, p_ref || '.0')
      union all
      select ro.start_date, coalesce(ro.name, 'PRCA rodeo ' || h.rodeo_id), 'prca', h.rodeo_id, ro.city, ro.state, ec.event, ec.event,
             h.go_round, nullif(h.place, '0'), case when ec.timed then nullif(h.mark, 0) end, case when not ec.timed then nullif(h.mark, 0) end,
             nullif(h.money, 0), null, null, h.contestant_name, p_ref, null, 'PRCA results', null
      from prca_db.history_results h left join prca_db.rodeos ro on ro.rodeo_id = h.rodeo_id left join prca_db.event_codes ec on ec.code = h.event_code
      where h.contestant_id in (p_ref, p_ref || '.0')) u
    order by 1 desc nulls last, 4, 7, 9, 10, 11, 12, 13 limit n offset o;
  end if;
end $function$;
revoke all on function public.horsegpt_results_for(text, text, text, text, integer, integer) from public;
grant execute on function public.horsegpt_results_for(text, text, text, text, integer, integer) to anon, service_role;

-- barrel branches of the two event readers: changed in place on the live text
do $do$
declare d text; a text; b text;
begin
  d := pg_get_functiondef('public.horsegpt_event_get(text,text,text)'::regprocedure);
  if position('ent_event' in d) = 0 then
    a := 'from horsegpt_read.barrel_events b where b.event_ref = p_ref;';
    b := 'coalesce(b.name, b.platform || '' event''), b.start_date, null::date, b.city, b.state,' || E'\n      null::text, ''Barrel racing''::text';
    if position(a in d) = 0 or position(b in d) = 0 then raise exception 'horsegpt_event_get() changed; add the event lines by hand'; end if;
    d := replace(d, b, 'coalesce(v.name, b.name, b.platform || '' event''), coalesce(b.start_date, v.start_date), null::date, coalesce(b.city, v.city), coalesce(b.state, v.state),'
      || E'\n      v.venue, ''Barrel racing''::text');
    d := replace(d, a, 'from horsegpt_read.barrel_events b left join horsegpt_read.ent_event v on v.event_ref = b.event_ref where b.event_ref = p_ref'
      || E'\n    union all select ''barrel''::text, v.event_ref, v.name, v.start_date, null::date, v.city, v.state, v.venue, ''Barrel racing''::text, v.results, v.money, v.source_url'
      || E'\n      from horsegpt_read.ent_event v where v.made and v.event_ref = p_ref;');
    execute d;
  end if;

  d := pg_get_functiondef('public.horsegpt_event_results(text,text,text)'::regprocedure);
  if position('names_no_horse' in d) = 0 then
    a := 'from barrel_db.results_money r where r.source_event_id = p_ref';
    b := 'r.horse_name, r.horse_key, r.rider_name';
    if position(a in d) = 0 or position(b in d) = 0 then raise exception 'horsegpt_event_results() changed; add the event lines by hand'; end if;
    d := replace(d, b, 'case when not horsegpt_read.names_no_horse(r.horse_key) then r.horse_name end, case when not horsegpt_read.names_no_horse(r.horse_key) then r.horse_key end, r.rider_name');
    d := replace(d, a, 'from horsegpt_read.names_event_rows(p_ref) r where true');
    execute d;
  end if;

  d := pg_get_functiondef('public.horsegpt_events_find(text,text,text,integer,text,integer)'::regprocedure);
  if position('ent_event' in d) = 0 then
    a := 'from horsegpt_read.barrel_events b';
    if position(a in d) = 0 or position('b.name is not null' in d) = 0 then raise exception 'horsegpt_events_find() changed; add the event lines by hand'; end if;
    d := replace(d, a, 'from (select x.event_ref, coalesce(v.name, x.name) name, x.platform, coalesce(x.start_date, v.start_date) start_date, coalesce(x.city, v.city) city,'
      || E'\n              coalesce(x.state, v.state) state, x.results, x.money, x.source_url'
      || E'\n            from horsegpt_read.barrel_events x left join horsegpt_read.ent_event v on v.event_ref = x.event_ref'
      || E'\n            union all select v.event_ref, v.name, v.platform, v.start_date, v.city, v.state, v.results, v.money, v.source_url from horsegpt_read.ent_event v where v.made) b');
    execute d;
  end if;
end $do$;

-- Every event we hold for one producer, venue or town ("Town, ST"), newest first.
create or replace function public.horsegpt_events_at(p_key text, p_what text, p_name text, p_limit integer default 100, p_offset integer default 0)
returns table(src text, ref text, name text, start_date date, city text, state text, venue text, producer text, results bigint, money numeric, total bigint)
language plpgsql stable security definer set search_path to '' as $f$
declare nm text := lower(btrim(p_name)); c text := lower(btrim(regexp_replace(p_name, ',[^,]*$', ''))); s text := upper(btrim(substring(p_name from ',([^,]*)$')));
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if coalesce(nm, '') = '' or p_what not in ('producer', 'venue', 'town') then return; end if;
  return query
  select u.*, count(*) over () from (
    select 'barrel'::text, v.event_ref, coalesce(v.name, v.platform || ' event'), v.start_date, v.city, v.state, v.venue, v.producer, v.results, v.money
      from horsegpt_read.ent_event v
      where (p_what = 'producer' and lower(v.producer) = nm) or (p_what = 'venue' and lower(v.venue) = nm)
         or (p_what = 'town' and lower(v.city) = c and v.state is not distinct from s)
    union all
    select 'barrel', b.event_ref, coalesce(b.name, b.platform || ' event'), b.start_date, b.city, b.state, null, null, b.results, b.money
      from horsegpt_read.barrel_events b where p_what = 'town' and lower(b.city) = c and b.state is not distinct from s
        and not exists (select 1 from horsegpt_read.ent_event v where v.event_ref = b.event_ref)
    union all
    select 'prca', r.rodeo_id, coalesce(r.name, 'PRCA rodeo ' || r.rodeo_id), r.start_date, r.city, r.state, null, null, null::bigint, null::numeric
      from prca_db.rodeos r where p_what = 'town' and lower(r.city) = c and r.state is not distinct from s
    union all
    select 'equine', e.id::text, e.name, e.start_date, e.city, e.state, e.venue, null, null::bigint, e.total_paid
      from equine_db.events e where p_what = 'town' and lower(e.city) = c and e.state is not distinct from s and e.status::text <> 'rejected') u
  order by u.start_date desc nulls last, 3, 2
  limit least(greatest(coalesce(p_limit, 100), 1), 200) offset least(greatest(coalesce(p_offset, 0), 0), 20000);
end $f$;
revoke all on function public.horsegpt_events_at(text, text, text, integer, integer) from public;
grant execute on function public.horsegpt_events_at(text, text, text, integer, integer) to anon, service_role;

-- What the event's own page says: producer, arena, address, entry details and ground rules, with the link to that page.
create or replace function public.horsegpt_event_details(p_key text, p_src text, p_ref text)
returns table(producer text, stock_contractor text, venue text, address text, end_date date, details jsonb, files jsonb, source_url text, pulled_at timestamptz)
language plpgsql stable security definer set search_path to '' as $f$
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_src is distinct from 'barrel' then return; end if;
  return query
  select coalesce(x.producer, case when x.stock_contractor is null then v.producer end), x.stock_contractor, v.venue, x.address, x.end_date,
    coalesce(x.details, '[]'), coalesce(x.files, '[]'), coalesce(x.source_url, v.source_url), x.pulled_at
  from horsegpt_read.ent_event v left join raw.wpra_events x on x.wpra_id = v.wpra_id where v.event_ref = p_ref;
end $f$;
revoke all on function public.horsegpt_event_details(text, text, text) from public;
grant execute on function public.horsegpt_event_details(text, text, text) to anon, service_role;
