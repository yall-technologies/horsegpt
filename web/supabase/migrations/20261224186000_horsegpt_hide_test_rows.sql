-- Test accounts were already hidden from real members on seven kinds of rows (test_row_visible). Horses, events, posts, groups and
-- many others were missed, so real members could meet made-up "Sample" horses and shows. This finishes that rule, and also applies it
-- to people who aren't signed in. Admins and test accounts still see everything they saw. Nothing is deleted or changed in any row.
--
-- Everything a member sees already skips people they blocked. A test account now counts the same way for a real member, so one rule
-- covers every screen and search that uses it. The nine tables that don't ask about blocks get the same policy the first seven have.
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

create policy booking_offers_hide_test on horsegpt.booking_offers as restrictive for select to anon, authenticated using (horsegpt.test_row_visible(owner_id));
create policy club_barns_hide_test on horsegpt.club_barns as restrictive for select to anon, authenticated using (horsegpt.test_row_visible(owner_id));
create policy corral_groups_hide_test on horsegpt.corral_groups as restrictive for select to anon, authenticated using (horsegpt.test_row_visible(owner_id));
create policy corral_posts_hide_test on horsegpt.corral_posts as restrictive for select to anon, authenticated using (horsegpt.test_row_visible(author_id));
create policy horsepages_listings_hide_test on horsegpt.horsepages_listings as restrictive for select to anon, authenticated using (horsegpt.test_row_visible(owner_id));
create policy knowledge_notebooks_hide_test on horsegpt.knowledge_notebooks as restrictive for select to anon, authenticated using (horsegpt.test_row_visible(owner_user_id));
create policy race_cards_hide_test on horsegpt.race_cards as restrictive for select to anon, authenticated using (horsegpt.test_row_visible(created_by));
create policy race_picks_hide_test on horsegpt.race_picks as restrictive for select to anon, authenticated using (horsegpt.test_row_visible(user_id));
create policy waiver_forms_hide_test on horsegpt.waiver_forms as restrictive for select to anon, authenticated using (horsegpt.test_row_visible(created_by));
grant execute on function horsegpt.test_row_visible(uuid) to anon;
