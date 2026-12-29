-- Undo of 20261226152000_horsegpt_hide_test_rows.sql: puts the fourteen earlier functions back, word for word, and removes the nine policies and the one new function.
drop policy if exists booking_offers_hide_test on horsegpt.booking_offers;
drop policy if exists club_barns_hide_test on horsegpt.club_barns;
drop policy if exists corral_groups_hide_test on horsegpt.corral_groups;
drop policy if exists corral_posts_hide_test on horsegpt.corral_posts;
drop policy if exists group_members_hide_test on horsegpt.group_members;
drop policy if exists horsepages_listings_hide_test on horsegpt.horsepages_listings;
drop policy if exists knowledge_notebooks_hide_test on horsegpt.knowledge_notebooks;
drop policy if exists race_picks_hide_test on horsegpt.race_picks;
drop policy if exists waiver_forms_hide_test on horsegpt.waiver_forms;
drop function if exists horsegpt.test_page_visible(uuid);
CREATE OR REPLACE FUNCTION horsegpt.my_blocked_ids()
 RETURNS uuid[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(array_agg(b.blocked), '{}') from horsegpt.blocks b where b.blocker = (select auth.uid());
$function$
;

CREATE OR REPLACE FUNCTION horsegpt.blocked_either(p_other uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from horsegpt.blocks b
                 where (b.blocker = (select auth.uid()) and b.blocked = p_other)
                    or (b.blocker = p_other and b.blocked = (select auth.uid())));
$function$
;

CREATE OR REPLACE FUNCTION horsegpt.blocked_by_me(p_owner uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from horsegpt.blocks b where b.blocker = (select auth.uid()) and b.blocked = p_owner);
$function$
;

CREATE OR REPLACE FUNCTION horsegpt.public_owner_ok(p_owner uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p_owner is not null and horsegpt.account_active(p_owner) and not exists (
    select 1 from horsegpt.accounts ac where ac.user_id = p_owner and (ac.age_group = '13_17' or ac.is_18_plus is false));
$function$
;

CREATE OR REPLACE FUNCTION horsegpt.test_row_visible(p_owner uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p_owner is null
      or (select auth.uid()) is null
      or not horsegpt.is_test_account(p_owner)
      or p_owner = (select auth.uid())
      or horsegpt.is_admin()
      or horsegpt.is_test_account((select auth.uid()));
$function$
;

revoke execute on function horsegpt.test_row_visible(uuid) from anon;

CREATE OR REPLACE FUNCTION "horsegpt"."booking_offers_open"("p_kind" "text" DEFAULT NULL::"text") RETURNS TABLE("id" "uuid", "kind" "text", "title" "text", "place" "text", "details" "text", "minutes" integer, "capacity" integer, "price_cents" integer, "tz" "text", "owner_name" "text", "profile_slug" "text", "is_mine" boolean)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select o.id, o.kind, o.title, o.place, o.details, o.minutes, o.capacity, o.price_cents, o.tz,
         coalesce(pr.name, 'A HorseGPT member'), pr.slug, o.owner_id = (select auth.uid())
  from horsegpt.booking_offers o left join horsegpt.profiles pr on pr.id = o.profile_id
  where o.active and horsegpt.is_member() and (p_kind is null or o.kind = p_kind)
  order by o.created_at desc limit 200;
$$;

CREATE OR REPLACE FUNCTION "horsegpt"."booking_open_slots"("p_offer" "uuid", "p_from" "date" DEFAULT CURRENT_DATE, "p_days" integer DEFAULT 14) RETURNS TABLE("starts_at" timestamp with time zone, "ends_at" timestamp with time zone, "spots_left" integer)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  with o as (
    select * from horsegpt.booking_offers bo
    where bo.id = p_offer and horsegpt.is_member() and (bo.active or bo.owner_id = (select auth.uid()))
  ), d as (
    select (p_from + g)::date as day from generate_series(0, least(greatest(coalesce(p_days, 14), 1), 31) - 1) g
  ), w as (
    select o.id, o.minutes, o.capacity, o.tz, d.day, (t->>'start')::time as st, (case when t->>'end' = '24:00' then '23:59:59' else t->>'end' end)::time as en
    from o cross join d cross join lateral jsonb_array_elements(o.open_times) t
    where (t->>'dow')::int = extract(dow from d.day)::int
  ), s as (
    select w.id, w.capacity, (w.day + w.st + make_interval(mins => w.minutes * k)) as local_start, w.minutes, w.tz
    from w cross join lateral generate_series(0, greatest(floor(extract(epoch from (w.en - w.st)) / 60 / w.minutes)::int - 1, -1)) k
  )
  select (s.local_start at time zone s.tz) as starts_at,
         ((s.local_start + make_interval(mins => s.minutes)) at time zone s.tz) as ends_at,
         s.capacity - (select count(*)::int from horsegpt.offer_bookings b
                       where b.offer_id = s.id and b.status in ('requested', 'confirmed')
                         and b.starts_at = (s.local_start at time zone s.tz)) as spots_left
  from s
  where (s.local_start at time zone s.tz) > now()
    and s.capacity > (select count(*) from horsegpt.offer_bookings b
                      where b.offer_id = s.id and b.status in ('requested', 'confirmed')
                        and b.starts_at = (s.local_start at time zone s.tz))
  order by 1;
$$;

CREATE OR REPLACE FUNCTION horsegpt.horsepages_search(p_q text)
 RETURNS SETOF horsegpt.horsepages_listings
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select l.* from horsegpt.horsepages_listings l
   where p_q is null or btrim(p_q) = ''
      or l.title ilike '%' || btrim(p_q) || '%'
      or coalesce(l.town, '') ilike '%' || btrim(p_q) || '%'
   order by l.claim_status = 'claimed' desc, l.title
   limit horsegpt.setting_int('graph_page_size', 20);
$function$
;

CREATE OR REPLACE FUNCTION horsegpt.corral_feed(p_limit integer)
 RETURNS SETOF horsegpt.corral_posts
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p.* from horsegpt.corral_posts p
   where p.visibility = 'public'
      or p.author_id = (select auth.uid())
      or (p.visibility = 'members' and (select auth.uid()) is not null)
   order by p.created_at desc
   limit least(coalesce(p_limit, horsegpt.setting_int('feed_page_size', 20)), horsegpt.setting_int('feed_page_size', 20));
$function$
;

CREATE OR REPLACE FUNCTION horsegpt.group_badges(p_group uuid)
 RETURNS TABLE(user_id uuid, badge text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select m.user_id, 'new' from horsegpt.group_members m where horsegpt.in_group(p_group) and m.group_id = p_group and m.status = 'active' and m.role = 'member' and m.joined_at > now() - interval '1 day' * horsegpt.setting_int('group_badge_days', 30)
  union all
  (select x.who, 'top' from (select p.author as who from horsegpt.posts p where p.group_id = p_group and p.state = 'live' and p.created_at > now() - interval '1 day' * horsegpt.setting_int('group_badge_days', 30)
      union all select c.author from horsegpt.post_comments c join horsegpt.posts p on p.id = c.post_id where p.group_id = p_group and c.created_at > now() - interval '1 day' * horsegpt.setting_int('group_badge_days', 30)) x
    where horsegpt.in_group(p_group) group by 1 having count(*) >= horsegpt.setting_int('group_top_min', 5) order by count(*) desc, 1 limit horsegpt.setting_int('group_top_shown', 3));
$function$
;

CREATE OR REPLACE FUNCTION horsegpt.group_numbers(p_group uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not horsegpt.group_admin(p_group) then raise exception 'HG_NOT_ALLOWED: group admins only' using errcode = '42501'; end if;
  return (select jsonb_build_object(
    'members', (select count(*) from horsegpt.group_members m where m.group_id = p_group and m.status = 'active'),
    'joined', (select count(*) from horsegpt.group_members m where m.group_id = p_group and m.status = 'active' and m.joined_at > d.since),
    'posts', (select count(*) from horsegpt.posts p where p.group_id = p_group and p.state = 'live' and p.created_at > d.since) + (select count(*) from horsegpt.group_posts o where o.group_id = p_group and o.created_at > d.since),
    'comments', (select count(*) from horsegpt.post_comments c join horsegpt.posts p on p.id = c.post_id where p.group_id = p_group and c.created_at > d.since),
    'active', (select count(distinct x.who) from (select p.author as who from horsegpt.posts p where p.group_id = p_group and p.state = 'live' and p.created_at > d.since
      union all select c.author from horsegpt.post_comments c join horsegpt.posts p on p.id = c.post_id where p.group_id = p_group and c.created_at > d.since
      union all select r.user_id from horsegpt.post_reactions r join horsegpt.posts p on p.id = r.post_id where p.group_id = p_group and r.created_at > d.since
      union all select o.author from horsegpt.group_posts o where o.group_id = p_group and o.created_at > d.since) x))
    from (select now() - interval '30 days' as since) d);
end $function$
;

CREATE OR REPLACE FUNCTION horsegpt.group_page(p_slug text)
 RETURNS TABLE(id uuid, slug text, name text, kind text, about text, city text, state text, join_rule text, visibility text, donate_url text, animal_id uuid, animal_name text, owner_id uuid, member_count integer, my_role text, my_status text, pending_requests integer, created_at timestamp with time zone, hidden boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select g.id, g.slug, g.name, g.kind, g.about, g.city, g.state, g.join_rule, g.visibility, g.donate_url, g.animal_id,
         case when g.animal_id is not null and horsegpt.in_group(g.id) then (select a.name from horsegpt.animals a where a.id = g.animal_id) end,
         g.owner_id,
         (select count(*)::int from horsegpt.group_members m where m.group_id = g.id and m.status = 'active'
            and horsegpt.account_active(m.user_id)),
         (select m.role from horsegpt.group_members m where m.group_id = g.id and m.user_id = (select auth.uid()) and m.status = 'active'),
         (select m.status from horsegpt.group_members m where m.group_id = g.id and m.user_id = (select auth.uid())),
         case when horsegpt.group_admin(g.id) then
           (select count(*)::int from horsegpt.group_members m where m.group_id = g.id and m.status = 'requested') else 0 end,
         g.created_at, g.hidden_at is not null
  from horsegpt.groups g
  where g.slug = p_slug and horsegpt.group_visible(g.id);
$function$
;

CREATE OR REPLACE FUNCTION horsegpt.group_search(p_q text DEFAULT NULL::text, p_state text DEFAULT NULL::text, p_kind text DEFAULT NULL::text, p_limit integer DEFAULT 30)
 RETURNS TABLE(id uuid, slug text, name text, kind text, about text, city text, state text, join_rule text, member_count integer, my_status text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select g.id, g.slug, g.name, g.kind, left(g.about, 200), g.city, g.state, g.join_rule,
         (select count(*)::int from horsegpt.group_members m where m.group_id = g.id and m.status = 'active'),
         (select m.status from horsegpt.group_members m where m.group_id = g.id and m.user_id = (select auth.uid()))
  from horsegpt.groups g
  where g.visibility = 'members' and g.hidden_at is null and horsegpt.group_visible(g.id)
    and (coalesce(btrim(p_q), '') = '' or g.name ilike '%' || btrim(p_q) || '%' or g.about ilike '%' || btrim(p_q) || '%')
    and (coalesce(p_state, '') = '' or g.state = upper(p_state))
    and (coalesce(p_kind, '') = '' or g.kind = p_kind)
  order by (select count(*) from horsegpt.group_members m where m.group_id = g.id and m.status = 'active') desc, g.created_at desc
  limit greatest(1, least(coalesce(p_limit, 30), 100));
$function$
;

CREATE OR REPLACE FUNCTION horsegpt.my_groups()
 RETURNS TABLE(id uuid, slug text, name text, kind text, member_count integer, my_role text, my_status text, last_activity timestamp with time zone, unread integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select g.id, g.slug, g.name, g.kind,
         (select count(*)::int from horsegpt.group_members x where x.group_id = g.id and x.status = 'active'),
         m.role, m.status,
         greatest(g.created_at,
                  (select max(p.created_at) from horsegpt.group_posts p where p.group_id = g.id and p.hidden_at is null),
                  (select max(gm.created_at) from horsegpt_lockbox.group_messages gm where gm.group_id = g.id and gm.hidden_at is null)),
         case when m.status = 'active' then
           (select count(*)::int from horsegpt_lockbox.group_messages gm
             where gm.group_id = g.id and gm.hidden_at is null and gm.sender_link <> horsegpt_lockbox.my_link()
               and gm.created_at > coalesce(m.chat_read_at, m.joined_at, '-infinity'::timestamptz)
               and horsegpt.group_shows(g.id, horsegpt.user_of_link(gm.sender_link))
               and not horsegpt.blocked_either(horsegpt.user_of_link(gm.sender_link))) else 0 end
  from horsegpt.group_members m join horsegpt.groups g on g.id = m.group_id
  where m.user_id = (select auth.uid()) and horsegpt.is_member() and horsegpt.group_visible(g.id)
  order by (m.status = 'invited') desc, 8 desc nulls last
  limit 200;
$function$
;
