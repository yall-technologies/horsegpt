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

-- Facts filed under a name the question says, facts holding all of its words, then facts holding at least two of them.
-- A question full of common words matches a big part of the table, so each kind stops after
-- the Admin setting saved_facts_reach and only those are sorted.
-- Best first: most words matched, then the thing the question names, then trust, then newest.
create function horsegpt.saved_facts_for(p_question text, p_words text[], p_limit integer) returns setof horsegpt.known_facts
language plpgsql stable set search_path = '' as $$
declare v_words tsquery[]; v_all tsquery; v_two tsquery; v_names text[]; v_said text[]; v_reach integer := horsegpt.setting_int('saved_facts_reach');
begin
  v_said := regexp_split_to_array(btrim(regexp_replace(lower(p_question), '[^[:alnum:]'']+', ' ', 'g')), ' ');
  select array_agg(distinct array_to_string(v_said[a:b], ' ')) into v_names
    from generate_subscripts(v_said, 1) a, lateral generate_series(a, cardinality(v_said)) b;
  select array_agg(distinct x.q) into v_words
    from (select plainto_tsquery('pg_catalog.english'::regconfig, w) as q from unnest(p_words) w) x where numnode(x.q) > 0;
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
  select f.* from once o join horsegpt.known_facts f on f.id = o.id
    cross join lateral (select to_tsvector('pg_catalog.english'::regconfig, f.subject_ref || ' ' || replace(f.field, '_', ' ') || ' ' || f.value) as v offset 0) t
    cross join lateral (select count(*) as n from unnest(v_words) w where t.v @@ w) m
   order by m.n desc, o.named desc, f.trust_level desc, f.last_confirmed_at desc
   limit p_limit;
end $$;
revoke all on function horsegpt.saved_facts_for(text, text[], integer) from public, anon, authenticated;
grant execute on function horsegpt.saved_facts_for(text, text[], integer) to service_role;
