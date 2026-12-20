-- Add-only (Dec 19 2026): complete records, part 3 of 3. The fill job, the "best value" view and the
-- missing-fields list the app asks people to fill (owner, producer or any member), with a suggested answer
-- where one can be worked out. Writes only inside schema records. Undo: UNDO_20261219_records.sql.

create function records.name_town_key(nm text, city text, state text) returns text language sql stable as $$
  select case when records.name_key(nm) is not null
    then 'n|' || records.name_key(nm) || '|' || coalesce(lower(trim(city)), '') || '|' || coalesce(state, '') end $$;

create function records.street_town_key(st text, city text, state text) returns text language sql stable as $$
  select case when records.name_key(st) is not null and nullif(trim(city), '') is not null
    then 's|' || records.name_key(st) || '|' || lower(trim(city)) || '|' || coalesce(state, '') end $$;

-- Re-runnable. 1) a place for every new venue; 2) link each source row to its place; 3) an event with no
-- venue in one source takes the place another source gives the same event (same page or same name + date);
-- 4) keep every value with its source; 5) near-same names in one town merge or go to review.
create function records.refresh_places() returns jsonb language plpgsql as $$
declare r record; pid bigint; n_new int := 0; n_links int; n_event_fill int; n_vals int; n_merge int;
        auto_min numeric; rev_min numeric;
begin
  select value into auto_min from records.settings where key = 'place_auto_link_min';
  select value into rev_min from records.settings where key = 'place_review_min';
  create temp table allm on commit drop as
    select m.*, records.name_town_key(m.name, m.city, m.state) nk, records.street_town_key(m.street, m.city, m.state) sk
    from records.venue_mentions m;
  create temp table vm on commit drop as
    select * from allm m
    where not exists (select 1 from records.place_links l where l.src_table = m.src_table and l.ref = m.ref);
  create index on allm (event_url_key); create index on allm (event_name_key);
  analyze allm; analyze vm;
  for r in select distinct nk, sk from vm where coalesce(nk, sk) is not null loop
    pid := (select place_id from records.place_keys where key in (r.nk, r.sk) order by kind limit 1);
    if pid is null and r.nk like '%||%' then  -- a name with no town: use it only if just one place has that name
      select min(place_id) into pid from records.place_keys where key like split_part(r.nk, '|', 1) || '|'
        || split_part(r.nk, '|', 2) || '|%' having count(distinct place_id) = 1;
    end if;
    if pid is null then insert into records.places default values returning id into pid; n_new := n_new + 1; end if;
    insert into records.place_keys (key, place_id, kind)
    select k, pid, kd from (values (r.nk, 'name'), (r.sk, 'street')) v(k, kd) where k is not null on conflict do nothing;
  end loop;

  insert into records.place_links (src_table, ref, source, place_id, method, score)
  select distinct on (vm.src_table, vm.ref) vm.src_table, vm.ref, vm.source, k.place_id,
         case k.kind when 'name' then 'same venue name and town' else 'same street and town' end,
         case k.kind when 'name' then 1.0 else 0.95 end
  from vm join records.place_keys k on k.key in (vm.nk, vm.sk)
  order by vm.src_table, vm.ref, k.kind
  on conflict do nothing;
  get diagnostics n_links = row_count;

  -- Same event page in another source is a hard key (score 1.0): link it. Same name + date is below the
  -- copy line, so it is not linked here; refresh_asks offers it to the producer as a suggested venue.
  insert into records.place_links (src_table, ref, source, place_id, method, score)
  select distinct on (vm.src_table, vm.ref) vm.src_table, vm.ref, vm.source, l.place_id,
         'same event page in ' || o.source, 1.0
  from vm
  join allm o on o.event_url_key = vm.event_url_key and (o.src_table, o.ref) <> (vm.src_table, vm.ref)
  join records.place_links l on l.src_table = o.src_table and l.ref = o.ref
  where coalesce(vm.nk, vm.sk) is null and vm.event_url_key is not null
  order by vm.src_table, vm.ref, l.score desc
  on conflict do nothing;
  get diagnostics n_event_fill = row_count;

  insert into records.field_values (entity_kind, entity_id, field_key, value, value_key, source, src_table, ref,
                                    source_url, pulled_at, method, is_public_record)
  select 'place', l.place_id, f.k, f.v, coalesce(records.name_key(f.v), lower(f.v)), vm.source, vm.src_table, vm.ref,
         vm.source_url, vm.pulled_at, l.method, true
  from vm join records.place_links l on l.src_table = vm.src_table and l.ref = vm.ref
  cross join lateral (values ('name', vm.name), ('street', vm.street), ('city', vm.city), ('state', vm.state),
                             ('zip', vm.zip), ('country', vm.country), ('arena', vm.arena)) f(k, v)
  where nullif(trim(f.v), '') is not null and l.method not like 'same event page in %'
  on conflict do nothing;
  get diagnostics n_vals = row_count;

  create temp table pn on commit drop as
    select n.pid, n.nm, t.town
    from (select records.place_of(entity_id) pid, value_key nm from records.field_values
          where entity_kind = 'place' and field_key = 'name' group by 1, 2) n
    join records.place_town t on t.place_id = n.pid;
  create index on pn (town);
  analyze pn;
  insert into records.place_merge_review (place_a, place_b, score, status)
  select a.pid, b.pid, max(round(public.similarity(a.nm, b.nm)::numeric, 2)),
         case when max(public.similarity(a.nm, b.nm)) >= auto_min then 'auto_merged' else 'review' end
  from pn a join pn b on b.town = a.town and a.pid < b.pid
  where public.similarity(a.nm, b.nm) >= rev_min
  group by a.pid, b.pid
  on conflict do nothing;
  get diagnostics n_merge = row_count;
  update records.places p set merged_into = m.place_a from records.place_merge_review m
   where m.status = 'auto_merged' and p.id = m.place_b and p.merged_into is null;
  update records.places c set merged_into = records.place_of(c.merged_into)  -- keep every merge one step from its root
   where c.merged_into is not null and records.place_of(c.merged_into) <> c.merged_into;

  return jsonb_build_object('new_places', n_new, 'links', n_links, 'events_filled_from_other_source', n_event_fill,
                            'values_added', n_vals, 'merge_pairs', n_merge);
end $$;

-- Each place's town (most-sourced city + state), used to keep merges inside one town.
create view records.place_town as
select distinct on (pid) pid place_id, town from (
  select coalesce(p.merged_into, p.id) pid, c.value_key || '|' || coalesce(st.value, '') town, count(*) n
  from records.field_values c join records.places p on p.id = c.entity_id
  left join records.field_values st on st.entity_kind = 'place' and st.entity_id = c.entity_id
   and st.field_key = 'state' and st.src_table = c.src_table and st.ref = c.ref
  where c.entity_kind = 'place' and c.field_key = 'city' group by 1, 2) t
order by pid, n desc;

-- The value shown first for each place field, picked by that field's rule in records.pick_rules.
-- Every other value stays in records.field_values and is shown as "other sources say".
create view records.place_best as
with v as (
  select coalesce(p.merged_into, p.id) place_id, fv.*, coalesce(t1.trust, t2.trust, 0.5) trust
  from records.field_values fv join records.places p on p.id = fv.entity_id
  left join records.source_trust t1 on t1.source = fv.source and t1.field_key = fv.field_key
  left join records.source_trust t2 on t2.source = fv.source and t2.field_key = '*'
  where fv.entity_kind = 'place'
), g as (
  select place_id, field_key, value_key,
         mode() within group (order by value) value,
         (array_agg(source order by trust desc, pulled_at desc nulls last))[1] source,
         (array_agg(source_url order by trust desc, pulled_at desc nulls last))[1] source_url,
         count(distinct source)::numeric n_sources, max(trust) trust, max(pulled_at) latest,
         max(length(value))::numeric len, bool_or(is_public_record) is_public_record
  from v group by 1, 2, 3
), ranked as (
  select g.*, r.rule, count(*) over (partition by g.place_id, g.field_key) n_values,
         row_number() over (partition by g.place_id, g.field_key order by
           case r.rule when 'most_trusted' then g.trust when 'most_sources' then g.n_sources when 'longest' then g.len
                       else extract(epoch from g.latest) end desc nulls last,
           case r.then_by when 'most_trusted' then g.trust when 'most_sources' then g.n_sources when 'longest' then g.len
                          else extract(epoch from g.latest) end desc nulls last,
           g.trust desc, g.n_sources desc) rk
  from g left join records.pick_rules r on r.entity_kind = 'place' and r.field_key = g.field_key
)
select place_id, field_key, value, source, source_url, latest pulled_at, n_sources::int n_sources,
       n_values::int n_values, rule, is_public_record from ranked where rk = 1;

-- One row per place: the full card the app shows, plus how many source rows (events) point at it.
create view records.place_card as
with b as (select place_id, jsonb_object_agg(field_key, value) o from records.place_best group by 1),
lr as (select coalesce(p.merged_into, p.id) place_id, count(*) n
       from records.place_links l join records.places p on p.id = l.place_id group by 1)
select p.id place_id, b.o ->> 'name' name, b.o ->> 'street' street, b.o ->> 'city' city, b.o ->> 'state' state,
       b.o ->> 'zip' zip, b.o ->> 'country' country, b.o ->> 'arena' arena, coalesce(lr.n, 0) linked_rows,
       array(select f.field_key from records.fields f where f.entity_kind = 'place' and f.needed_for_complete
             and not coalesce(b.o ? f.field_key, false) order by f.sort) missing
from records.places p left join b on b.place_id = p.id left join lr on lr.place_id = p.id
where p.merged_into is null;

-- Every event row from every source with the full address of its place (the cross-source fill).
create view records.event_place as
select l.src_table, l.ref, l.source, l.method link_method, l.score link_score, c.*
from records.place_links l join records.places p on p.id = l.place_id
join records.place_card c on c.place_id = coalesce(p.merged_into, p.id);

-- The missing-fields list. The app shows each open ask to the person in ask_who, with the suggestion
-- (if any) as a one-tap answer. Answers are member-added facts; public-record values are never hidden.
create table records.asks (
  id bigint generated always as identity primary key, entity_kind text not null, entity_ref text not null,
  field_key text not null, ask_who text not null, prompt text,
  status text not null default 'open' check (status in ('open', 'answered', 'filled_by_source', 'closed')),
  suggestion text, suggestion_ref text, suggestion_basis text, suggestion_score numeric, suggested_by text,
  answer text, answered_by text, answered_at timestamptz, created_at timestamptz not null default now(),
  unique (entity_kind, entity_ref, field_key));
create index asks_open on records.asks (entity_kind, field_key) where status = 'open';

create function records.refresh_asks() returns jsonb language plpgsql as $$
declare n_place int; n_event int; n_closed int; min_share numeric; min_events numeric;
begin
  select value into min_share from records.settings where key = 'suggest_min_share';
  select value into min_events from records.settings where key = 'suggest_min_events';
  create temp table pc on commit drop as select * from records.place_card;  -- read the view once
  create index on pc (place_id);
  insert into records.asks (entity_kind, entity_ref, field_key, ask_who, prompt)
  select 'place', c.place_id::text, f.field_key, f.ask_who, f.ask_prompt
  from pc c join records.fields f on f.entity_kind = 'place' and f.field_key = any (c.missing)
  where f.ask_who <> 'nobody'
  on conflict do nothing;
  get diagnostics n_place = row_count;

  -- Events no source places anywhere: ask the producer, and suggest the usual venue in that town.
  create temp table mentions on commit drop as select * from records.venue_mentions;
  with unplaced as (
    select m.* from mentions m
    where not exists (select 1 from records.place_links l where l.src_table = m.src_table and l.ref = m.ref)
  ), sib as (  -- the same event name + date in another source already has a venue
    select distinct on (u.src_table, u.ref) u.src_table, u.ref, c.place_id, c.name, o.source
    from unplaced u join mentions o on o.event_name_key = u.event_name_key and (o.src_table, o.ref) <> (u.src_table, u.ref)
    join records.place_links l on l.src_table = o.src_table and l.ref = o.ref
    join records.places p on p.id = l.place_id join pc c on c.place_id = coalesce(p.merged_into, p.id)
    where c.name is not null order by u.src_table, u.ref, l.score desc
  ), town as (
    select lower(c.city) || '|' || coalesce(c.state, '') town, c.place_id, c.name, c.linked_rows,
           sum(c.linked_rows) over (partition by lower(c.city) || '|' || coalesce(c.state, '')) town_rows,
           row_number() over (partition by lower(c.city) || '|' || coalesce(c.state, '') order by c.linked_rows desc) rk
    from pc c where c.city is not null and c.name is not null
  )
  insert into records.asks (entity_kind, entity_ref, field_key, ask_who, prompt, suggestion, suggestion_ref,
                            suggestion_basis, suggestion_score, suggested_by)
  select 'event', u.src_table || ':' || u.ref, 'venue', 'producer', 'Where was ' || coalesce(u.event_name, 'this event') || ' held?',
         coalesce(sb.name, t.name), coalesce(sb.place_id, t.place_id)::text,
         case when sb.name is not null then sb.source || ' lists the same event (same name and date) at ' || sb.name
              when t.name is not null then t.linked_rows || ' of ' || t.town_rows || ' events we know of in ' || u.city
              || ' were at ' || t.name end,
         case when sb.name is not null then 0.9 else round(t.linked_rows / nullif(t.town_rows, 0), 2) end,
         case when sb.name is not null then 'rule: same event in another source'
              when t.name is not null then 'rule: usual venue in town' end
  from unplaced u
  left join sib sb on sb.src_table = u.src_table and sb.ref = u.ref
  left join town t on t.rk = 1 and t.town = lower(u.city) || '|' || coalesce(u.state, '')
   and t.linked_rows >= min_events and t.linked_rows / nullif(t.town_rows, 0) >= min_share
  on conflict do nothing;
  get diagnostics n_event = row_count;

  update records.asks a set status = 'filled_by_source'
  where a.status = 'open' and (
    (a.entity_kind = 'place' and exists (select 1 from pc c
       where c.place_id = records.place_of(a.entity_ref::bigint) and not a.field_key = any (c.missing)))
    or (a.entity_kind = 'event' and exists (select 1 from records.place_links l
       where l.src_table || ':' || l.ref = a.entity_ref)));
  get diagnostics n_closed = row_count;
  return jsonb_build_object('place_asks_added', n_place, 'event_asks_added', n_event, 'asks_filled_by_source', n_closed);
end $$;

-- An answer from the app. Owner answers get owner trust, others member trust (both editable in records.source_trust).
create function records.answer_ask(p_ask bigint, p_answer text, p_by text, p_is_owner boolean)
returns void language plpgsql as $$
declare a records.asks; pid bigint;
begin
  select * into a from records.asks where id = p_ask and status = 'open' for update;
  if a.id is null then raise exception 'ask % is not open', p_ask; end if;
  if exists (select 1 from records.fields f where f.entity_kind = a.entity_kind and f.field_key = a.field_key
             and f.valid_pattern is not null and p_answer !~ f.valid_pattern) then
    raise exception 'answer does not look like a % (%)', a.field_key, p_answer;
  end if;
  if a.entity_kind = 'place' then
    pid := records.place_of(a.entity_ref::bigint);
  elsif a.entity_kind = 'event' and a.field_key = 'venue' then
    pid := coalesce((select records.place_of(place_id) from records.place_keys
                     where key like 'n|' || records.name_key(p_answer) || '|%' limit 1),
                    case when a.suggestion = p_answer then a.suggestion_ref::bigint end);
    if pid is null then
      insert into records.places default values returning id into pid;
      insert into records.place_keys (key, place_id, kind)
      values ('n|' || records.name_key(p_answer) || '||', pid, 'name') on conflict do nothing;
    end if;
    insert into records.place_links (src_table, ref, source, place_id, method, score)
    values (split_part(a.entity_ref, ':', 1), substr(a.entity_ref, length(split_part(a.entity_ref, ':', 1)) + 2),
            case when p_is_owner then 'owner' else 'member' end, pid, 'answered ask', 1.0)
    on conflict do nothing;
  end if;
  insert into records.field_values (entity_kind, entity_id, field_key, value, value_key, source, src_table, ref,
                                    method, is_public_record, added_by)
  values ('place', pid, case when a.entity_kind = 'event' then 'name' else a.field_key end, p_answer,
          coalesce(records.name_key(p_answer), lower(p_answer)), case when p_is_owner then 'owner' else 'member' end,
          'records.asks', a.id::text, 'answered ask', false, p_by)
  on conflict do nothing;
  update records.asks set status = 'answered', answer = p_answer, answered_by = p_by, answered_at = now() where id = a.id;
end $$;
