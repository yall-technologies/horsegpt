-- Undo 20261219110500 (Corral W15). Puts back the earlier member_search_handles and page_search (baseline) and
-- removes the search results setting.
begin;
CREATE OR REPLACE FUNCTION "horsegpt"."member_search_handles"("p_q" "text", "p_limit" integer DEFAULT 20) RETURNS TABLE("user_id" "uuid", "member_no" bigint, "display_name" "text", "roles" "text"[], "city" "text", "residence_state" "text", "photo_path" "text", "public_handle" "text", "full_name" "text", "is_test" boolean)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare v_q text := lower(btrim(regexp_replace(coalesce(p_q, ''), '^@', ''))); v_me uuid := (select auth.uid());
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if char_length(v_q) < 2 then return; end if;
  return query
    with hits as materialized (
      select a.user_id, a.first_name, a.last_name, a.adult_on, a.public_handle, a.is_test from horsegpt.accounts a
      where a.status = 'active' and a.user_id <> v_me
        and (position(v_q in lower(a.first_name || ' ' || a.last_name)) > 0
             or position(v_q in lower(coalesce(a.competes_as, ''))) > 0
             or position(v_q in lower(coalesce(a.public_handle, ''))) > 0
             or a.member_no::text = v_q))
    , ok as (
      select h.* from hits h
      where not horsegpt.blocked_either(h.user_id)
        and (h.adult_on is null or h.adult_on <= current_date or horsegpt.is_connected(v_me, h.user_id))
      order by h.first_name, h.last_name
      limit greatest(1, least(coalesce(p_limit, 20), 50)))
    select c.user_id, c.member_no, c.display_name, c.roles, c.city, c.residence_state, c.photo_path,
           ok.public_handle,
           case when ok.is_test then ok.first_name || ' ' || ok.last_name end,
           ok.is_test
    from ok, lateral horsegpt.member_card(ok.user_id) c
    order by ok.first_name, ok.last_name;
end $$;


ALTER FUNCTION "horsegpt"."member_search_handles"("p_q" "text", "p_limit" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "horsegpt"."memory_add"("p_body" "text", "p_source_conversation" "uuid" DEFAULT NULL::"uuid") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare v_link uuid := horsegpt_lockbox.my_link(); v_id uuid;
begin
  if v_link is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not coalesce((select s.memory_on from horsegpt_lockbox.user_settings s where s.link_id = v_link), true) then
    raise exception 'HG_MEMORY_OFF: memory is switched off' using errcode = '22023';
  end if;
  if p_source_conversation is not null and not exists (
      select 1 from horsegpt_lockbox.conversations c
      where c.id = p_source_conversation and c.link_id = v_link and not c.is_temporary) then
    raise exception 'HG_NOT_SAVED: temporary or unknown chats are not remembered' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt_lockbox.memory_items m where m.link_id = v_link) >= 200 then
    raise exception 'HG_MEMORY_FULL: 200 notes at most; delete some first' using errcode = '54000';
  end if;
  insert into horsegpt_lockbox.memory_items (link_id, body, source_conversation)
  values (v_link, btrim(p_body), p_source_conversation) returning id into v_id;
  return v_id;
end $$;


ALTER FUNCTION "horsegpt"."memory_add"("p_body" "text", "p_source_conversation" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "horsegpt"."memory_clear"() RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare v_n int;
begin
  delete from horsegpt_lockbox.memory_items m where m.link_id = horsegpt_lockbox.my_link();
  get diagnostics v_n = row_count;
  return v_n;
end $$;


ALTER FUNCTION "horsegpt"."memory_clear"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "horsegpt"."memory_context"() RETURNS TABLE("body" "text")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select m.body from horsegpt_lockbox.memory_items m
  where m.link_id = horsegpt_lockbox.my_link()
    and coalesce((select s.memory_on from horsegpt_lockbox.user_settings s where s.link_id = m.link_id), true)
    and coalesce((select f.enabled from horsegpt.feature_switches f where f.key = 'memory'), true)
  order by m.created_at desc limit 200;
$$;
CREATE OR REPLACE FUNCTION "horsegpt"."page_search"("p_q" "text", "p_kinds" "text"[] DEFAULT NULL::"text"[], "p_state" "text" DEFAULT NULL::"text", "p_limit" integer DEFAULT 20) RETURNS TABLE("id" "uuid", "kind" "text", "slug" "text", "name" "text", "city" "text", "state" "text", "photo_path" "text", "claim_status" "text", "verified" boolean, "disambiguation" "text")
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  select p.id, p.kind::text, p.slug, p.name, p.city, p.state, p.photo_path, p.claim_status, p.verified_at is not null,
         p.disambiguation
  from horsegpt.profiles p
  where char_length(btrim(coalesce(p_q, ''))) >= 2
    and position(lower(btrim(p_q)) in lower(p.name)) > 0
    and not p.is_minor
    and (p_kinds is null or p.kind::text = any (p_kinds))
    and (p_state is null or p.state = upper(p_state))
  order by p.name
  limit greatest(1, least(coalesce(p_limit, 20), 50));
$$;
delete from horsegpt.system_settings where key = 'social_search_results';
commit;
