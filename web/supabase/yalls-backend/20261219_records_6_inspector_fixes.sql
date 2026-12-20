-- Add-only (Dec 19 2026): complete records, part 6. Fixes from the inspector's review of PR 28.
-- 1) No bare numbers left in the fill job: the street-link score, the same-event suggestion score and the
--    trust for a source with no trust row now live in records.settings (Admin Studio edits them).
-- 2) The event venue question is built from records.fields (one place to change the wording).
-- 3) A venue name with no town never links to a place that has a town (new place + review row), and
--    answer_ask only reuses a place in the event's own town; an answer with no town gets a name-only place
--    and a review row, never a link to a same-named place somewhere else. Link score = owner/member trust.
-- 4) refresh_places and refresh_asks can run more than once in one transaction (temp tables cleared first).
-- 5) Nobody but the server can read or call records or ident (the app calls answer_ask from server.ts only,
--    after its own owner check).
-- Every function here replaces one from part 3 with the same name and arguments; live bodies of parts 1-5
-- match the repo files apart from comments (checked Dec 19 with md5 of the comment-stripped bodies).
-- Writes only inside schema records. Undo: UNDO_20261219_records_6_inspector_fixes.sql.

insert into records.settings (key, value, note) values
  ('place_street_link_score', 0.95, 'link score when a source row matches a place by street and town (not name)'),
  ('sibling_suggest_score', 0.90, 'score of a suggested venue when another source lists the same event name and date there'),
  ('unknown_source_trust', 0.50, 'trust used for a source that has no row in records.source_trust')
on conflict (key) do nothing;

create or replace function records.refresh_places() returns jsonb language plpgsql as $$
declare r record; pid bigint; n_new int := 0; n_links int; n_event_fill int; n_vals int; n_merge int;
        auto_min numeric; rev_min numeric; street_score numeric; mth text;
begin
  select value into auto_min from records.settings where key = 'place_auto_link_min';
  select value into rev_min from records.settings where key = 'place_review_min';
  select value into street_score from records.settings where key = 'place_street_link_score';
  drop table if exists pg_temp.allm, pg_temp.vm, pg_temp.pn, pg_temp.towned, pg_temp.keymap;  -- re-runnable in one transaction
  create temp table allm on commit drop as
    select m.*, records.name_town_key(m.name, m.city, m.state) nk, records.street_town_key(m.street, m.city, m.state) sk
    from records.venue_mentions m;
  create temp table vm on commit drop as
    select * from allm m
    where not exists (select 1 from records.place_links l where l.src_table = m.src_table and l.ref = m.ref);
  create index on allm (event_url_key); create index on allm (event_name_key);
  analyze allm; analyze vm;
  -- Places that have a town, however they got it (a town key, a city value from any source or answer, or a
  -- merge into a place that has one). A name with no town never reuses one of these (it could be any town).
  -- Its old town-less key stays on file but is ignored, so nothing is deleted here.
  create temp table towned on commit drop as
    select records.place_of(place_id) place_id from records.place_keys where split_part(key, '|', 3) <> ''
    union select records.place_of(entity_id) from records.field_values
     where entity_kind = 'place' and field_key = 'city' and nullif(trim(value), '') is not null;
  create index on towned (place_id);
  create temp table keymap (nk text, sk text, place_id bigint, method text) on commit drop;
  for r in select distinct nk, sk from vm where coalesce(nk, sk) is not null loop
    select k.place_id, case k.kind when 'name' then 'same venue name and town' else 'same street and town' end
      into pid, mth
    from records.place_keys k
    where k.key in (r.nk, r.sk)
      and not (k.key = r.nk and r.nk like '%||%' and records.place_of(k.place_id) in (select place_id from towned))
    order by k.kind limit 1;
    if pid is null then
      insert into records.places default values returning id into pid; n_new := n_new + 1;
      mth := case when r.nk like '%||%' and r.sk is null then 'venue name only (no town)' else 'same venue name and town' end;
      if mth = 'venue name only (no town)' then  -- same name elsewhere: Admin review, never a link
        insert into records.place_merge_review (place_a, place_b, score, status)
        select distinct least(pid, records.place_of(k.place_id)), greatest(pid, records.place_of(k.place_id)), rev_min, 'review'
        from records.place_keys k
        where k.key like split_part(r.nk, '|', 1) || '|' || split_part(r.nk, '|', 2) || '|%'
          and records.place_of(k.place_id) <> pid
        on conflict do nothing;
      end if;
    end if;
    insert into records.place_keys (key, place_id, kind)  -- a key already held by another place stays with it
    select k, pid, kd from (values (r.nk, 'name'), (r.sk, 'street')) v(k, kd) where k is not null on conflict do nothing;
    insert into keymap values (r.nk, r.sk, pid, mth);
  end loop;

  insert into records.place_links (src_table, ref, source, place_id, method, score)
  select distinct on (vm.src_table, vm.ref) vm.src_table, vm.ref, vm.source, km.place_id, km.method,
         case km.method when 'same street and town' then street_score else 1.0 end
  from vm join keymap km on km.nk is not distinct from vm.nk and km.sk is not distinct from vm.sk
  order by vm.src_table, vm.ref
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

create or replace view records.place_best as
with v as (
  select coalesce(p.merged_into, p.id) place_id, fv.*, coalesce(t1.trust, t2.trust, (select value from records.settings where key = 'unknown_source_trust')) trust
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

create or replace function records.refresh_asks() returns jsonb language plpgsql as $$
declare n_place int; n_event int; n_closed int; min_share numeric; min_events numeric; sib_score numeric;
        ev_prompt text; ev_who text;
begin
  select value into min_share from records.settings where key = 'suggest_min_share';
  select value into min_events from records.settings where key = 'suggest_min_events';
  select value into sib_score from records.settings where key = 'sibling_suggest_score';
  select coalesce(ask_prompt, label), ask_who into ev_prompt, ev_who
    from records.fields where entity_kind = 'event' and field_key = 'venue';
  drop table if exists pg_temp.pc, pg_temp.mentions;  -- re-runnable in one transaction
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
  select 'event', u.src_table || ':' || u.ref, 'venue', ev_who, coalesce(u.event_name || ': ', '') || ev_prompt,
         coalesce(sb.name, t.name), coalesce(sb.place_id, t.place_id)::text,
         case when sb.name is not null then sb.source || ' lists the same event (same name and date) at ' || sb.name
              when t.name is not null then t.linked_rows || ' of ' || t.town_rows || ' events we know of in ' || u.city
              || ' were at ' || t.name end,
         case when sb.name is not null then sib_score else round(t.linked_rows / nullif(t.town_rows, 0), 2) end,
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

-- An answer from the app (server.ts only, after its owner check). Link score is owner_answer_trust or
-- member_answer_trust from records.settings.
create or replace function records.answer_ask(p_ask bigint, p_answer text, p_by text, p_is_owner boolean)
returns void language plpgsql security definer set search_path = records, pg_temp as $$
declare a records.asks; pid bigint; trust numeric; who text; st text; rf text; ev_city text; ev_state text; k text;
begin
  select * into a from records.asks where id = p_ask and status = 'open' for update;
  if a.id is null then raise exception 'ask % is not open', p_ask; end if;
  p_answer := nullif(trim(p_answer), '');
  if p_answer is null or p_answer !~ '[[:alnum:]]' then raise exception 'answer has no letters or digits'; end if;
  if exists (select 1 from records.fields f where f.entity_kind = a.entity_kind and f.field_key = a.field_key
             and f.valid_pattern is not null and p_answer !~ f.valid_pattern) then
    raise exception 'answer does not look like a % (%)', a.field_key, p_answer;
  end if;
  who := case when p_is_owner then 'owner' else 'member' end;
  select value into trust from records.settings where key = who || '_answer_trust';
  if a.entity_kind = 'place' then
    pid := records.place_of(a.entity_ref::bigint);
  elsif a.entity_kind = 'event' and a.field_key = 'venue' then
    st := split_part(a.entity_ref, ':', 1);
    rf := substr(a.entity_ref, length(st) + 2);
    if a.suggestion_ref is not null and records.name_key(a.suggestion) = records.name_key(p_answer) then
      pid := records.place_of(a.suggestion_ref::bigint);   -- the one-tap "yes" on our suggestion
    else
      select m.city, m.state into ev_city, ev_state from records.venue_mentions m
       where m.src_table = st and m.ref = rf limit 1;
      ev_city := nullif(trim(ev_city), '');
      k := records.name_town_key(p_answer, ev_city, ev_state);
      if ev_city is not null then  -- reuse only the exact name + town key
        pid := (select records.place_of(place_id) from records.place_keys where key = k);
      end if;
      if pid is null then
        insert into records.places default values returning id into pid;
        insert into records.place_keys (key, place_id, kind) values (k, pid, 'name') on conflict do nothing;
      end if;
      if ev_city is null then  -- no town: same-named places elsewhere go to review, never linked
        insert into records.place_merge_review (place_a, place_b, score, status)
        select distinct least(pid, records.place_of(pk.place_id)), greatest(pid, records.place_of(pk.place_id)),
               trust, 'review'
        from records.place_keys pk
        where pk.key like 'n|' || records.name_key(p_answer) || '|%' and records.place_of(pk.place_id) <> pid
        on conflict do nothing;
      end if;
    end if;
    insert into records.place_links (src_table, ref, source, place_id, method, score)
    values (st, rf, who, pid, 'answered ask', trust)
    on conflict do nothing;
  end if;
  insert into records.field_values (entity_kind, entity_id, field_key, value, value_key, source, src_table, ref,
                                    method, is_public_record, added_by)
  values ('place', pid, case when a.entity_kind = 'event' then 'name' else a.field_key end, p_answer,
          coalesce(records.name_key(p_answer), lower(p_answer)), who, 'records.asks', a.id::text,
          'answered ask', false, p_by)
  on conflict do nothing;
  update records.asks set status = 'answered', answer = p_answer, answered_by = p_by, answered_at = now() where id = a.id;
end $$;

-- Lock both schemas to the server. Supabase gives new functions to public by default; take that back.
do $$
declare s text; r text;
begin
  foreach s in array array['records', 'ident'] loop
    continue when not exists (select 1 from pg_namespace where nspname = s);
    execute format('revoke all on schema %I from public', s);
    execute format('revoke all on all tables in schema %I from public', s);
    execute format('revoke all on all functions in schema %I from public', s);
    execute format('alter default privileges in schema %I revoke execute on functions from public', s);
    foreach r in array array['anon', 'authenticated'] loop
      continue when not exists (select 1 from pg_roles where rolname = r);
      execute format('revoke all on schema %I from %I', s, r);
      execute format('revoke all on all tables in schema %I from %I', s, r);
      execute format('revoke all on all functions in schema %I from %I', s, r);
    end loop;
    if exists (select 1 from pg_roles where rolname = 'service_role') then
      execute format('grant usage on schema %I to service_role', s);
    end if;
  end loop;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function records.answer_ask(bigint, text, text, boolean) to service_role;
    grant select on records.asks, records.place_card, records.event_place to service_role;
  end if;
end $$;
