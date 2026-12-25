-- Saved facts are found by name and by words through an index. Before, every question read the whole table and was cut off,
-- so the AI answered as if nothing was saved. Undo: supabase/undo/UNDO_20261223087700_horsegpt_saved_facts_search.sql

create index known_facts_words_idx on horsegpt.known_facts using gin
  (to_tsvector('pg_catalog.english'::regconfig, subject_ref || ' ' || replace(field, '_', ' ') || ' ' || value)) where status <> 'retired';

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('saved_facts_reach', '2000'::jsonb, false, false, 'How many saved facts one lookup may gather before it picks the best ones. Higher finds more for questions made of common words, and is slower.', 'integer', 100, 20000, null, false, 'Saved facts looked at per question', 'AI chat', 'facts')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'chat-ai', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key = 'saved_facts_reach'
on conflict (key) do nothing;

-- What may be shown about a saved fact, whoever asks. Members' own read rule and the AI's lookup now share this one rule:
-- nothing retired, no hidden person, horse, event or result, and nothing tied to a minor's rider profile.
create function horsegpt.known_fact_showable(p_status text, p_kind text, p_ref text, p_animal uuid, p_event uuid, p_rider uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_status <> 'retired'
    and (p_rider is null or not exists (select 1 from horsegpt.profiles p where p.id = p_rider and p.is_minor))
    and not horsegpt.is_suppressed('rider_profile', p_rider::text)
    and not (p_kind = 'person' and (horsegpt.is_suppressed('rider_name', p_ref) or horsegpt.is_suppressed('rider_profile', p_ref)))
    and not (p_kind = 'horse' and (horsegpt.is_suppressed('registry_horse', p_ref) or horsegpt.is_suppressed('horse_name', p_ref)
                                   or horsegpt.is_suppressed('animal', p_ref)))
    and not horsegpt.is_suppressed('animal', p_animal::text)
    and not (p_kind = 'event' and horsegpt.is_suppressed('event', p_ref))
    and not horsegpt.is_suppressed('event', p_event::text)
    and not (p_kind = 'result' and horsegpt.is_suppressed('result', p_ref));
$$;
revoke all on function horsegpt.known_fact_showable(text, text, text, uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function horsegpt.known_fact_showable(text, text, text, uuid, uuid, uuid) to service_role;
create or replace function horsegpt.known_fact_visible(p_status text, p_kind text, p_ref text, p_animal uuid, p_event uuid, p_rider uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and horsegpt.known_fact_showable(p_status, p_kind, p_ref, p_animal, p_event, p_rider);
$$;

-- Facts filed under a name the question says, facts holding all of its words, then facts holding at least two of them.
-- A question full of common words matches a big part of the table, so each kind stops after
-- the Admin setting saved_facts_reach and only those are sorted.
-- Best first: most words matched, then the thing the question names, then trust, then newest. Hidden facts are dropped.
-- A long message can't tie up the database: names of up to 10 words, in the first 400 words, and 12 search words.
create function horsegpt.saved_facts_for(p_question text, p_words text[], p_limit integer) returns setof horsegpt.known_facts
language plpgsql stable set search_path = '' as $$
declare v_words tsquery[]; v_all tsquery; v_two tsquery; v_names text[]; v_said text[]; v_reach integer := horsegpt.setting_int('saved_facts_reach');
  c_name constant integer := 10; c_read constant integer := 400; c_words constant integer := 12;
begin
  v_said := (regexp_split_to_array(btrim(regexp_replace(lower(p_question), '[^[:alnum:]'']+', ' ', 'g')), ' '))[1:c_read];
  select array_agg(distinct array_to_string(v_said[a:b], ' ')) into v_names
    from generate_subscripts(v_said, 1) a, lateral generate_series(a, least(a + c_name - 1, cardinality(v_said))) b;
  select array_agg(distinct x.q) into v_words
    from (select plainto_tsquery('pg_catalog.english'::regconfig, w) as q from unnest(p_words[1:c_words]) w) x where numnode(x.q) > 0;
  select string_agg('(' || q::text || ')', ' & ')::tsquery into v_all from unnest(v_words) q;
  select string_agg('(' || v_words[a]::text || ' & ' || v_words[b]::text || ')', ' | ')::tsquery into v_two
    from generate_subscripts(v_words, 1) a, generate_subscripts(v_words, 1) b where a < b;
  return query
  with found as (
    (select f.id, true as named from horsegpt.known_facts f where lower(f.subject_ref) = any (v_names) and f.status <> 'retired' limit v_reach)
    union all
    (select f.id, false from horsegpt.known_facts f
      where to_tsvector('pg_catalog.english'::regconfig, f.subject_ref || ' ' || replace(f.field, '_', ' ') || ' ' || f.value) @@ v_all
        and f.status <> 'retired' limit v_reach)
    union all
    (select f.id, false from horsegpt.known_facts f
      where to_tsvector('pg_catalog.english'::regconfig, f.subject_ref || ' ' || replace(f.field, '_', ' ') || ' ' || f.value) @@ v_two
        and f.status <> 'retired' limit v_reach)
  ), once as (select x.id, bool_or(x.named) as named from found x group by x.id)
  select (r.f).* from (select f from once o join horsegpt.known_facts f on f.id = o.id
    cross join lateral (select to_tsvector('pg_catalog.english'::regconfig, f.subject_ref || ' ' || replace(f.field, '_', ' ') || ' ' || f.value) as v offset 0) t
    cross join lateral (select count(*) as n from unnest(v_words) w where t.v @@ w) m
   order by m.n desc, o.named desc, f.trust_level desc, f.last_confirmed_at desc offset 0) r
   where horsegpt.known_fact_showable((r.f).status, (r.f).subject_kind, (r.f).subject_ref, (r.f).animal_id, (r.f).event_id, (r.f).rider_profile_id)
   limit p_limit;
end $$;
revoke all on function horsegpt.saved_facts_for(text, text[], integer) from public, anon, authenticated;
grant execute on function horsegpt.saved_facts_for(text, text[], integer) to service_role;
