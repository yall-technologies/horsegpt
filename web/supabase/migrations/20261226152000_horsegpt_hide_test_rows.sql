-- Test accounts were already hidden from real members on seven kinds of rows (test_row_visible). Horses, events, posts, groups and
-- many others were missed, so real members could meet made-up "Sample" horses and shows. This finishes that rule, and also applies it
-- to people who aren't signed in. Admins and test accounts still see everything they saw. Nothing is deleted or changed in any row.
--
-- Everything a member sees already skips people they blocked. A test account now counts the same way for a real member, so one rule
-- covers every screen and search that uses it (job posts, haul posts, events and groups among them). Eight tables that don't ask about blocks get the same policy the first seven have.
-- A row is hidden when it belongs to a test account, not when a test account happened to type it. So a page's waiver goes by the
-- page's owner. Races have no such rule: a race is on HorseGPT once for everybody and its track is plain text, so nothing tells a
-- made-up race from a real one that a test account added first, and hiding a real race is worse.
CREATE OR REPLACE FUNCTION horsegpt.test_row_visible(p_owner uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p_owner is null
      or ((select auth.uid()) is null and coalesce((select auth.role()), '') <> 'anon')
      or not horsegpt.is_test_account(p_owner)
      or p_owner = (select auth.uid())
      or horsegpt.is_admin()
      or horsegpt.is_test_account((select auth.uid()));
$function$
;

CREATE OR REPLACE FUNCTION horsegpt.public_owner_ok(p_owner uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p_owner is not null and horsegpt.account_active(p_owner) and not horsegpt.is_test_account(p_owner) and not exists (
    select 1 from horsegpt.accounts ac where ac.user_id = p_owner and (ac.age_group = '13_17' or ac.is_18_plus is false));
$function$
;

CREATE OR REPLACE FUNCTION horsegpt.blocked_by_me(p_owner uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from horsegpt.blocks b where b.blocker = (select auth.uid()) and b.blocked = p_owner)
      or not horsegpt.test_row_visible(p_owner);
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
                    or (b.blocker = p_other and b.blocked = (select auth.uid())))
      or not horsegpt.test_row_visible(p_other);
$function$
;

CREATE OR REPLACE FUNCTION horsegpt.my_blocked_ids()
 RETURNS uuid[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(array_agg(x.id), '{}') from (
    select b.blocked id from horsegpt.blocks b where b.blocker = (select auth.uid())
    union
    select a.user_id from horsegpt.accounts a
    where a.is_test and a.user_id <> (select auth.uid()) and not horsegpt.is_admin() and not horsegpt.is_test_account((select auth.uid()))) x;
$function$
;

-- Reads the page past its own rules, so a page this person can't open still answers by its owner.
create or replace function horsegpt.test_page_visible(p_profile uuid)
 returns boolean
 language sql
 stable security definer
 set search_path to ''
as $function$
  select coalesce((select horsegpt.test_row_visible(p.owner_id) from horsegpt.profiles p where p.id = p_profile), true);
$function$
;
revoke all on function horsegpt.test_page_visible(uuid) from public;
grant execute on function horsegpt.test_page_visible(uuid) to anon, authenticated, service_role;

create policy booking_offers_hide_test on horsegpt.booking_offers as restrictive for select to anon, authenticated using (horsegpt.test_row_visible(owner_id));
create policy club_barns_hide_test on horsegpt.club_barns as restrictive for select to anon, authenticated using (horsegpt.test_row_visible(owner_id));
create policy corral_groups_hide_test on horsegpt.corral_groups as restrictive for select to anon, authenticated using (horsegpt.test_row_visible(owner_id));
create policy corral_posts_hide_test on horsegpt.corral_posts as restrictive for select to anon, authenticated using (horsegpt.test_row_visible(author_id));
create policy horsepages_listings_hide_test on horsegpt.horsepages_listings as restrictive for select to anon, authenticated using (horsegpt.test_row_visible(owner_id));
create policy knowledge_notebooks_hide_test on horsegpt.knowledge_notebooks as restrictive for select to anon, authenticated using (horsegpt.test_row_visible(owner_user_id));
create policy race_picks_hide_test on horsegpt.race_picks as restrictive for select to anon, authenticated using (horsegpt.test_row_visible(user_id));
create policy waiver_forms_hide_test on horsegpt.waiver_forms as restrictive for select to anon, authenticated using (horsegpt.test_page_visible(profile_id));
grant execute on function horsegpt.test_row_visible(uuid) to anon;

-- The lessons, stalls and services list and its open times read past the table's own rules, so they ask the same question themselves.
CREATE OR REPLACE FUNCTION "horsegpt"."booking_offers_open"("p_kind" "text" DEFAULT NULL::"text") RETURNS TABLE("id" "uuid", "kind" "text", "title" "text", "place" "text", "details" "text", "minutes" integer, "capacity" integer, "price_cents" integer, "tz" "text", "owner_name" "text", "profile_slug" "text", "is_mine" boolean)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select o.id, o.kind, o.title, o.place, o.details, o.minutes, o.capacity, o.price_cents, o.tz,
         coalesce(pr.name, 'A HorseGPT member'), pr.slug, o.owner_id = (select auth.uid())
  from horsegpt.booking_offers o left join horsegpt.profiles pr on pr.id = o.profile_id
  where o.active and horsegpt.is_member() and horsegpt.test_row_visible(o.owner_id) and (p_kind is null or o.kind = p_kind)
  order by o.created_at desc limit 200;
$$;

CREATE OR REPLACE FUNCTION "horsegpt"."booking_open_slots"("p_offer" "uuid", "p_from" "date" DEFAULT CURRENT_DATE, "p_days" integer DEFAULT 14) RETURNS TABLE("starts_at" timestamp with time zone, "ends_at" timestamp with time zone, "spots_left" integer)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  with o as (
    select * from horsegpt.booking_offers bo
    where bo.id = p_offer and horsegpt.is_member() and horsegpt.test_row_visible(bo.owner_id) and (bo.active or bo.owner_id = (select auth.uid()))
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

-- The Directory's page search and the corral list read past the tables' own rules too, signed out included.
CREATE OR REPLACE FUNCTION horsegpt.horsepages_search(p_q text)
 RETURNS SETOF horsegpt.horsepages_listings
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select l.* from horsegpt.horsepages_listings l
   where horsegpt.test_row_visible(l.owner_id) and (p_q is null or btrim(p_q) = ''
      or l.title ilike '%' || btrim(p_q) || '%'
      or coalesce(l.town, '') ilike '%' || btrim(p_q) || '%')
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
   where horsegpt.test_row_visible(p.author_id) and (p.visibility = 'public'
      or p.author_id = (select auth.uid())
      or (p.visibility = 'members' and (select auth.uid()) is not null))
   order by p.created_at desc
   limit least(coalesce(p_limit, horsegpt.setting_int('feed_page_size', 20)), horsegpt.setting_int('feed_page_size', 20));
$function$
;
