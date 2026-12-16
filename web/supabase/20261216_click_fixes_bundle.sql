-- Click-through fixes bundle (Dec 16): 7 migrations, run with psql -1 (one transaction). Undo files: web/supabase/undo/UNDO_2026121713*_*.sql

-- ===== 20261217130000_horsegpt_chat_stop_ai_cost.sql
-- Chat Stop button and AI cost cap.
--   horsegpt.chat_stops: one row per chat whose member pressed Stop. The answer stream on any server instance
--   checks it about once a second, aborts the model and saves the part written so far.
--   chat_stop_request(chat): the chat's owner asks to stop. chat_stop_clear(chat): a new answer starts clean.
--   chat_stop_check(chat): true while a stop is waiting.
--   svc_ai_month_cost(): this month's recorded AI cost in US dollars (server only; the monthly cap check).
-- ai_usage rows are written by the server with the service key (table already exists).
-- Undo: supabase/undo/UNDO_20261217130000_horsegpt_chat_stop_ai_cost.sql

create table horsegpt.chat_stops (
  conversation_id uuid primary key,   -- loose: horsegpt_lockbox.conversations(id)
  requested_at timestamptz not null default now()
);
alter table horsegpt.chat_stops enable row level security;
alter table horsegpt.chat_stops force row level security;
revoke all on horsegpt.chat_stops from public, anon, authenticated;
grant all on horsegpt.chat_stops to service_role;

create or replace function horsegpt.chat_stop_request(p_conversation uuid)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin
  if horsegpt_lockbox.conv_access(p_conversation) is distinct from 'owner' then
    raise exception 'Chat not found' using errcode = '42501';
  end if;
  insert into horsegpt.chat_stops (conversation_id) values (p_conversation)
  on conflict (conversation_id) do update set requested_at = now();
  return true;
end $$;

create or replace function horsegpt.chat_stop_clear(p_conversation uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if horsegpt_lockbox.conv_access(p_conversation) is null then return; end if;
  delete from horsegpt.chat_stops s where s.conversation_id = p_conversation;
end $$;

create or replace function horsegpt.chat_stop_check(p_conversation uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt_lockbox.conv_access(p_conversation) is not null
     and exists (select 1 from horsegpt.chat_stops s where s.conversation_id = p_conversation);
$$;

create or replace function horsegpt.svc_ai_month_cost()
returns numeric language sql stable security definer set search_path = '' as $$
  select coalesce(sum(u.cost_usd), 0)
  from horsegpt.ai_usage u
  where u.created_at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc';
$$;

revoke all on function horsegpt.chat_stop_request(uuid), horsegpt.chat_stop_clear(uuid), horsegpt.chat_stop_check(uuid),
  horsegpt.svc_ai_month_cost() from public, anon, authenticated;
grant execute on function horsegpt.chat_stop_request(uuid), horsegpt.chat_stop_clear(uuid), horsegpt.chat_stop_check(uuid) to authenticated;
grant execute on function horsegpt.svc_ai_month_cost() to service_role;
insert into supabase_migrations.schema_migrations (version, name) values ('20261217130000', 'horsegpt_chat_stop_ai_cost') on conflict do nothing;

-- ===== 20261217133000_horsegpt_page_fixes.sql
-- Page fixes from the owner's click-through (2026-12-16). Three small, safe changes. Not applied by the app.
--  1. Settings / Goals: tell the data API to reload its table list, so member_settings, goals and goal_logs (migration
--     20261216300000) are seen as "there" and saving works (a stale API list reads as "not switched on yet").
--  2. Coaching videos: the care-files bucket takes files up to 500 MB (was 25 MB). The project-wide upload limit
--     (Dashboard > Storage > Settings, or [storage] file_size_limit in config.toml) must be at least 500 MB too.
--  3. Free plan limit: a member with no plan row value counts as Free (3 questions a day); paid plans with no number in
--     plan_limits use the number in plan_features (chat_questions). Admins skip the plan limit on purpose (the per-minute
--     and per-day safety limits still apply), and chat_unlimited() tells the app so it can show "admin: no limit".

notify pgrst, 'reload schema';

update storage.buckets set file_size_limit = 524288000 where id = 'care-files';

create or replace function horsegpt.chat_unlimited()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.admins a where a.user_id = (select auth.uid()));
$$;
revoke all on function horsegpt.chat_unlimited() from public, anon;
grant execute on function horsegpt.chat_unlimited() to authenticated;

-- The plan's daily number: plan_limits first, else the plan's chat_questions in plan_features. NULL = no cap.
create or replace function horsegpt.plan_daily_cap(p_plan text)
returns int language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select pl.daily_questions from horsegpt.plan_limits pl where pl.plan_code = p_plan),
    (select f.limit_value from horsegpt.plan_features f
      where f.plan_slug = p_plan and f.feature_key = 'chat_questions' and f.included));
$$;
revoke all on function horsegpt.plan_daily_cap(text) from public, anon;
grant execute on function horsegpt.plan_daily_cap(text) to authenticated;

create or replace function horsegpt.chat_quota()
returns text language plpgsql stable security definer set search_path = '' as $$
declare v_link uuid := horsegpt_lockbox.my_link(); v_min int; v_day int; v_plan text; v_cap int; v_budget text;
begin
  if v_link is null then return 'signed_out'; end if;
  select count(*) filter (where q.asked_at > now() - interval '1 minute'), count(*)
    into v_min, v_day
    from horsegpt_lockbox.question_log q where q.link_id = v_link and q.asked_at > now() - interval '1 day';
  if v_min >= 10 then return 'minute'; end if;
  if v_day >= 200 then return 'day'; end if;
  v_plan := coalesce(horsegpt.plan_of((select auth.uid())), 'free');
  if not horsegpt.chat_unlimited() then
    v_cap := horsegpt.plan_daily_cap(v_plan);
    if v_cap is not null and v_day >= v_cap then return 'plan'; end if;
  end if;
  v_budget := horsegpt.ai_budget_state();
  if v_budget = 'busy' or (v_budget = 'free_stopped' and v_plan = 'free') then return 'busy'; end if;
  return 'ok';
end $$;

create or replace function horsegpt.chat_limits()
returns table (state text, plan_code text, plan_label text, daily_limit int, used_today int, resets_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select horsegpt.chat_quota(), coalesce(a.plan_code, 'free'), coalesce(pl.label, 'Free'),
         coalesce(horsegpt.plan_daily_cap(coalesce(a.plan_code, 'free')), 200),
         (select count(*)::int from horsegpt_lockbox.question_log q
           where q.link_id = horsegpt_lockbox.my_link() and q.asked_at > now() - interval '1 day'),
         (select min(q.asked_at) + interval '1 day' from horsegpt_lockbox.question_log q
           where q.link_id = horsegpt_lockbox.my_link() and q.asked_at > now() - interval '1 day')
  from horsegpt.accounts a left join horsegpt.plan_limits pl on pl.plan_code = coalesce(a.plan_code, 'free')
  where a.user_id = (select auth.uid()) and horsegpt.is_member();
$$;

insert into supabase_migrations.schema_migrations (version, name) values ('20261217133000', 'horsegpt_page_fixes') on conflict do nothing;

-- ===== 20261217134000_horsegpt_test_accounts.sql
-- HorseGPT: hide test accounts' rows from real members (2026-12-16). Target: Supabase project "HorseGPT APP". horsegpt schema only.
--
-- WHY: the owner's click-through found "TEST Proof Heel Horse" ($12,000) in Market, a live "TEST Proof online sale" in
-- Auctions, "TEST paid course" in Learn and "Test P. joined" notifications. They belong to the test accounts
-- (admin+hgtest-<type>@yallsai.com, the e2e/seed members and the "Test ..." proof members) and must never reach members.
--
-- WHAT IT DOES
--   * accounts.is_test (default false). Set once, below, for the accounts the preview SELECTs list; new sign-ups with
--     "hgtest-" in the email are flagged automatically; admins flag or unflag one with admin_set_test_account().
--   * test_row_visible(owner): true for ordinary owners; for a test owner true only for that owner, an admin, or another
--     test account. Signed-out / system callers (no auth.uid()) are not filtered.
--   * RESTRICTIVE select policies (they AND with every existing policy, so no page or function can forget them) on
--     listings, auctions, event_auction_lots, learn_courses, profiles (pages) and notifications (by actor).
--     listings, learn_courses, profiles and notifications force row security, so the definer functions that read them
--     (market_listing, learn_*, ...) are filtered too.
--   * member_card / member_search hide test accounts from the member directory and member pages (same rules as before
--     otherwise; this file does not touch the minor rules, see the handles migration).
--   Nothing is deleted. Admins and test accounts still see test rows (apps label them "Test").
--
-- PREVIEW: run the SELECTs in the "PREVIEW" block at the bottom (a comment) BEFORE applying; they list what is flagged
-- and what will be hidden.
--
-- UNDO: supabase/undo/UNDO_20261217130000_horsegpt_test_accounts.sql

alter table horsegpt.accounts add column if not exists is_test boolean not null default false;
comment on column horsegpt.accounts.is_test is 'Test account: its listings, auctions, courses, pages and notifications are hidden from real members.';

-- One-shot flag of the existing test accounts (see PREVIEW 1). Not a trigger on names: real tests use "Test" names too.
update horsegpt.accounts a set is_test = true
  from auth.users u
 where u.id = a.user_id and not a.is_test
   and (u.email ilike '%hgtest-%' or u.email ilike '%@example.test' or u.email ilike 'e2e.%'
        or lower(btrim(a.first_name)) = 'test');

-- New sign-ups from the hgtest- family are flagged on the way in.
create or replace function horsegpt.flag_test_account()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not new.is_test and exists (select 1 from auth.users u where u.id = new.user_id and u.email ilike '%hgtest-%') then
    new.is_test := true;
  end if;
  return new;
end $$;
drop trigger if exists accounts_flag_test on horsegpt.accounts;
create trigger accounts_flag_test before insert on horsegpt.accounts for each row execute function horsegpt.flag_test_account();

create or replace function horsegpt.is_test_account(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select a.is_test from horsegpt.accounts a where a.user_id = p_user), false);
$$;

create or replace function horsegpt.test_row_visible(p_owner uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_owner is null
      or (select auth.uid()) is null
      or not horsegpt.is_test_account(p_owner)
      or p_owner = (select auth.uid())
      or horsegpt.is_admin()
      or horsegpt.is_test_account((select auth.uid()));
$$;

-- Admin switch.
create or replace function horsegpt.admin_set_test_account(p_user uuid, p_test boolean)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  update horsegpt.accounts set is_test = coalesce(p_test, false) where user_id = p_user;
end $$;

revoke all on function horsegpt.flag_test_account(), horsegpt.is_test_account(uuid), horsegpt.test_row_visible(uuid),
  horsegpt.admin_set_test_account(uuid, boolean) from public, anon;
grant execute on function horsegpt.is_test_account(uuid), horsegpt.test_row_visible(uuid),
  horsegpt.admin_set_test_account(uuid, boolean) to authenticated;

-- Restrictive policies.
drop policy if exists listings_hide_test on horsegpt.listings;
create policy listings_hide_test on horsegpt.listings as restrictive for select to authenticated
  using (horsegpt.test_row_visible(seller_id));
drop policy if exists auctions_hide_test on horsegpt.auctions;
create policy auctions_hide_test on horsegpt.auctions as restrictive for select to authenticated
  using (horsegpt.test_row_visible(host_id));
-- event_auction_lots is not live everywhere yet (event auctions are switched off): only touch it when it exists.
do $guard$ begin
  if to_regclass('horsegpt.event_auction_lots') is not null then
    execute $g$drop policy if exists event_auction_lots_hide_test on horsegpt.event_auction_lots$g$;
    execute $g$create policy event_auction_lots_hide_test on horsegpt.event_auction_lots as restrictive for select to authenticated
  using (horsegpt.test_row_visible(seller_id))$g$;
  end if;
end $guard$;
drop policy if exists learn_courses_hide_test on horsegpt.learn_courses;
create policy learn_courses_hide_test on horsegpt.learn_courses as restrictive for select to authenticated
  using (horsegpt.test_row_visible(author_id));
drop policy if exists profiles_hide_test on horsegpt.profiles;
create policy profiles_hide_test on horsegpt.profiles as restrictive for select to authenticated
  using (horsegpt.test_row_visible(owner_id));
drop policy if exists notifications_hide_test on horsegpt.notifications;
create policy notifications_hide_test on horsegpt.notifications as restrictive for select to authenticated
  using (horsegpt.test_row_visible(actor));

-- Member directory and member pages: the card (used by member_profile, groups, messages, ...) and search skip test accounts.
create or replace function horsegpt.member_card(p_user uuid)
returns table (user_id uuid, member_no bigint, display_name text, roles text[], city text, residence_state text, photo_path text)
language sql stable security definer set search_path = '' as $$
  select a.user_id, a.member_no, horsegpt.display_name(a.user_id),
         case when horsegpt.field_visible(a.user_id, 'roles') then a.roles else '{}'::text[] end,
         case when horsegpt.field_visible(a.user_id, 'city') then a.city end,
         case when horsegpt.field_visible(a.user_id, 'residence_state') then a.residence_state end,
         case when horsegpt.field_visible(a.user_id, 'photo') then a.photo_path end
  from horsegpt.accounts a
  where a.user_id = p_user and a.status = 'active' and horsegpt.is_member()
    and horsegpt.test_row_visible(a.user_id);
$$;

-- Definer helpers and functions that read these tables run with the owner's rights, which skip row security on the live
-- database, so they carry the same rule themselves (bodies are the current ones plus the test filter).
create or replace function horsegpt.can_view_listing(p_listing uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from horsegpt.listings l
    where l.id = p_listing and horsegpt.is_member() and horsegpt.test_row_visible(l.seller_id) and (
      l.seller_id = (select auth.uid())
      or (l.profile_id is not null and horsegpt.is_team_admin(l.profile_id))
      or horsegpt.is_admin()
      or (l.status = 'active' and l.expires_at > now() and horsegpt.account_active(l.seller_id)
          and not horsegpt.blocked_either(l.seller_id))));
$$;

-- event_auction_lots is not live everywhere yet (event auctions are switched off): only touch it when it exists.
do $guard$ begin
  if to_regclass('horsegpt.event_auction_lots') is not null then
    execute $g$create or replace function horsegpt.can_see_lot(p_lot uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.event_auction_lots l where l.id = p_lot
    and horsegpt.test_row_visible(l.seller_id)
    and (l.seller_id = (select auth.uid()) or (horsegpt.is_member() and not horsegpt.blocked_by_me(l.seller_id))));
$$$g$;
  end if;
end $guard$;

create or replace function horsegpt.learn_item_visible(p_author uuid, p_barn uuid, p_status text, p_hidden timestamptz)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and (
    horsegpt.is_admin()
    or (p_author is not null and p_author = (select auth.uid()))
    or (p_hidden is null
        and horsegpt.test_row_visible(p_author)
        and (p_author is null or (horsegpt.account_active(p_author) and not horsegpt.blocked_either(p_author)))
        and (p_status = 'published'
             or (p_barn is not null and (horsegpt.barn_can(p_barn, 'any') or horsegpt.is_team_member(p_barn))))));
$$;

create or replace function horsegpt.social_notifications(p_limit int default 60)
returns table (id uuid, category text, kind text, title text, body text, link text, actor_name text, actor_member_no bigint,
               created_at timestamptz, read_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select n.id, n.category, n.kind, n.title, n.body, n.link,
         case when n.actor is not null and not horsegpt.blocked_either(n.actor) then horsegpt.display_name(n.actor) end,
         case when n.actor is not null and not horsegpt.blocked_either(n.actor) then horsegpt.member_no_of(n.actor) end,
         n.created_at, n.read_at
  from horsegpt.notifications n
  where n.user_id = (select auth.uid()) and n.show_in_app and horsegpt.is_member()
    and horsegpt.test_row_visible(n.actor)
  order by n.created_at desc
  limit greatest(1, least(coalesce(p_limit, 60), 200));
$$;

-- PREVIEW (read-only; run on the live database BEFORE applying): supabase/preview/20261217130000_test_accounts_preview.sql
-- It lists every account that will be flagged and every listing, auction, event auction, course, page and notification
-- of theirs that members stop seeing.
insert into supabase_migrations.schema_migrations (version, name) values ('20261217134000', 'horsegpt_test_accounts') on conflict do nothing;

-- ===== 20261217135000_horsegpt_member_handles.sql
-- HorseGPT: non-guessable public member handles + under-18 card rule (2026-12-16). Target: Supabase project "HorseGPT APP".
--
-- WHY: member pages were /members/<member_no> (1, 2, 3 ...), so anyone signed in could walk every profile, and the
-- number was printed in the UI ("#1"). The member NUMBER stays (coach member-number lookups, yalls_id window, support);
-- it just stops being the public address.
--
-- WHAT IT DOES
--   * accounts.public_handle: unique random 12-character code, made for every existing member now and every new one
--     by default. Members cannot change it (accounts update grants are per column; this column is not granted).
--   * member_handle_of(user) / member_handles(users[]) give the handle ONLY for members the caller may already see a
--     card for. member_by_handle(handle) resolves a handle to the user id under the same rule. There is deliberately
--     NO number -> handle function.
--   * member_card (and so member_profile, member pages, group lists, ...) now returns nothing for a member under 18
--     unless the caller is that member, an admin, or connected to them (follow both ways, shared team, inviter).
--     Before, a direct page open showed a minor's name, city and photo to any adult member. member_search already
--     hid minors from adults; this makes the card agree. Nothing was loosened.
--   * member_label (market seller labels) shows "Member AB12CD" (part of the handle), not "Member 1024"; test
--     accounts' labels start with "Test · " (only admins and test accounts can see their rows).
--   member_lookup(member_no) is kept as is: coaching voice notes and producer staff still resolve a typed member number.
--
-- UNDO: supabase/undo/UNDO_20261217131000_horsegpt_member_handles.sql

create or replace function horsegpt.new_public_handle()
returns text language sql volatile set search_path = '' as $$
  select substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
$$;

alter table horsegpt.accounts add column if not exists public_handle text;
update horsegpt.accounts set public_handle = horsegpt.new_public_handle() where public_handle is null;
alter table horsegpt.accounts alter column public_handle set default horsegpt.new_public_handle();
alter table horsegpt.accounts alter column public_handle set not null;
alter table horsegpt.accounts drop constraint if exists accounts_public_handle_key;
alter table horsegpt.accounts add constraint accounts_public_handle_key unique (public_handle);
alter table horsegpt.accounts drop constraint if exists accounts_public_handle_shape;
alter table horsegpt.accounts add constraint accounts_public_handle_shape check (public_handle ~ '^[a-z0-9]{12}$') not valid;
alter table horsegpt.accounts validate constraint accounts_public_handle_shape;

-- Card: under-18 members only for themselves, admins and connections. Test accounts stay hidden (see test_accounts).
create or replace function horsegpt.member_card(p_user uuid)
returns table (user_id uuid, member_no bigint, display_name text, roles text[], city text, residence_state text, photo_path text)
language sql stable security definer set search_path = '' as $$
  select a.user_id, a.member_no, horsegpt.display_name(a.user_id),
         case when horsegpt.field_visible(a.user_id, 'roles') then a.roles else '{}'::text[] end,
         case when horsegpt.field_visible(a.user_id, 'city') then a.city end,
         case when horsegpt.field_visible(a.user_id, 'residence_state') then a.residence_state end,
         case when horsegpt.field_visible(a.user_id, 'photo') then a.photo_path end
  from horsegpt.accounts a
  where a.user_id = p_user and a.status = 'active' and horsegpt.is_member()
    and horsegpt.test_row_visible(a.user_id)
    and (a.adult_on is null or a.adult_on <= current_date
         or a.user_id = (select auth.uid()) or horsegpt.is_admin()
         or horsegpt.is_connected((select auth.uid()), a.user_id));
$$;

create or replace function horsegpt.member_handle_of(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select a.public_handle from horsegpt.accounts a
   where a.user_id = p_user and exists (select 1 from horsegpt.member_card(p_user));
$$;

create or replace function horsegpt.member_handles(p_users uuid[])
returns table (user_id uuid, handle text)
language sql stable security definer set search_path = '' as $$
  select a.user_id, a.public_handle
    from horsegpt.accounts a
   where a.user_id = any (coalesce(p_users[1:300], '{}'::uuid[]))
     and horsegpt.is_member()
     and exists (select 1 from horsegpt.member_card(a.user_id));
$$;

create or replace function horsegpt.member_by_handle(p_handle text)
returns uuid language sql stable security definer set search_path = '' as $$
  select a.user_id from horsegpt.accounts a
   where a.public_handle = lower(btrim(coalesce(p_handle, ''))) and horsegpt.is_member()
     and exists (select 1 from horsegpt.member_card(a.user_id));
$$;

-- Seller label without the member number; test accounts marked.
create or replace function horsegpt.member_label(p_user uuid, p_profile uuid default null)
returns text language sql stable security definer set search_path = '' as $$
  select case when not horsegpt.is_member() then null else
    case when horsegpt.is_test_account(p_user) then 'Test · ' else '' end || coalesce(
    (select p.name from horsegpt.profiles p
      where p_profile is not null and p.id = p_profile and p.visibility = 'members' and p.hidden_at is null
        and p.kind in ('farm', 'business', 'trainer', 'producer')
        and (p.owner_id = p_user or exists (select 1 from horsegpt.org_members m where m.profile_id = p.id
             and m.user_id = p_user and m.status = 'active' and m.role = 'admin'))),
    (select 'Member ' || upper(left(a.public_handle, 6)) from horsegpt.accounts a where a.user_id = p_user),
    'Member') end;
$$;

revoke all on function horsegpt.new_public_handle(), horsegpt.member_handle_of(uuid), horsegpt.member_handles(uuid[]),
  horsegpt.member_by_handle(text) from public, anon;
grant execute on function horsegpt.member_handle_of(uuid), horsegpt.member_handles(uuid[]),
  horsegpt.member_by_handle(text) to authenticated;
-- accounts is read by members only through its own-row policy; the handle column rides on the existing select grant.

-- Sold-lot contact (winner <-> seller): also hands back the other side's handle so the page link is not a member number.
-- event_auction_lots is not live everywhere yet (event auctions are switched off): only touch it when it exists.
do $guard$ begin
  if to_regclass('horsegpt.event_auction_lots') is not null then
    execute $g$drop function if exists horsegpt.auction_contact(uuid)$g$;
    execute $g$create function horsegpt.auction_contact(p_lot uuid)
returns table (role text, member_no bigint, name text, handle text)
language sql stable security definer set search_path = '' as $$
  select case when l.seller_id = (select auth.uid()) then 'winner' else 'seller' end,
         a.member_no::bigint, a.first_name || ' ' || left(a.last_name, 1) || '.', a.public_handle
  from horsegpt.event_auction_lots l
  join horsegpt.accounts a on a.user_id = case when l.seller_id = (select auth.uid()) then l.winner_id else l.seller_id end
  where l.id = p_lot and l.result = 'sold' and horsegpt.is_member()
    and (select auth.uid()) in (l.seller_id, l.winner_id);
$$$g$;
    execute $g$revoke all on function horsegpt.auction_contact(uuid) from public, anon$g$;
    execute $g$grant execute on function horsegpt.auction_contact(uuid) to authenticated$g$;
  end if;
end $guard$;

-- Notifications written before this change (and by the triggers that still write "/members/<number>") are shown with the
-- handle address: the link is rewritten when read; no link is given when the member may not be seen.
create or replace function horsegpt.social_notifications(p_limit int default 60)
returns table (id uuid, category text, kind text, title text, body text, link text, actor_name text, actor_member_no bigint,
               created_at timestamptz, read_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select n.id, n.category, n.kind, n.title, n.body,
         case when n.link ~ '^/members/[0-9]+$' then
                (select '/members/' || a.public_handle from horsegpt.accounts a
                  where a.member_no = substring(n.link from '^/members/([0-9]+)$')::bigint
                    and exists (select 1 from horsegpt.member_card(a.user_id)))
              else n.link end,
         case when n.actor is not null and not horsegpt.blocked_either(n.actor) then horsegpt.display_name(n.actor) end,
         null::bigint,
         n.created_at, n.read_at
  from horsegpt.notifications n
  where n.user_id = (select auth.uid()) and n.show_in_app and horsegpt.is_member()
    and horsegpt.test_row_visible(n.actor)
  order by n.created_at desc
  limit greatest(1, least(coalesce(p_limit, 60), 200));
$$;

-- PREVIEW (read-only): every member gets a handle; nothing else changes for existing rows.
--   select count(*) total, count(public_handle) with_handle, count(distinct public_handle) distinct_handles from horsegpt.accounts;
-- Under-18 members whose card will now be hidden from non-connected adults:
--   select user_id, member_no, adult_on from horsegpt.accounts where adult_on > current_date order by member_no;
insert into supabase_migrations.schema_migrations (version, name) values ('20261217135000', 'horsegpt_member_handles') on conflict do nothing;

-- ===== 20261217136000_horsegpt_wiki_subject_dedupe.sql
-- HorseGPT: horse wiki shows one page per subject (2026-12-16). Target: Supabase project "HorseGPT APP". horsegpt schema only.
--
-- WHY: the wiki list grouped facts by the exact spelling of known_facts.subject_ref, while the subject page matched
-- lower(subject_ref). So "Cloverleaf barrel racing pattern" and "cloverleaf barrel racing pattern" (or a spelling with a
-- doubled space) were listed as two pages that both opened the same merged page. Nothing stopped two spellings being saved.
--
-- WHAT IT DOES
--   1. Merges spellings: for every subject (same kind group, event = result, same text ignoring case and extra spaces) the
--      spelling with the most facts (ties: earliest) becomes the one spelling. Facts with another spelling are moved to it.
--      A moved fact that would duplicate an existing one (same field, value and source) is retired instead (never deleted;
--      history is kept by the existing known_facts_log trigger).
--   2. Guard: a BEFORE INSERT/UPDATE trigger collapses spaces and re-uses the stored spelling when the same subject
--      already exists in another case, so a second spelling cannot be created again. Expression index for the lookup.
--   3. wiki_subjects and wiki_stats group by the lower-case, space-collapsed subject, so the list can never show twins.
--
-- PREVIEW (read-only): see the SELECTs at the bottom (they list the spellings that will be merged and the facts that move
-- or retire). UNDO: supabase/undo/UNDO_20261217132000_horsegpt_wiki_subject_dedupe.sql (functions/trigger only; merged
-- spellings are recorded in known_facts_log and in horsegpt_wiki_merge_log, so they can be moved back).

create index if not exists known_facts_subject_lower_idx on horsegpt.known_facts (lower(subject_ref));

create table if not exists horsegpt.wiki_merge_log (
  fact_id uuid not null,
  old_subject_ref text not null,
  new_subject_ref text not null,
  action text not null check (action in ('moved', 'retired_duplicate')),
  merged_at timestamptz not null default now()
);
alter table horsegpt.wiki_merge_log enable row level security;
alter table horsegpt.wiki_merge_log force row level security;
revoke all on horsegpt.wiki_merge_log from public, anon, authenticated;
grant select on horsegpt.wiki_merge_log to service_role;

create or replace function horsegpt.wiki_subject_key(p_ref text)
returns text language sql immutable set search_path = '' as $$
  select lower(btrim(regexp_replace(coalesce(p_ref, ''), '\s+', ' ', 'g')));
$$;
create or replace function horsegpt.wiki_kind_group(p_kind text)
returns text language sql immutable set search_path = '' as $$
  select case when p_kind = 'result' then 'event' else p_kind end;
$$;

-- 1. Merge
do $$
declare r record; v_dup boolean;
begin
  perform set_config('horsegpt.wiki_merge', 'on', true);
  for r in
    with g as (
      select horsegpt.wiki_kind_group(subject_kind) kg, horsegpt.wiki_subject_key(subject_ref) k, subject_ref,
             count(*) n, min(first_seen_at) f
        from horsegpt.known_facts group by 1, 2, 3),
    canon as (
      select distinct on (kg, k) kg, k, subject_ref canon from g order by kg, k, n desc, f, subject_ref)
    select f.id, f.subject_kind, f.subject_ref old_ref, c.canon, f.field, f.value_norm, f.source_id, f.status
      from horsegpt.known_facts f
      join canon c on c.kg = horsegpt.wiki_kind_group(f.subject_kind) and c.k = horsegpt.wiki_subject_key(f.subject_ref)
     where f.subject_ref <> c.canon
     order by f.first_seen_at, f.id
  loop
    select exists (select 1 from horsegpt.known_facts o
                    where o.subject_kind = r.subject_kind and o.subject_ref = r.canon and o.field = r.field
                      and o.value_norm = r.value_norm and o.source_id is not distinct from r.source_id) into v_dup;
    if v_dup then
      update horsegpt.known_facts set status = 'retired' where id = r.id and status <> 'retired';
      insert into horsegpt.wiki_merge_log (fact_id, old_subject_ref, new_subject_ref, action) values (r.id, r.old_ref, r.canon, 'retired_duplicate');
    else
      update horsegpt.known_facts set subject_ref = r.canon where id = r.id;
      insert into horsegpt.wiki_merge_log (fact_id, old_subject_ref, new_subject_ref, action) values (r.id, r.old_ref, r.canon, 'moved');
    end if;
  end loop;
end $$;

-- 2. Guard
create or replace function horsegpt.known_facts_one_spelling()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_ref text := btrim(regexp_replace(new.subject_ref, '\s+', ' ', 'g')); v_have text;
begin
  select o.subject_ref into v_have
    from horsegpt.known_facts o
   where lower(o.subject_ref) = lower(v_ref)
     and horsegpt.wiki_kind_group(o.subject_kind) = horsegpt.wiki_kind_group(new.subject_kind)
     and o.subject_ref <> v_ref and o.id is distinct from new.id
   group by o.subject_ref order by count(*) desc, o.subject_ref limit 1;
  -- also keep the spelling already stored when it is the exact same text
  new.subject_ref := coalesce(v_have, v_ref);
  return new;
end $$;
drop trigger if exists known_facts_one_spelling on horsegpt.known_facts;
create trigger known_facts_one_spelling before insert or update of subject_ref, subject_kind on horsegpt.known_facts
  for each row when (coalesce(current_setting('horsegpt.wiki_merge', true), 'off') <> 'on')
  execute function horsegpt.known_facts_one_spelling();

-- 3. Browse list and totals group by the normalised subject.
create or replace function horsegpt.wiki_subjects(p_kind text default null, p_q text default null, p_limit int default 40,
                                                  p_offset int default 0)
returns table (subject_kind text, subject_ref text, facts int, fields int, disputed int, last_checked timestamptz,
               sample_fields text[], total bigint)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare v_q text := nullif(btrim(regexp_replace(coalesce(p_q, ''), '[%_\\]', ' ', 'g')), '');
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_kind is not null and p_kind not in ('horse', 'person', 'event') then
    raise exception 'HG_BAD_KIND: horse, person or event' using errcode = '22023';
  end if;
  return query
  with v as (
    select horsegpt.wiki_kind_group(k.subject_kind) sk, k.subject_ref, horsegpt.wiki_subject_key(k.subject_ref) sref,
           k.field, k.status, k.last_confirmed_at
      from horsegpt.known_facts k
     where k.status <> 'retired'
       and (horsegpt.is_admin()
            or horsegpt.known_fact_visible(k.status, k.subject_kind, k.subject_ref, k.animal_id, k.event_id, k.rider_profile_id))
       and (p_kind is null or k.subject_kind = p_kind or (p_kind = 'event' and k.subject_kind = 'result'))
       and (v_q is null or k.subject_ref ilike '%' || v_q || '%' or k.value ilike '%' || v_q || '%')
  ), g as (
    select v.sk, v.sref, min(v.subject_ref) ref, count(*)::int n, count(distinct v.field)::int nf,
           count(*) filter (where v.status = 'disputed')::int nd, max(v.last_confirmed_at) lc,
           (array_agg(distinct v.field))[1:4] sf
      from v group by v.sk, v.sref
  )
  select g.sk, g.ref, g.n, g.nf, g.nd, g.lc, g.sf, count(*) over ()
    from g
   order by (v_q is not null and g.sref = horsegpt.wiki_subject_key(v_q)) desc, g.lc desc, g.ref
   limit least(greatest(coalesce(p_limit, 40), 1), 100) offset greatest(coalesce(p_offset, 0), 0);
end $$;

create or replace function horsegpt.wiki_stats()
returns table (facts bigint, horses bigint, people bigint, events bigint, from_our_data bigint, open_reviews bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  return query
  select count(*),
         count(distinct horsegpt.wiki_subject_key(k.subject_ref)) filter (where k.subject_kind = 'horse'),
         count(distinct horsegpt.wiki_subject_key(k.subject_ref)) filter (where k.subject_kind = 'person'),
         count(distinct horsegpt.wiki_subject_key(k.subject_ref)) filter (where k.subject_kind in ('event', 'result')),
         count(*) filter (where k.created_via = 'producer'),
         (select count(*) from horsegpt.fact_disputes d where d.status = 'open')
    from horsegpt.known_facts k
   where k.status <> 'retired'
     and (horsegpt.is_admin()
          or horsegpt.known_fact_visible(k.status, k.subject_kind, k.subject_ref, k.animal_id, k.event_id, k.rider_profile_id));
end $$;

revoke all on function horsegpt.known_facts_one_spelling(), horsegpt.wiki_subject_key(text), horsegpt.wiki_kind_group(text) from public, anon, authenticated;

-- PREVIEW (read-only; run BEFORE applying) ----------------------------------------------------------------------------
-- A. Subjects that exist under more than one spelling (these become one page each):
--    select horsegpt.wiki_kind_group(subject_kind) kind_group, horsegpt.wiki_subject_key(subject_ref) subject,
--           array_agg(distinct subject_ref) spellings, count(*) facts
--      from horsegpt.known_facts group by 1, 2
--     having count(distinct subject_ref) > 1 order by 2;
--    (The "Cloverleaf barrel racing pattern" pair shows here. Run the same without "having" filtered to
--     lower(subject_ref) like '%cloverleaf%' to see its rows.)
-- B. Facts that would be retired as exact duplicates after the merge (instead of moved):
--    select a.id, a.subject_ref, b.subject_ref canonical_like, a.field, a.value
--      from horsegpt.known_facts a join horsegpt.known_facts b
--        on a.id <> b.id and a.subject_kind = b.subject_kind and a.subject_ref <> b.subject_ref
--       and horsegpt.wiki_subject_key(a.subject_ref) = horsegpt.wiki_subject_key(b.subject_ref)
--       and a.field = b.field and a.value_norm = b.value_norm and a.source_id is not distinct from b.source_id;
insert into supabase_migrations.schema_migrations (version, name) values ('20261217136000', 'horsegpt_wiki_subject_dedupe') on conflict do nothing;

-- ===== 20261217137000_horsegpt_plan_daily_caps.sql
-- Plan daily AI caps (Kinnon's numbers, Dec 16): free 3, starter 30, plus 100, pro 300, max 600, business 100 per seat.
-- Agent actions now count a member with no plan as Free and let admins skip the cap, same as chat_quota().
-- Undo: supabase/undo/UNDO_20261217137000_horsegpt_plan_daily_caps.sql
update horsegpt.plan_limits pl set daily_questions = v.n
  from (values ('free', 3), ('starter', 30), ('plus', 100), ('pro', 300), ('max', 600), ('business', 100)) v(code, n)
 where pl.plan_code = v.code;

create or replace function horsegpt.agent_context()
returns table (age_group text, plan_code text, daily_limit int, used_today int)
language sql stable security definer set search_path = '' as $$
  select
    case when a.adult_on is not null and a.adult_on > current_date + interval '5 years' then 'under_13'
         else horsegpt.member_age_group(a.user_id) end,
    coalesce(a.plan_code, 'free'),
    case when horsegpt.chat_unlimited() then 100000
         else coalesce(horsegpt.plan_daily_cap(coalesce(a.plan_code, 'free')), 3) end,
    (select count(*)::int from horsegpt_lockbox.question_log q
      where q.link_id = horsegpt_lockbox.my_link() and q.asked_at > now() - interval '1 day')
    + (select count(*)::int from horsegpt.agent_actions x
      where x.user_id = a.user_id and x.status in ('done', 'undone') and coalesce(x.decided_at, x.created_at) > now() - interval '1 day')
  from horsegpt.accounts a
  where a.user_id = (select auth.uid()) and horsegpt.is_member();
$$;
revoke all on function horsegpt.agent_context() from public, anon;
grant execute on function horsegpt.agent_context() to authenticated;
insert into supabase_migrations.schema_migrations (version, name) values ('20261217137000', 'horsegpt_plan_daily_caps') on conflict do nothing;

-- ===== 20261217138000_horsegpt_coaching_share_handle.sql
-- Share a ride with a coach picked by name: the picker sends the coach's public handle, never a member number.
-- Same checks as coaching_share (it is called with the caller's own rights); unknown or hidden handle = not found.
-- Undo: drop function horsegpt.coaching_share_handle(uuid, text, text);
create or replace function horsegpt.coaching_share_handle(p_log uuid, p_handle text, p_note text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_user uuid := horsegpt.member_by_handle(p_handle); v_no bigint;
begin
  if v_user is null then raise exception 'coach not found'; end if;
  select a.member_no into v_no from horsegpt.accounts a where a.user_id = v_user;
  return horsegpt.coaching_share(p_log, v_no, p_note);
end $$;
revoke all on function horsegpt.coaching_share_handle(uuid, text, text) from public, anon;
grant execute on function horsegpt.coaching_share_handle(uuid, text, text) to authenticated;
insert into supabase_migrations.schema_migrations (version, name) values ('20261217138000', 'horsegpt_coaching_share_handle') on conflict do nothing;
