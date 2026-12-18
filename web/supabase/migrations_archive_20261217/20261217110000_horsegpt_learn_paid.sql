-- 20261217110000 horsegpt_learn_paid
-- Kinnon 2026-12-16 06:02Z: members can put a pay gate in front of their own Learn content (courses + videos) and make money.
-- Target: Supabase project "HorseGPT APP", schema horsegpt (+ one read-only view in schema yalls_id). Never touches fleet_ops or mail.
--
-- What it adds
--  * learn_prices: a creator's price on one course or video. access 'paid' = one-time price; 'members' = included in the
--    creator's monthly membership. No row = free (nothing changes for today's free content).
--  * learn_creator_plans: a creator's monthly membership price (unlocks all their 'members' items while active).
--  * learn_purchases / learn_memberships: one row per Checkout (Stripe TEST mode only while stripe_live_mode is off).
--  * creator_earnings: the ledger Yalls Cash pays from. One row per sale (+), refund or chargeback (-). Each row keeps the
--    platform fee % used, fee cents, creator net, the creator's age group and payout route ('member', or 'parent' for an
--    under-13 creator once parent accounts exist), test_mode, and payout_id/paid_out_at for Yalls Cash to fill.
--    Money is not paid out here and never through Stripe Connect.
--  * system_settings: learn_platform_fee_bps (2000 = 20%, a PICK for Kinnon) and learn_earnings_hold_days (14).
--  * The pay gate itself: the first lesson of a priced course stays open as a free preview; other lessons, lesson audio,
--    and a priced video's key/file are readable only by the author, admins, buyers, or active members.
--    Buyers keep access even if the course is later sent back for review. learn_videos.video_key / file_path are no longer
--    readable straight from the table by members (only through learn_videos_list / learn_video_get, which hide them when locked).
--
-- UNDO: web/supabase/undo/UNDO_20261217110000_horsegpt_learn_paid.sql (puts back the 20261217030000 definitions, drops the new
-- tables/functions/view and the two settings). Earnings rows are lost on undo: export creator_earnings first.

-- ===========================================================================
-- 1. TABLES
-- ===========================================================================
create table horsegpt.learn_prices (
  item_kind text not null check (item_kind in ('course', 'video')),
  item_id uuid not null,
  creator_id uuid not null references auth.users (id) on delete cascade,
  access text not null check (access in ('paid', 'members')),
  price_cents int check (price_cents is null or price_cents between 100 and 100000),
  currency text not null default 'usd' check (currency = 'usd'),
  updated_at timestamptz not null default now(),
  primary key (item_kind, item_id),
  constraint learn_prices_paid_has_price check ((access = 'paid') = (price_cents is not null))
);
create index learn_prices_creator_idx on horsegpt.learn_prices (creator_id);

create table horsegpt.learn_creator_plans (
  creator_id uuid primary key references auth.users (id) on delete cascade,
  monthly_cents int not null check (monthly_cents between 100 and 50000),
  blurb text not null default '' check (char_length(blurb) <= 300),
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table horsegpt.learn_purchases (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references auth.users (id) on delete cascade,
  creator_id uuid not null references auth.users (id) on delete cascade,
  item_kind text not null check (item_kind in ('course', 'video')),
  item_id uuid not null,
  item_title text not null,
  amount_cents int not null check (amount_cents between 100 and 100000),
  currency text not null default 'usd',
  status text not null default 'pending' check (status in ('pending', 'paid', 'refunded', 'canceled')),
  stripe_session_id text unique,
  stripe_payment_intent text,
  test_mode boolean,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  refunded_at timestamptz
);
create index learn_purchases_buyer_idx on horsegpt.learn_purchases (buyer_id, item_kind, item_id);
create index learn_purchases_creator_idx on horsegpt.learn_purchases (creator_id, created_at desc);
create index learn_purchases_pi_idx on horsegpt.learn_purchases (stripe_payment_intent) where stripe_payment_intent is not null;
create unique index learn_purchases_one_paid on horsegpt.learn_purchases (buyer_id, item_kind, item_id) where status = 'paid';

create table horsegpt.learn_memberships (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references auth.users (id) on delete cascade,
  creator_id uuid not null references auth.users (id) on delete cascade,
  monthly_cents int not null check (monthly_cents between 100 and 50000),
  status text not null default 'pending' check (status in ('pending', 'active', 'past_due', 'canceled')),
  stripe_session_id text unique,
  stripe_subscription_id text unique,
  current_period_end timestamptz,
  test_mode boolean,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  canceled_at timestamptz,
  constraint learn_memberships_not_self check (member_id <> creator_id)
);
create index learn_memberships_member_idx on horsegpt.learn_memberships (member_id, creator_id);
create index learn_memberships_creator_idx on horsegpt.learn_memberships (creator_id, status);
create unique index learn_memberships_one_live on horsegpt.learn_memberships (member_id, creator_id) where status in ('active', 'past_due');

create table horsegpt.creator_earnings (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references auth.users (id) on delete restrict,
  entry_kind text not null check (entry_kind in ('sale', 'refund', 'chargeback')),
  source_kind text not null check (source_kind in ('course', 'video', 'membership')),
  purchase_id uuid references horsegpt.learn_purchases (id) on delete restrict,
  membership_id uuid references horsegpt.learn_memberships (id) on delete restrict,
  buyer_id uuid references auth.users (id) on delete set null,
  item_title text not null,
  gross_cents int not null,
  platform_fee_bps int not null check (platform_fee_bps between 0 and 10000),
  platform_fee_cents int not null,
  net_cents int not null,
  currency text not null default 'usd',
  creator_age_group text not null check (creator_age_group in ('18_plus', '13_17', 'under_13', 'unknown')),
  payout_route text not null check (payout_route in ('member', 'parent')),
  available_on date not null,
  test_mode boolean not null,
  stripe_ref text not null unique,
  payout_id text,
  paid_out_at timestamptz,
  created_at timestamptz not null default now(),
  constraint creator_earnings_one_source check ((purchase_id is null) <> (membership_id is null)),
  constraint creator_earnings_sum check (gross_cents = platform_fee_cents + net_cents),
  constraint creator_earnings_sign check ((entry_kind = 'sale') = (gross_cents > 0))
);
create index creator_earnings_creator_idx on horsegpt.creator_earnings (creator_id, created_at desc);
create index creator_earnings_due_idx on horsegpt.creator_earnings (available_on) where payout_id is null;
create index creator_earnings_purchase_idx on horsegpt.creator_earnings (purchase_id) where purchase_id is not null;
create index creator_earnings_membership_idx on horsegpt.creator_earnings (membership_id) where membership_id is not null;
create index creator_earnings_buyer_idx on horsegpt.creator_earnings (buyer_id);

insert into horsegpt.system_settings (key, value, is_public, owner_only, description) values
  ('learn_platform_fee_bps', '2000'::jsonb, false, true,
   'HorseGPT fee on paid Learn sales and creator memberships, in basis points (2000 = 20%). Pick for Kinnon; snapshotted on each earnings row.'),
  ('learn_earnings_hold_days', '14'::jsonb, false, true,
   'Days a Learn sale waits (refund window) before Yalls Cash may pay it out.')
on conflict (key) do nothing;

-- ===========================================================================
-- 2. HELPERS
-- ===========================================================================
create or replace function horsegpt.learn_fee_bps()
returns int language sql stable security definer set search_path = '' as $$
  select least(greatest(coalesce((select (s.value #>> '{}')::int from horsegpt.system_settings s
                                  where s.key = 'learn_platform_fee_bps'), 2000), 0), 10000);
$$;

create or replace function horsegpt.learn_item_author(p_kind text, p_id uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select case p_kind when 'course' then (select c.author_id from horsegpt.learn_courses c where c.id = p_id)
                     when 'video' then (select v.author_id from horsegpt.learn_videos v where v.id = p_id) end;
$$;

-- May the signed-in member open this course/video's paid parts? Free items: yes.
create or replace function horsegpt.learn_unlocked(p_kind text, p_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  with pr as (select p.access, p.creator_id from horsegpt.learn_prices p where p.item_kind = p_kind and p.item_id = p_id)
  select case
    when not exists (select 1 from pr) then true
    when (select auth.uid()) is null then false
    when horsegpt.is_admin() then true
    when (select pr.creator_id from pr) = (select auth.uid()) then true
    when horsegpt.learn_item_author(p_kind, p_id) = (select auth.uid()) then true
    when exists (select 1 from horsegpt.learn_purchases b where b.buyer_id = (select auth.uid())
                 and b.item_kind = p_kind and b.item_id = p_id and b.status = 'paid') then true
    when (select pr.access from pr) = 'members' and exists (
           select 1 from horsegpt.learn_memberships m where m.member_id = (select auth.uid())
           and m.creator_id = (select pr.creator_id from pr) and m.status in ('active', 'past_due')
           and (m.current_period_end is null or m.current_period_end > now() - interval '3 days')) then true
    else false end;
$$;

-- Bought (or member of) this item: keeps access when the creator's item is sent back for review.
create or replace function horsegpt.learn_bought(p_kind text, p_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is not null
     and exists (select 1 from horsegpt.learn_prices p where p.item_kind = p_kind and p.item_id = p_id)
     and horsegpt.learn_unlocked(p_kind, p_id)
     and horsegpt.learn_item_author(p_kind, p_id) is distinct from (select auth.uid());
$$;

-- The free preview lesson of a course: its first lesson.
create or replace function horsegpt.learn_is_preview(p_lesson uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select l.id = (select f.id from horsegpt.learn_lessons f where f.course_id = l.course_id
                                  order by f.position, f.created_at limit 1)
                   from horsegpt.learn_lessons l where l.id = p_lesson), false);
$$;

create or replace function horsegpt.learn_lesson_open(p_lesson uuid, p_course uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.learn_unlocked('course', p_course) or horsegpt.learn_is_preview(p_lesson);
$$;

create or replace function horsegpt.learn_age_group(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case when horsegpt.is_minor_account(p_user) and horsegpt.member_age_group(p_user) <> '13_17' then 'under_13'
              else horsegpt.member_age_group(p_user) end;
$$;

-- ===========================================================================
-- 3. GATE: course visibility (buyers keep it), lessons, files, videos
-- ===========================================================================
create or replace function horsegpt.learn_course_visible(p_course uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select horsegpt.learn_item_visible(c.author_id, c.barn_id, c.status, c.hidden_at)
                          or (c.hidden_at is null and horsegpt.is_member() and horsegpt.learn_bought('course', c.id))
                   from horsegpt.learn_courses c where c.id = p_course), false);
$$;

drop policy learn_courses_select on horsegpt.learn_courses;
create policy learn_courses_select on horsegpt.learn_courses for select to authenticated
  using (horsegpt.learn_item_visible(author_id, barn_id, status, hidden_at)
         or (hidden_at is null and horsegpt.is_member() and horsegpt.learn_bought('course', id)));

drop policy learn_videos_select on horsegpt.learn_videos;
create policy learn_videos_select on horsegpt.learn_videos for select to authenticated
  using (horsegpt.learn_item_visible(author_id, barn_id, status, hidden_at)
         or (hidden_at is null and horsegpt.is_member() and horsegpt.learn_bought('video', id)));

drop policy learn_lessons_select on horsegpt.learn_lessons;
create policy learn_lessons_select on horsegpt.learn_lessons for select to authenticated
  using (horsegpt.learn_course_visible(course_id) and horsegpt.learn_lesson_open(id, course_id));

-- video_key / file_path only through the functions below
revoke select on horsegpt.learn_videos from authenticated;
grant select (id, title, about, topic, provider, course_id, author_id, barn_id, status, published_at, published_by,
              hidden_at, hidden_by, created_at, updated_at) on horsegpt.learn_videos to authenticated;

-- Course list: counts come from every lesson (a locked lesson is still counted), same columns as before.
create or replace function horsegpt.learn_course_totals(p_course uuid, out lesson_count int, out minutes int)
language sql stable security definer set search_path = '' as $$
  select count(*)::int, coalesce(sum(l.minutes), 0)::int from horsegpt.learn_lessons l
  where l.course_id = p_course and horsegpt.learn_course_visible(p_course);
$$;

create or replace function horsegpt.learn_courses_list(p_topic text default null)
returns table (id uuid, slug text, title text, summary text, topic text, level text, status text, mine boolean,
               author_name text, lesson_count int, done_count int, minutes int, last_opened_at timestamptz)
language sql stable set search_path = '' as $$
  select c.id, c.slug, c.title, c.summary, c.topic, c.level, c.status, c.author_id = (select auth.uid()),
         horsegpt.learn_author_name(c.author_id),
         (horsegpt.learn_course_totals(c.id)).lesson_count,
         (select count(*)::int from horsegpt.learn_progress p where p.course_id = c.id and p.user_id = (select auth.uid()) and p.done_at is not null),
         (horsegpt.learn_course_totals(c.id)).minutes,
         (select max(p.opened_at) from horsegpt.learn_progress p where p.course_id = c.id and p.user_id = (select auth.uid()))
  from horsegpt.learn_courses c
  where (p_topic is null or c.topic = p_topic)
  order by (c.author_id is null) desc, c.status = 'published' desc, c.sort, c.created_at desc
  limit 300;
$$;

-- Course outline: every lesson's title (locked ones too), with locked/preview flags. No lesson body here.
drop function horsegpt.learn_lessons_list(uuid);
create function horsegpt.learn_lessons_list(p_course uuid)
returns table (id uuid, slug text, "position" int, title text, minutes int, has_audio boolean, has_video boolean,
               done boolean, opened boolean, locked boolean, preview boolean)
language sql stable security definer set search_path = '' as $$
  select l.id, l.slug, l.position, l.title, l.minutes, l.audio_path is not null, l.video_key is not null,
         coalesce(p.done_at is not null, false), p.lesson_id is not null,
         not horsegpt.learn_lesson_open(l.id, l.course_id), horsegpt.learn_is_preview(l.id)
         and exists (select 1 from horsegpt.learn_prices pr where pr.item_kind = 'course' and pr.item_id = l.course_id)
  from horsegpt.learn_lessons l
  left join horsegpt.learn_progress p on p.lesson_id = l.id and p.user_id = (select auth.uid())
  where l.course_id = p_course and horsegpt.is_member() and horsegpt.learn_course_visible(p_course)
  order by l.position, l.created_at;
$$;

-- Videos: rows the member may see; video_key / file_path empty while locked.
create or replace function horsegpt.learn_videos_list(p_topic text default null)
returns table (id uuid, title text, about text, topic text, provider text, video_key text, status text, mine boolean,
               author_name text, course_slug text, course_title text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select v.id, v.title, v.about, v.topic, v.provider,
         case when horsegpt.learn_unlocked('video', v.id) then v.video_key end,
         v.status, v.author_id = (select auth.uid()),
         horsegpt.learn_author_name(v.author_id), c.slug, c.title, v.created_at
  from horsegpt.learn_videos v
  left join horsegpt.learn_courses c on c.id = v.course_id and horsegpt.learn_course_visible(c.id)
  where (p_topic is null or v.topic = p_topic)
    and (horsegpt.learn_item_visible(v.author_id, v.barn_id, v.status, v.hidden_at)
         or (v.hidden_at is null and horsegpt.is_member() and horsegpt.learn_bought('video', v.id)))
  order by (v.author_id = (select auth.uid())) desc, v.status = 'published' desc, v.created_at desc
  limit 300;
$$;

create or replace function horsegpt.learn_video_get(p_id uuid)
returns table (id uuid, title text, about text, topic text, provider text, video_key text, file_path text, status text,
               mine boolean, author_name text, barn_id uuid, barn_name text, course_slug text, course_title text,
               hidden boolean, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select v.id, v.title, v.about, v.topic, v.provider,
         case when horsegpt.learn_unlocked('video', v.id) then v.video_key end,
         case when horsegpt.learn_unlocked('video', v.id) then v.file_path end,
         v.status, v.author_id = (select auth.uid()), horsegpt.learn_author_name(v.author_id), v.barn_id,
         (select pr.name from horsegpt.profiles pr where pr.id = v.barn_id), c.slug, c.title, v.hidden_at is not null, v.created_at
  from horsegpt.learn_videos v
  left join horsegpt.learn_courses c on c.id = v.course_id and horsegpt.learn_course_visible(c.id)
  where v.id = p_id
    and (horsegpt.learn_item_visible(v.author_id, v.barn_id, v.status, v.hidden_at)
         or (v.hidden_at is null and horsegpt.is_member() and horsegpt.learn_bought('video', v.id)));
$$;

-- Storage: locked lesson audio and locked video files can't be opened.
create or replace function horsegpt.learn_file_ok(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and (
    horsegpt.is_admin()
    or exists (select 1 from horsegpt.learn_lessons l where l.audio_path = p_name and horsegpt.learn_course_visible(l.course_id)
               and horsegpt.learn_lesson_open(l.id, l.course_id))
    or exists (select 1 from horsegpt.learn_videos v where v.file_path = p_name
               and (horsegpt.learn_item_visible(v.author_id, v.barn_id, v.status, v.hidden_at)
                    or (v.hidden_at is null and horsegpt.learn_bought('video', v.id)))
               and horsegpt.learn_unlocked('video', v.id))
    or exists (select 1 from horsegpt.learn_videos v where v.file_path = p_name and v.author_id = (select auth.uid()))
    or exists (select 1 from horsegpt.learn_patterns p where p.file_path = p_name and p.file_shared
               and horsegpt.learn_item_visible(p.author_id, p.barn_id, p.status, p.hidden_at))
    or exists (select 1 from horsegpt.learn_voice_notes n where n.file_path = p_name and n.rider_id = (select auth.uid())
               and not horsegpt.blocked_either(n.coach_id) and horsegpt.account_active(n.coach_id)));
$$;

-- ===========================================================================
-- 4. ROW SECURITY on the new tables (members read their own; writes only through functions)
-- ===========================================================================
alter table horsegpt.learn_prices enable row level security;        alter table horsegpt.learn_prices force row level security;
alter table horsegpt.learn_creator_plans enable row level security; alter table horsegpt.learn_creator_plans force row level security;
alter table horsegpt.learn_purchases enable row level security;     alter table horsegpt.learn_purchases force row level security;
alter table horsegpt.learn_memberships enable row level security;   alter table horsegpt.learn_memberships force row level security;
alter table horsegpt.creator_earnings enable row level security;    alter table horsegpt.creator_earnings force row level security;

create policy learn_prices_select on horsegpt.learn_prices for select to authenticated using (horsegpt.is_member());
create policy learn_creator_plans_select on horsegpt.learn_creator_plans for select to authenticated using (horsegpt.is_member());
create policy learn_purchases_select on horsegpt.learn_purchases for select to authenticated
  using (buyer_id = (select auth.uid()) or horsegpt.is_admin());
create policy learn_memberships_select on horsegpt.learn_memberships for select to authenticated
  using (member_id = (select auth.uid()) or horsegpt.is_admin());
create policy creator_earnings_select on horsegpt.creator_earnings for select to authenticated
  using (creator_id = (select auth.uid()) or horsegpt.is_admin());

revoke all on horsegpt.learn_prices, horsegpt.learn_creator_plans, horsegpt.learn_purchases, horsegpt.learn_memberships,
  horsegpt.creator_earnings from anon, authenticated;
grant select on horsegpt.learn_prices, horsegpt.learn_creator_plans, horsegpt.learn_purchases, horsegpt.learn_memberships,
  horsegpt.creator_earnings to authenticated;
grant all on horsegpt.learn_prices, horsegpt.learn_creator_plans, horsegpt.learn_purchases, horsegpt.learn_memberships,
  horsegpt.creator_earnings to service_role;

-- ===========================================================================
-- 5. MEMBER FUNCTIONS
-- ===========================================================================
-- Set or clear a price. p_access: 'free' (removes the gate), 'paid' (one-time p_price_cents), 'members' (creator's membership).
create or replace function horsegpt.learn_price_set(p_kind text, p_id uuid, p_access text, p_price_cents int default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_author uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in as a member first' using errcode = '42501'; end if;
  if p_kind not in ('course', 'video') or p_access not in ('free', 'paid', 'members') then
    raise exception 'Unknown item or price type' using errcode = '22023';
  end if;
  v_author := horsegpt.learn_item_author(p_kind, p_id);
  if v_author is null or (v_author <> v_uid and not horsegpt.is_admin()) then
    raise exception 'HG_NOT_YOURS: only the person who made this can price it' using errcode = '42501';
  end if;
  if p_access = 'free' then
    delete from horsegpt.learn_prices where item_kind = p_kind and item_id = p_id;
  else
    if p_access = 'paid' and (p_price_cents is null or p_price_cents < 100 or p_price_cents > 100000) then
      raise exception 'HG_PRICE: pick a price from $1 to $1,000' using errcode = '22023';
    end if;
    if p_access = 'members' and not exists (select 1 from horsegpt.learn_creator_plans c where c.creator_id = v_author and c.active) then
      raise exception 'HG_NO_PLAN: set your monthly membership price first' using errcode = '22023';
    end if;
    insert into horsegpt.learn_prices (item_kind, item_id, creator_id, access, price_cents)
    values (p_kind, p_id, v_author, p_access, case when p_access = 'paid' then p_price_cents end)
    on conflict (item_kind, item_id) do update
      set access = excluded.access, price_cents = excluded.price_cents, updated_at = now();
  end if;
  insert into horsegpt.audit_log (actor, action, target_kind, target_id)
  values (v_uid, 'learn_price_' || p_access, 'learn_' || p_kind, p_id::text);
end $$;

create or replace function horsegpt.learn_creator_plan_set(p_monthly_cents int, p_blurb text default '', p_active boolean default true)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid());
begin
  if not horsegpt.is_member() then raise exception 'Sign in as a member first' using errcode = '42501'; end if;
  if p_monthly_cents is null or p_monthly_cents < 100 or p_monthly_cents > 50000 then
    raise exception 'HG_PRICE: pick a monthly price from $1 to $500' using errcode = '22023';
  end if;
  insert into horsegpt.learn_creator_plans (creator_id, monthly_cents, blurb, active)
  values (v_uid, p_monthly_cents, left(coalesce(p_blurb, ''), 300), coalesce(p_active, true))
  on conflict (creator_id) do update
    set monthly_cents = excluded.monthly_cents, blurb = excluded.blurb, active = excluded.active, updated_at = now();
end $$;

-- What a member sees on a gate: price, who sells it, whether it is open to them.
create or replace function horsegpt.learn_paywall(p_kind text, p_id uuid)
returns table (access text, price_cents int, creator_id uuid, creator_name text, membership_cents int, unlocked boolean,
               bought boolean, is_creator boolean)
language sql stable security definer set search_path = '' as $$
  select coalesce(p.access, 'free'), p.price_cents, p.creator_id, horsegpt.learn_author_name(p.creator_id),
         (select cp.monthly_cents from horsegpt.learn_creator_plans cp where cp.creator_id = p.creator_id and cp.active),
         horsegpt.learn_unlocked(p_kind, p_id), horsegpt.learn_bought(p_kind, p_id),
         horsegpt.learn_item_author(p_kind, p_id) = (select auth.uid())
  from (select 1) d
  left join horsegpt.learn_prices p on p.item_kind = p_kind and p.item_id = p_id
  where horsegpt.is_member()
    and case p_kind when 'course' then horsegpt.learn_course_visible(p_id)
                    when 'video' then exists (select 1 from horsegpt.learn_videos v where v.id = p_id
                         and (horsegpt.learn_item_visible(v.author_id, v.barn_id, v.status, v.hidden_at) or horsegpt.learn_bought('video', v.id)))
                    else false end;
$$;

-- Start a one-time purchase: a pending row the server turns into a Stripe Checkout.
create or replace function horsegpt.learn_purchase_start(p_kind text, p_id uuid)
returns table (purchase_id uuid, amount_cents int, item_title text, creator_name text)
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_price horsegpt.learn_prices%rowtype; v_title text; v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in as a member first' using errcode = '42501'; end if;
  select * into v_price from horsegpt.learn_prices p where p.item_kind = p_kind and p.item_id = p_id;
  if v_price.item_id is null or v_price.access <> 'paid' then raise exception 'HG_NOT_FOR_SALE: this is not for sale' using errcode = '22023'; end if;
  if not coalesce((select pw.unlocked is not null from horsegpt.learn_paywall(p_kind, p_id) pw), false) then
    raise exception 'HG_NOT_FOUND: that is not available' using errcode = '42501';
  end if;
  if v_price.creator_id = v_uid then raise exception 'HG_OWN: this is yours already' using errcode = '22023'; end if;
  if horsegpt.blocked_either(v_price.creator_id) or not horsegpt.account_active(v_price.creator_id) then
    raise exception 'HG_NOT_FOUND: that is not available' using errcode = '42501';
  end if;
  if horsegpt.learn_unlocked(p_kind, p_id) then raise exception 'HG_HAVE_IT: you already have this' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.learn_purchases b where b.buyer_id = v_uid and b.created_at > now() - interval '1 hour') >= 20 then
    raise exception 'HG_RATE_LIMIT: too many tries; wait an hour' using errcode = '54000';
  end if;
  v_title := case p_kind when 'course' then (select c.title from horsegpt.learn_courses c where c.id = p_id)
                         else (select v.title from horsegpt.learn_videos v where v.id = p_id) end;
  update horsegpt.learn_purchases set status = 'canceled'
  where buyer_id = v_uid and item_kind = p_kind and item_id = p_id and status = 'pending';
  insert into horsegpt.learn_purchases (buyer_id, creator_id, item_kind, item_id, item_title, amount_cents)
  values (v_uid, v_price.creator_id, p_kind, p_id, v_title, v_price.price_cents) returning id into v_id;
  return query select v_id, v_price.price_cents, v_title, horsegpt.learn_author_name(v_price.creator_id);
end $$;

create or replace function horsegpt.learn_membership_start(p_creator uuid)
returns table (membership_id uuid, monthly_cents int, creator_name text)
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_plan horsegpt.learn_creator_plans%rowtype; v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in as a member first' using errcode = '42501'; end if;
  select * into v_plan from horsegpt.learn_creator_plans c where c.creator_id = p_creator and c.active;
  if v_plan.creator_id is null then raise exception 'HG_NO_PLAN: this creator has no membership' using errcode = '22023'; end if;
  if p_creator = v_uid then raise exception 'HG_OWN: you cannot join your own membership' using errcode = '22023'; end if;
  if horsegpt.blocked_either(p_creator) or not horsegpt.account_active(p_creator) then
    raise exception 'HG_NOT_FOUND: that is not available' using errcode = '42501';
  end if;
  if exists (select 1 from horsegpt.learn_memberships m where m.member_id = v_uid and m.creator_id = p_creator
             and m.status in ('active', 'past_due')) then
    raise exception 'HG_HAVE_IT: you are already a member' using errcode = '22023';
  end if;
  update horsegpt.learn_memberships set status = 'canceled', canceled_at = now()
  where member_id = v_uid and creator_id = p_creator and status = 'pending';
  insert into horsegpt.learn_memberships (member_id, creator_id, monthly_cents)
  values (v_uid, p_creator, v_plan.monthly_cents) returning id into v_id;
  return query select v_id, v_plan.monthly_cents, horsegpt.learn_author_name(p_creator);
end $$;

-- Creator earnings page
create or replace function horsegpt.learn_my_earnings_summary()
returns table (sales int, gross_cents bigint, fee_cents bigint, net_cents bigint, pending_cents bigint, available_cents bigint,
               paid_out_cents bigint, members int, fee_bps int, hold_days int, payout_route text, test_only boolean)
language sql stable security definer set search_path = '' as $$
  select count(*) filter (where e.entry_kind = 'sale')::int,
         coalesce(sum(e.gross_cents), 0), coalesce(sum(e.platform_fee_cents), 0), coalesce(sum(e.net_cents), 0),
         coalesce(sum(e.net_cents) filter (where e.payout_id is null and e.available_on > current_date), 0),
         coalesce(sum(e.net_cents) filter (where e.payout_id is null and e.available_on <= current_date), 0),
         coalesce(sum(e.net_cents) filter (where e.payout_id is not null), 0),
         (select count(*)::int from horsegpt.learn_memberships m where m.creator_id = (select auth.uid()) and m.status in ('active', 'past_due')),
         horsegpt.learn_fee_bps(),
         coalesce((select (s.value #>> '{}')::int from horsegpt.system_settings s where s.key = 'learn_earnings_hold_days'), 14),
         case when horsegpt.learn_age_group((select auth.uid())) = 'under_13' then 'parent' else 'member' end,
         coalesce(bool_and(e.test_mode), true)
  from horsegpt.creator_earnings e
  where e.creator_id = (select auth.uid()) and horsegpt.is_member();
$$;

create or replace function horsegpt.learn_my_earnings(p_limit int default 100)
returns table (id uuid, entry_kind text, source_kind text, item_title text, gross_cents int, platform_fee_cents int,
               net_cents int, available_on date, status text, test_mode boolean, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select e.id, e.entry_kind, e.source_kind, e.item_title, e.gross_cents, e.platform_fee_cents, e.net_cents, e.available_on,
         case when e.payout_id is not null then 'paid_out' when e.available_on <= current_date then 'available' else 'pending' end,
         e.test_mode, e.created_at
  from horsegpt.creator_earnings e
  where e.creator_id = (select auth.uid()) and horsegpt.is_member()
  order by e.created_at desc
  limit least(greatest(coalesce(p_limit, 100), 1), 500);
$$;

-- The creator's priced items (for the earnings page and editors)
create or replace function horsegpt.learn_my_prices()
returns table (item_kind text, item_id uuid, title text, access text, price_cents int, sales int, link text)
language sql stable security definer set search_path = '' as $$
  select p.item_kind, p.item_id,
         coalesce((select c.title from horsegpt.learn_courses c where p.item_kind = 'course' and c.id = p.item_id),
                  (select v.title from horsegpt.learn_videos v where p.item_kind = 'video' and v.id = p.item_id)),
         p.access, p.price_cents,
         (select count(*)::int from horsegpt.learn_purchases b where b.item_kind = p.item_kind and b.item_id = p.item_id and b.status = 'paid'),
         case p.item_kind when 'course' then '/learn/courses/' || (select c.slug from horsegpt.learn_courses c where c.id = p.item_id)
                          else '/learn/videos/' || p.item_id end
  from horsegpt.learn_prices p
  where p.creator_id = (select auth.uid()) and horsegpt.is_member()
  order by p.updated_at desc;
$$;

-- ===========================================================================
-- 6. SERVER-ONLY FUNCTIONS (service_role: the Stripe return page and webhook)
-- ===========================================================================
create or replace function horsegpt.learn_add_earning(p_creator uuid, p_entry text, p_source text, p_purchase uuid,
  p_membership uuid, p_buyer uuid, p_title text, p_gross int, p_ref text, p_test boolean, p_fee_bps int default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_bps int := coalesce(p_fee_bps, horsegpt.learn_fee_bps()); v_fee int; v_age text; v_hold int; v_n int;
begin
  v_fee := round(p_gross::numeric * v_bps / 10000)::int;
  v_age := horsegpt.learn_age_group(p_creator);
  v_hold := coalesce((select (s.value #>> '{}')::int from horsegpt.system_settings s where s.key = 'learn_earnings_hold_days'), 14);
  insert into horsegpt.creator_earnings (creator_id, entry_kind, source_kind, purchase_id, membership_id, buyer_id, item_title,
    gross_cents, platform_fee_bps, platform_fee_cents, net_cents, creator_age_group, payout_route, available_on, test_mode, stripe_ref)
  values (p_creator, p_entry, p_source, p_purchase, p_membership, p_buyer, p_title, p_gross, v_bps, v_fee, p_gross - v_fee,
    v_age, case when v_age = 'under_13' then 'parent' else 'member' end,
    case when p_entry = 'sale' then current_date + v_hold else current_date end, coalesce(p_test, true), p_ref)
  on conflict (stripe_ref) do nothing;
  get diagnostics v_n = row_count;
  return v_n > 0;
end $$;

-- A finished one-time Checkout. Pays only the purchase it was made for, for exactly its amount, in USD.
create or replace function horsegpt.svc_learn_purchase_paid(p_purchase uuid, p_session text, p_amount int, p_currency text,
  p_payment_intent text, p_livemode boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare b horsegpt.learn_purchases%rowtype; v_test boolean;
begin
  select * into b from horsegpt.learn_purchases where id = p_purchase for update;
  if b.id is null then return 'refused_unknown'; end if;
  if coalesce(p_livemode, false) and not coalesce((select (s.value #>> '{}')::boolean from horsegpt.system_settings s
                                                  where s.key = 'stripe_live_mode'), false) then return 'refused_live'; end if;
  if b.stripe_session_id is not null and b.stripe_session_id <> p_session then return 'refused_session'; end if;
  if lower(coalesce(p_currency, '')) <> b.currency or p_amount <> b.amount_cents then return 'refused_amount'; end if;
  if b.status = 'paid' then return 'duplicate'; end if;
  if b.status not in ('pending', 'canceled') then return 'refused_status'; end if;
  if exists (select 1 from horsegpt.learn_purchases o where o.buyer_id = b.buyer_id and o.item_kind = b.item_kind
             and o.item_id = b.item_id and o.status = 'paid') then
    update horsegpt.learn_purchases set stripe_session_id = p_session where id = b.id;
    return 'refused_already_owned';
  end if;
  v_test := not coalesce(p_livemode, false);
  update horsegpt.learn_purchases set status = 'paid', paid_at = now(), stripe_session_id = p_session,
    stripe_payment_intent = p_payment_intent, test_mode = v_test where id = b.id;
  perform horsegpt.learn_add_earning(b.creator_id, 'sale', b.item_kind, b.id, null, b.buyer_id, b.item_title,
                                     b.amount_cents, 'sale:' || p_session, v_test);
  return 'paid';
end $$;

-- A paid membership invoice (first or renewal). Idempotent on the invoice id.
create or replace function horsegpt.svc_learn_membership_paid(p_membership uuid, p_invoice text, p_amount int, p_currency text,
  p_subscription text, p_period_end timestamptz, p_session text, p_livemode boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare m horsegpt.learn_memberships%rowtype; v_test boolean; v_new boolean;
begin
  select * into m from horsegpt.learn_memberships where id = p_membership for update;
  if m.id is null then return 'refused_unknown'; end if;
  if coalesce(p_livemode, false) and not coalesce((select (s.value #>> '{}')::boolean from horsegpt.system_settings s
                                                  where s.key = 'stripe_live_mode'), false) then return 'refused_live'; end if;
  if m.stripe_subscription_id is not null and p_subscription is not null and m.stripe_subscription_id <> p_subscription then
    return 'refused_subscription';
  end if;
  if lower(coalesce(p_currency, '')) <> 'usd' or p_amount < 1 or p_amount > m.monthly_cents then return 'refused_amount'; end if;
  if m.status = 'canceled' and m.started_at is not null then return 'refused_canceled'; end if;
  if m.status = 'pending' and exists (select 1 from horsegpt.learn_memberships o where o.member_id = m.member_id
             and o.creator_id = m.creator_id and o.status in ('active', 'past_due') and o.id <> m.id) then
    return 'refused_already_member';
  end if;
  v_test := not coalesce(p_livemode, false);
  update horsegpt.learn_memberships set status = 'active', started_at = coalesce(started_at, now()),
    stripe_session_id = coalesce(stripe_session_id, p_session), stripe_subscription_id = coalesce(stripe_subscription_id, p_subscription),
    current_period_end = greatest(coalesce(current_period_end, p_period_end), p_period_end), test_mode = v_test, canceled_at = null
  where id = m.id;
  v_new := horsegpt.learn_add_earning(m.creator_id, 'sale', 'membership', null, m.id, m.member_id,
    'Membership: ' || horsegpt.learn_author_name(m.creator_id), p_amount, 'sale:' || p_invoice, v_test);
  return case when v_new then 'paid' else 'duplicate' end;
end $$;

-- Subscription changes from Stripe (past_due, canceled, new period end).
create or replace function horsegpt.svc_learn_membership_status(p_subscription text, p_status text, p_period_end timestamptz)
returns text language plpgsql security definer set search_path = '' as $$
declare v_status text := case when p_status in ('active', 'trialing') then 'active' when p_status in ('past_due', 'unpaid') then 'past_due'
                              when p_status in ('canceled', 'incomplete_expired') then 'canceled' end;
begin
  if v_status is null then return 'ignored'; end if;
  update horsegpt.learn_memberships set status = v_status,
    current_period_end = coalesce(p_period_end, current_period_end),
    canceled_at = case when v_status = 'canceled' then coalesce(canceled_at, now()) else canceled_at end
  where stripe_subscription_id = p_subscription and status <> 'pending';
  return case when found then v_status else 'unknown' end;
end $$;

-- A refund or chargeback on a Learn purchase or membership invoice: a negative earnings row; a full refund of a purchase
-- takes the access away. p_ref = refund/dispute id (dedupe). p_sale_ref = the session id (purchase) or invoice id (membership).
create or replace function horsegpt.svc_learn_refund(p_kind text, p_ref text, p_payment_intent text, p_sale_ref text, p_amount int)
returns text language plpgsql security definer set search_path = '' as $$
declare e horsegpt.creator_earnings%rowtype; v_amt int; v_left int; v_new boolean;
begin
  if p_kind not in ('refund', 'chargeback') or coalesce(p_amount, 0) < 1 then return 'refused'; end if;
  select ce.* into e from horsegpt.creator_earnings ce
  where ce.entry_kind = 'sale' and (ce.stripe_ref = 'sale:' || p_sale_ref
        or ce.purchase_id = (select b.id from horsegpt.learn_purchases b where b.stripe_payment_intent = p_payment_intent and p_payment_intent is not null limit 1))
  limit 1;
  if e.id is null then return 'unknown'; end if;
  select e.gross_cents + coalesce(sum(r.gross_cents), 0) into v_left from horsegpt.creator_earnings r
  where r.entry_kind <> 'sale' and coalesce(r.purchase_id, r.membership_id) = coalesce(e.purchase_id, e.membership_id)
    and r.created_at >= e.created_at;
  v_amt := least(p_amount, greatest(v_left, 0));
  if v_amt < 1 then return 'duplicate'; end if;
  v_new := horsegpt.learn_add_earning(e.creator_id, p_kind, e.source_kind, e.purchase_id, e.membership_id, e.buyer_id, e.item_title,
                                      -v_amt, p_kind || ':' || p_ref, e.test_mode, e.platform_fee_bps);
  if not v_new then return 'duplicate'; end if;
  if e.purchase_id is not null and v_amt >= v_left then
    update horsegpt.learn_purchases set status = 'refunded', refunded_at = now() where id = e.purchase_id;
  end if;
  return p_kind;
end $$;

-- Session ids recorded right after Checkout is made (so the webhook / return page can match it).
create or replace function horsegpt.svc_learn_session_created(p_kind text, p_id uuid, p_session text)
returns void language sql volatile security definer set search_path = '' as $$
  update horsegpt.learn_purchases set stripe_session_id = p_session where p_kind = 'purchase' and id = p_id and status = 'pending';
  update horsegpt.learn_memberships set stripe_session_id = p_session where p_kind = 'membership' and id = p_id and status = 'pending';
$$;

-- Member's own membership (for cancel)
create or replace function horsegpt.svc_learn_membership_for(p_member uuid, p_creator uuid)
returns table (id uuid, stripe_subscription_id text, status text)
language sql stable security definer set search_path = '' as $$
  select m.id, m.stripe_subscription_id, m.status from horsegpt.learn_memberships m
  where m.member_id = p_member and m.creator_id = p_creator and m.status in ('active', 'past_due')
  order by m.created_at desc limit 1;
$$;

-- Yalls Cash: mark rows paid out (it pays from yalls_id.learn_earnings_due). Only unpaid, available, non-test rows.
create or replace function horsegpt.svc_learn_mark_paid_out(p_ids uuid[], p_payout_id text)
returns int language plpgsql security definer set search_path = '' as $$
declare v_n int;
begin
  if char_length(coalesce(p_payout_id, '')) < 3 then raise exception 'Payout id required' using errcode = '22023'; end if;
  update horsegpt.creator_earnings set payout_id = p_payout_id, paid_out_at = now()
  where id = any (p_ids) and payout_id is null and available_on <= current_date and not test_mode;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- ===========================================================================
-- 7. YALLS CASH WINDOW (read-only view for the yalls_id_reader role; ids + money only, no names)
-- ===========================================================================
create or replace view yalls_id.learn_earnings with (security_barrier = true) as
  select e.id as earning_id, e.creator_id as yalls_id, a.member_no, e.entry_kind, e.source_kind, e.gross_cents,
         e.platform_fee_bps, e.platform_fee_cents, e.net_cents, e.currency, e.creator_age_group, e.payout_route,
         e.available_on, e.test_mode, e.stripe_ref, e.payout_id, e.paid_out_at, e.created_at
  from horsegpt.creator_earnings e
  left join horsegpt.accounts a on a.user_id = e.creator_id;
revoke all on yalls_id.learn_earnings from public, anon, authenticated;
grant select on yalls_id.learn_earnings to yalls_id_reader;

-- ===========================================================================
-- 8. GRANTS
-- ===========================================================================
revoke all on function horsegpt.learn_fee_bps(), horsegpt.learn_item_author(text, uuid), horsegpt.learn_unlocked(text, uuid),
  horsegpt.learn_bought(text, uuid), horsegpt.learn_is_preview(uuid), horsegpt.learn_lesson_open(uuid, uuid),
  horsegpt.learn_age_group(uuid), horsegpt.learn_course_totals(uuid), horsegpt.learn_lessons_list(uuid),
  horsegpt.learn_price_set(text, uuid, text, int), horsegpt.learn_creator_plan_set(int, text, boolean),
  horsegpt.learn_paywall(text, uuid), horsegpt.learn_purchase_start(text, uuid), horsegpt.learn_membership_start(uuid),
  horsegpt.learn_my_earnings_summary(), horsegpt.learn_my_earnings(int), horsegpt.learn_my_prices(),
  horsegpt.learn_add_earning(uuid, text, text, uuid, uuid, uuid, text, int, text, boolean, int),
  horsegpt.svc_learn_purchase_paid(uuid, text, int, text, text, boolean),
  horsegpt.svc_learn_membership_paid(uuid, text, int, text, text, timestamptz, text, boolean),
  horsegpt.svc_learn_membership_status(text, text, timestamptz), horsegpt.svc_learn_refund(text, text, text, text, int),
  horsegpt.svc_learn_session_created(text, uuid, text), horsegpt.svc_learn_membership_for(uuid, uuid),
  horsegpt.svc_learn_mark_paid_out(uuid[], text)
  from public, anon;
-- used inside row rules / by members
grant execute on function horsegpt.learn_unlocked(text, uuid), horsegpt.learn_bought(text, uuid), horsegpt.learn_is_preview(uuid),
  horsegpt.learn_lesson_open(uuid, uuid), horsegpt.learn_course_totals(uuid), horsegpt.learn_item_author(text, uuid),
  horsegpt.learn_lessons_list(uuid), horsegpt.learn_price_set(text, uuid, text, int),
  horsegpt.learn_creator_plan_set(int, text, boolean), horsegpt.learn_paywall(text, uuid), horsegpt.learn_purchase_start(text, uuid),
  horsegpt.learn_membership_start(uuid), horsegpt.learn_my_earnings_summary(), horsegpt.learn_my_earnings(int),
  horsegpt.learn_my_prices()
  to authenticated;
revoke execute on function horsegpt.learn_fee_bps(), horsegpt.learn_age_group(uuid),
  horsegpt.learn_add_earning(uuid, text, text, uuid, uuid, uuid, text, int, text, boolean, int),
  horsegpt.svc_learn_purchase_paid(uuid, text, int, text, text, boolean),
  horsegpt.svc_learn_membership_paid(uuid, text, int, text, text, timestamptz, text, boolean),
  horsegpt.svc_learn_membership_status(text, text, timestamptz), horsegpt.svc_learn_refund(text, text, text, text, int),
  horsegpt.svc_learn_session_created(text, uuid, text), horsegpt.svc_learn_membership_for(uuid, uuid),
  horsegpt.svc_learn_mark_paid_out(uuid[], text)
  from authenticated;
grant execute on function horsegpt.svc_learn_purchase_paid(uuid, text, int, text, text, boolean),
  horsegpt.svc_learn_membership_paid(uuid, text, int, text, text, timestamptz, text, boolean),
  horsegpt.svc_learn_membership_status(text, text, timestamptz), horsegpt.svc_learn_refund(text, text, text, text, int),
  horsegpt.svc_learn_session_created(text, uuid, text), horsegpt.svc_learn_membership_for(uuid, uuid),
  horsegpt.svc_learn_mark_paid_out(uuid[], text)
  to service_role;

-- ===========================================================================
-- 9. SAFETY EPILOGUE
-- ===========================================================================
do $$
declare t text;
begin
  foreach t in array array['horsegpt.learn_prices', 'horsegpt.learn_creator_plans', 'horsegpt.learn_purchases',
    'horsegpt.learn_memberships', 'horsegpt.creator_earnings'] loop
    execute format('alter table %s enable row level security', t);
    execute format('alter table %s force row level security', t);
    execute format('revoke all on table %s from anon', t);
  end loop;
end $$;
