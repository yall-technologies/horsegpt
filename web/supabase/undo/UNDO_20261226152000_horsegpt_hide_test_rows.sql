-- Undo of 20261226152000_horsegpt_hide_test_rows.sql: puts the nine earlier functions back, word for word, and removes the eight policies and the one new function.
drop policy if exists booking_offers_hide_test on horsegpt.booking_offers;
drop policy if exists club_barns_hide_test on horsegpt.club_barns;
drop policy if exists corral_groups_hide_test on horsegpt.corral_groups;
drop policy if exists corral_posts_hide_test on horsegpt.corral_posts;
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
