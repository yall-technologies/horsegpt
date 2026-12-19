-- Corral W15 (Phase 3 Track A), SO-15: people search finds real members as you type.
--   Every word typed must match (name, name they compete under, @handle or member number); no loose guesses from one
--   stray word. Results are ranked by connection: connected, people I follow, people who follow me, then exact
--   @handle, then name starts with the words, then name. Pages rank the ones I follow first, then verified.
--   How many results: new setting social_search_results (the old fixed 50 ceiling stays as the outer bound).
--   The under-18 rule in member search is unchanged (Kinnon's open pick on minors' names is left as it is).
-- Additive only (same signatures). Undo: supabase/undo/UNDO_20261219110500_*.sql puts back the earlier bodies.

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, label, category, unit) values
  ('social_search_results', '20'::jsonb, false, false, 'Most people or pages one search shows.', 'integer', 5, 50, 'Search results', 'Social', 'results')
on conflict (key) do nothing;

create or replace function horsegpt.member_search_handles(p_q text, p_limit integer default 20)
  returns table (user_id uuid, member_no bigint, display_name text, roles text[], city text, residence_state text,
                 photo_path text, public_handle text, full_name text, is_test boolean)
  language plpgsql stable security definer set search_path = '' as $$
declare
  v_q text := lower(btrim(regexp_replace(coalesce(p_q, ''), '^@', '')));
  v_words text[];
  v_me uuid := (select auth.uid());
  v_cap int := least(coalesce(p_limit, 50), coalesce(horsegpt.social_setting_int('social_search_results'), 20), 50);
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if char_length(v_q) < 2 then return; end if;
  v_words := regexp_split_to_array(v_q, '\s+');
  return query
    with hits as materialized (
      select a.user_id, a.first_name, a.last_name, a.adult_on, a.public_handle, a.is_test,
             lower(a.first_name || ' ' || a.last_name) as full_l
      from horsegpt.accounts a
      where a.status = 'active' and a.user_id <> v_me
        and (a.member_no::text = v_q
             or not exists (select 1 from unnest(v_words) w
                            where position(w in lower(a.first_name || ' ' || a.last_name || ' ' || coalesce(a.competes_as, '') || ' ' || coalesce(a.public_handle, ''))) = 0)))
    , ok as (
      select h.*,
             horsegpt.is_connected(v_me, h.user_id) as conn,
             exists (select 1 from horsegpt.follows f where f.follower = v_me and f.target_kind = 'member' and f.target_id = h.user_id) as i_follow,
             exists (select 1 from horsegpt.follows f where f.follower = h.user_id and f.target_kind = 'member' and f.target_id = v_me) as follows_me
      from hits h
      where not horsegpt.blocked_either(h.user_id)
        and (h.adult_on is null or h.adult_on <= current_date or horsegpt.is_connected(v_me, h.user_id)))
    , ranked as (
      select ok.*, row_number() over (order by ok.conn desc, ok.i_follow desc, ok.follows_me desc,
                                               (lower(coalesce(ok.public_handle, '')) = v_q) desc,
                                               (ok.full_l like v_q || '%') desc, ok.first_name, ok.last_name) as rk
      from ok)
    select c.user_id, c.member_no, c.display_name, c.roles, c.city, c.residence_state, c.photo_path,
           r.public_handle,
           case when r.is_test then r.first_name || ' ' || r.last_name end,
           r.is_test
    from ranked r, lateral horsegpt.member_card(r.user_id) c
    where r.rk <= greatest(1, v_cap)
    order by r.rk;
end $$;

create or replace function horsegpt.page_search(p_q text, p_kinds text[] default null, p_state text default null, p_limit integer default 20)
  returns table (id uuid, kind text, slug text, name text, city text, state text, photo_path text, claim_status text,
                 verified boolean, disambiguation text)
  language sql stable set search_path = '' as $$
  with q as (select lower(btrim(coalesce(p_q, ''))) as v)
  select p.id, p.kind::text, p.slug, p.name, p.city, p.state, p.photo_path, p.claim_status, p.verified_at is not null,
         p.disambiguation
  from horsegpt.profiles p, q
  where char_length(q.v) >= 2
    and not exists (select 1 from unnest(regexp_split_to_array(q.v, '\s+')) w
                    where position(w in lower(p.name || ' ' || coalesce(p.city, '') || ' ' || coalesce(p.disambiguation, ''))) = 0)
    and not p.is_minor
    and (p_kinds is null or p.kind::text = any (p_kinds))
    and (p_state is null or p.state = upper(p_state))
  order by exists (select 1 from horsegpt.follows f where f.follower = (select auth.uid()) and f.target_kind = 'profile' and f.target_id = p.id) desc,
           (lower(p.name) like q.v || '%') desc, (p.verified_at is not null) desc, p.name
  limit greatest(1, least(coalesce(p_limit, 50), coalesce(horsegpt.social_setting_int('social_search_results'), 20), 50));
$$;
