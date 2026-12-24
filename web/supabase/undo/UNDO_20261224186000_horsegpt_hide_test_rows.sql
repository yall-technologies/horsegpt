-- Undo of 20261224186000_horsegpt_hide_test_rows.sql: puts the five earlier functions back, word for word, and removes the nine policies.
drop policy if exists booking_offers_hide_test on horsegpt.booking_offers;
drop policy if exists club_barns_hide_test on horsegpt.club_barns;
drop policy if exists corral_groups_hide_test on horsegpt.corral_groups;
drop policy if exists corral_posts_hide_test on horsegpt.corral_posts;
drop policy if exists horsepages_listings_hide_test on horsegpt.horsepages_listings;
drop policy if exists knowledge_notebooks_hide_test on horsegpt.knowledge_notebooks;
drop policy if exists race_cards_hide_test on horsegpt.race_cards;
drop policy if exists race_picks_hide_test on horsegpt.race_picks;
drop policy if exists waiver_forms_hide_test on horsegpt.waiver_forms;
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
