-- When a search finds nothing, look for the closest spelling among the names this member may see (SAAS-216).
-- Nothing that works today changes: the search functions stay as they are and are asked again with the corrected words.
-- Undo: supabase/undo/UNDO_20261224188000_horsegpt_search_spelling.sql

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('search_spelling_closeness', '30'::jsonb, false, false, 'When a search finds nothing, the closest spelling at or above this is tried. Higher is stricter.', 'integer', 30, 90, null, false, 'How close a spelling must be', 'Search', 'percent')
on conflict (key) do nothing;

insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'app-shell', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key = 'search_spelling_closeness'
on conflict (key) do nothing;

-- Words as they are compared: lower case, plain letters, single spaces.
create or replace function horsegpt.search_norm(t text)
returns text language sql immutable parallel safe set search_path = '' as $$
  select btrim(regexp_replace(translate(lower(coalesce(t, '')), 'àáâãäåçèéêëìíîïñòóôõöùúûüýÿ', 'aaaaaaceeeeiiiinooooouuuuyy'), '[^a-z0-9]+', ' ', 'g'))
$$;

-- The typed words put right from a list of close names, best first, or the closest whole name. At most three to try.
create or replace function horsegpt.spelling_fix(p_q text, p_names text[], p_min real)
returns text[] language sql immutable set search_path = '' as $$
  with q as (select horsegpt.search_norm(p_q) q),
  names as (select horsegpt.search_norm(x.n) n, x.at from unnest(p_names) with ordinality x(n, at)),
  words as (select n, at, string_to_array(n, ' ') w from names),
  -- every word of those names, and every two words next to each other, so "firewaterflit" can become "firewater flit"
  vocab as (
    select v, count(*) c from (
      select w[i] v from words, generate_subscripts(w, 1) i
      union all select w[i] || ' ' || w[i + 1] from words, generate_subscripts(w, 1) i where w[i + 1] is not null) x
    group by v),
  typed as (select t, i from q, unnest(string_to_array(q.q, ' ')) with ordinality x(t, i)),
  fixed as (
    select string_agg(coalesce(b.v, typed.t), ' ' order by typed.i) f from typed left join lateral (
      select vocab.v from vocab
      where extensions.similarity(typed.t, replace(vocab.v, ' ', '')) >= p_min
      order by vocab.v = typed.t desc, extensions.similarity(typed.t, replace(vocab.v, ' ', '')) desc,
               abs(length(vocab.v) - length(typed.t)), vocab.c desc, vocab.v
      limit 1) b on true),
  tries as (
    select n t, 1 o, at from names, q where replace(n, ' ', '') = replace(q.q, ' ', '')
    union all select n, case when array_length(string_to_array(n, ' '), 1) = array_length(string_to_array(q.q, ' '), 1) then 2 else 4 end, at
      from names, q where at = 1
    union all select f, 3, 1 from fixed)
  select coalesce(array_agg(x.t order by x.o, x.at), '{}') from (
    select t, min(o) o, min(at) at from tries, q where t <> '' and t <> q.q group by t order by 2, 3 limit 3) x
$$;

-- The Admin setting as a share. Members can't read settings themselves, only this one number.
create or replace function horsegpt.search_spelling_min()
returns real language sql stable security definer set search_path = '' as $$
  select (horsegpt.setting_int('search_spelling_closeness', 30) / 100.0)::real
$$;

-- Close spellings from horses, pages, events and ads the member can already open: row security decides, as in the searches.
create or replace function horsegpt.search_spelling(p_q text, p_kinds text[] default null)
returns text[] language sql stable set search_path = '' as $$
  with q as (select horsegpt.search_norm(left(p_q, 80)) q, horsegpt.search_spelling_min() m),
  names as (
    select a.name n from horsegpt.animals a where a.hidden_at is null and (p_kinds is null or 'horse' = any (p_kinds))
    union all select a.barn_name from horsegpt.animals a where a.hidden_at is null and a.barn_name is not null and (p_kinds is null or 'horse' = any (p_kinds))
    union all select p.name from horsegpt.profiles p where not p.is_minor and p.hidden_at is null and (p_kinds is null or 'page' = any (p_kinds))
    union all select x.n from horsegpt.events e, lateral (values (e.name), (e.venue), (e.city)) x(n)
      where e.status <> 'draft' and x.n is not null and (p_kinds is null or 'event' = any (p_kinds))
    union all select x.n from horsegpt.listings l, lateral (values (l.title), (l.breed), (l.sire), (l.dam)) x(n)
      where l.status = 'active' and l.expires_at > now() and x.n is not null and (p_kinds is null or 'listing' = any (p_kinds))),
  near as (
    select x.n from (select distinct n from names) x, q
    where extensions.word_similarity(q.q, horsegpt.search_norm(x.n)) >= q.m
    order by extensions.word_similarity(q.q, horsegpt.search_norm(x.n)) desc, extensions.similarity(q.q, horsegpt.search_norm(x.n)) desc, x.n
    limit 20)
  select horsegpt.spelling_fix(q.q, array(select n from near), q.m) from q
  where horsegpt.is_member() and length(q.q) >= 3
$$;

-- People are found by a close spelling too, but as the same member cards the search shows, so no name is given away.
create or replace function horsegpt.member_search_near(p_q text, p_limit integer default 20)
returns table(user_id uuid, member_no bigint, display_name text, roles text[], city text, residence_state text, photo_path text,
              public_handle text, full_name text, is_test boolean)
language plpgsql stable security definer set search_path = '' as $$
declare v_q text := horsegpt.search_norm(left(p_q, 80)); v_me uuid := (select auth.uid());
        v_min real := horsegpt.search_spelling_min();
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if char_length(v_q) < 3 then return; end if;
  return query
    with near as materialized (
      select a.user_id, a.first_name, a.last_name, a.adult_on, a.public_handle, a.is_test,
             greatest(extensions.similarity(v_q, horsegpt.search_norm(a.first_name || ' ' || a.last_name)),
                      extensions.similarity(v_q, horsegpt.search_norm(a.competes_as)),
                      extensions.similarity(v_q, horsegpt.search_norm(a.public_handle))) s
      from horsegpt.accounts a where a.status = 'active' and a.user_id <> v_me),
    ok as (
      select n.* from near n
      where n.s >= v_min and not horsegpt.blocked_either(n.user_id)
        and (n.adult_on is null or n.adult_on <= current_date or horsegpt.is_connected(v_me, n.user_id))
      order by n.s desc, n.first_name, n.last_name
      limit greatest(1, least(coalesce(p_limit, 20), 50)))
    select c.user_id, c.member_no, c.display_name, c.roles, c.city, c.residence_state, c.photo_path, ok.public_handle,
           case when ok.is_test then ok.first_name || ' ' || ok.last_name end, ok.is_test
    from ok, lateral horsegpt.member_card(ok.user_id) c
    order by ok.s desc, ok.first_name, ok.last_name;
end $$;

revoke all on function horsegpt.search_norm(text), horsegpt.spelling_fix(text, text[], real), horsegpt.search_spelling(text, text[]),
  horsegpt.member_search_near(text, integer), horsegpt.search_spelling_min() from public, anon;
grant execute on function horsegpt.search_norm(text), horsegpt.spelling_fix(text, text[], real), horsegpt.search_spelling(text, text[]),
  horsegpt.member_search_near(text, integer), horsegpt.search_spelling_min() to authenticated;
