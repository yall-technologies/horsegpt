-- HorseGPT plans, billing (Stripe TEST mode only) and admin tools (2026-12-16).
-- Target: Supabase project "HorseGPT APP", schemas horsegpt and horsegpt_lockbox only.
-- Nothing here reads or changes fleet_ops, mail or public.
--
-- PLAIN-ENGLISH SUMMARY (for a non-programmer)
--   Plans: the six HorseGPT plans (Free, Starter, Plus, Pro, Max, Business) are rows in a table with price,
--   yearly price, daily question cap, an on/off switch and the Stripe TEST price ids. A feature list says which
--   plan gets each chat feature; features Kinnon has not decided yet are marked "decision pending".
--   Members can read the plans and the feature list. Only the Owner admin can change them, and every change
--   is written to the audit log.
--   Billing: a member ticks the renewal box and starts checkout; the box, the terms version and a hash of the
--   wording are stored with the subscription. Stripe sends notices (webhooks) to a server function; each notice
--   is checked, stored once (never twice) and then copied into HorseGPT's own mirror tables: subscriptions,
--   invoices (ids and amounts only, never card numbers), refunds and chargebacks. Each sale, refund and
--   chargeback also becomes one row in sale_events, which the separate commission system reads. HorseGPT pays
--   no commission. Stripe customer ids and the raw Stripe notices sit in the private lockbox.
--   Business plan: the owner buys seats, adds people by email, gives roles; a 4th person is refused on 3 seats.
--   Daily caps: my_plan() tells the app the member's plan, daily cap and questions left today; plan_allows()
--   says whether the member's plan includes a feature. Billing keeps horsegpt.accounts.plan_code up to date
--   (the column the chat work reads for its daily limit).
--   Admin: Owner and Helper roles; an audit log nobody can edit; switches (Stop AI calls, Pause new paid
--   sign-ups, and optional features, with a second confirm before turning on anything that touches money);
--   system settings (grace days, quota time zone, renewal terms version, site banner, brand draft/publish); member lookup and freeze / ban /
--   unfreeze with a reason (freezing or banning cancels paid plans at once); refunds in Stripe test mode with a
--   per-Helper limit; impersonation sessions only with consent and an automatic end; alerts; and dashboard
--   numbers (per day, per plan, revenue). (AI cost ledger, AI budget cap and prompts are in the chat work.)
--
-- CHANGES TO EXISTING OBJECTS (called out):
--   * horsegpt.admins gets columns role ('owner' | 'helper'), refund_limit_cents, granted_by, granted_at.
--     Existing admin rows become 'helper'; the account with email admin@yallsai.com becomes 'owner' (ADM-01).
--   * horsegpt.accounts gets plan_code (only if the column does not exist yet; same definition as the chat work).
--     Billing sets it whenever a subscription or seat changes. Members cannot write it.
--   * horsegpt.guard_account_fields() is replaced: same rules, plus status may change only inside
--     horsegpt.admin_set_member_status() (which sets horsegpt.allow_status_change for that one statement).
--   * New triggers on horsegpt.report_actions, horsegpt.inviter_corrections and horsegpt.admins copy each
--     admin action into the audit log, and a before-delete trigger on horsegpt.accounts queues a Stripe cancel.
--
-- UNDO (run as the database owner, in this order):
--   drop trigger if exists accounts_billing_cancel_on_delete on horsegpt.accounts;
--   drop trigger if exists report_actions_audit on horsegpt.report_actions;
--   drop trigger if exists inviter_corrections_audit on horsegpt.inviter_corrections;
--   drop trigger if exists admins_audit on horsegpt.admins;
--   drop trigger if exists subscriptions_sync_plan_code on horsegpt.subscriptions;
--   drop trigger if exists team_seats_sync_plan_code on horsegpt.team_seats;
--   drop function if exists horsegpt.billing_sync_plan_code_trg() cascade;
--   drop function if exists horsegpt.billing_sync_plan_code(uuid) cascade;
--   drop function if exists horsegpt.billing_cancel_on_account_delete() cascade;
--   drop function if exists horsegpt.audit_from_report_action() cascade;
--   drop function if exists horsegpt.audit_from_inviter_correction() cascade;
--   drop function if exists horsegpt.audit_from_admins() cascade;
--   drop table if exists horsegpt.billing_notices_sent, horsegpt.price_changes, horsegpt.impersonation_sessions,
--     horsegpt.admin_alerts, horsegpt.sale_events,
--     horsegpt.refunds, horsegpt.invoices, horsegpt.team_seats, horsegpt.checkout_intents, horsegpt.subscriptions,
--     horsegpt.plan_features, horsegpt.features, horsegpt.plans, horsegpt.feature_flags, horsegpt.system_settings,
--     horsegpt.audit_log cascade;
--   drop table if exists horsegpt_lockbox.billing_customers, horsegpt_lockbox.stripe_events,
--     horsegpt_lockbox.billing_jobs, horsegpt_lockbox.seat_contacts cascade;
--   drop function if exists horsegpt.is_owner(), horsegpt.audit_write(text, text, text, jsonb, jsonb, text),
--     horsegpt.forbid_change(), horsegpt.setting(text), horsegpt.flag_on(text), horsegpt.sub_entitled(text, timestamptz),
--     horsegpt.billing_plan_of(uuid), horsegpt.questions_used_today(uuid), horsegpt.quota_day_start(),
--     horsegpt.my_plan(), horsegpt.plan_allows(text), horsegpt.plan_feature_matrix(),
--     horsegpt.flags(), horsegpt.public_settings(), horsegpt.raise_alert(text, text, text),
--     horsegpt.can_manage_team(uuid), horsegpt.queue_cancel_for(uuid, text),
--     horsegpt.billing_start_checkout(text, text, int, boolean, text, text), horsegpt.billing_request_cancel(),
--     horsegpt.billing_request_resume(), horsegpt.team_check_seat_change(uuid, int),
--     horsegpt.team_seat_add(uuid, text, text), horsegpt.team_seat_remove(uuid), horsegpt.team_seat_set_role(uuid, text),
--     horsegpt.team_seat_accept(uuid), horsegpt.team_seat_list(uuid), horsegpt.my_team_invites(),
--     horsegpt.stripe_apply_event(jsonb, jsonb), horsegpt.stripe_apply_refund(jsonb, text, jsonb, timestamptz),
--     horsegpt.svc_checkout_context(uuid), horsegpt.svc_checkout_session_created(uuid, text),
--     horsegpt.svc_customer_for(uuid), horsegpt.svc_link_customer(uuid, text), horsegpt.svc_pending_jobs(),
--     horsegpt.svc_job_done(uuid, text),
--     horsegpt.svc_billing_notices_due(), horsegpt.svc_mark_notice_sent(uuid, text, timestamptz),
--     horsegpt.admin_home(), horsegpt.admin_find_members(text),
--     horsegpt.admin_member_detail(uuid), horsegpt.admin_set_member_status(uuid, text, text),
--     horsegpt.admin_update_plan(text, jsonb, text), horsegpt.admin_set_plan_feature(text, text, boolean, int, text),
--     horsegpt.admin_set_feature_status(text, text, text), horsegpt.admin_set_flag(text, boolean, text),
--     horsegpt.admin_set_setting(text, jsonb, text), horsegpt.admin_publish_brand(text),
--     horsegpt.admin_request_refund(uuid, int, text), horsegpt.admin_usage_daily(date, date),
--     horsegpt.admin_plan_counts(),
--     horsegpt.admin_revenue_daily(date, date), horsegpt.admin_audit_log(text, uuid, int), horsegpt.admin_ack_alert(uuid),
--     horsegpt.admin_stripe_events(int),
--     horsegpt.admin_impersonation_start(uuid, text, int), horsegpt.admin_impersonation_end(uuid),
--     horsegpt.admin_list_admins() cascade;
--   -- restore the earlier guard (from 20261216000000_horsegpt_review_fixes.sql, section 5) by re-running it.
--   -- accounts.plan_code: leave it if the chat work's migration is applied (it owns the column); else:
--   -- alter table horsegpt.accounts drop column if exists plan_code;
--   alter table horsegpt.admins drop column if exists role, drop column if exists refund_limit_cents,
--     drop column if exists granted_by, drop column if exists granted_at;

-- ===========================================================================
-- 0. ADMIN ROLES (ADM-01, ADM-02)
-- ===========================================================================
alter table horsegpt.admins
  add column role text not null default 'helper' check (role in ('owner', 'helper')),
  add column refund_limit_cents int check (refund_limit_cents is null or refund_limit_cents >= 0),
  add column granted_by uuid references auth.users (id) on delete set null,
  add column granted_at timestamptz not null default now();
create index admins_granted_by_idx on horsegpt.admins (granted_by);

-- ADM-01: admin@yallsai.com is the Owner (only if that account already exists; otherwise add it by a later
-- reviewed change once it signs up).
insert into horsegpt.admins (user_id, role, note)
select a.user_id, 'owner', 'ADM-01 owner'
from horsegpt.accounts a join auth.users u on u.id = a.user_id
where lower(u.email) = 'admin@yallsai.com'
on conflict (user_id) do update set role = 'owner';

create or replace function horsegpt.is_owner()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.admins ad where ad.user_id = (select auth.uid()) and ad.role = 'owner')
     and horsegpt.is_member();
$$;

-- ===========================================================================
-- 1. AUDIT LOG (ADM-26): append-only, admins read, written only by functions/triggers
-- ===========================================================================
create table horsegpt.audit_log (
  id bigint primary key generated always as identity,
  actor uuid references auth.users (id) on delete set null,
  action text not null check (action ~ '^[a-z_.]{3,60}$'),
  target_kind text check (target_kind is null or char_length(target_kind) <= 40),
  target_id text check (target_id is null or char_length(target_id) <= 200),
  before jsonb,
  after jsonb,
  reason text check (reason is null or char_length(reason) <= 1000),
  at timestamptz not null default now()
);
create index audit_log_at_idx on horsegpt.audit_log (at desc);
create index audit_log_actor_idx on horsegpt.audit_log (actor, at desc);
create index audit_log_action_idx on horsegpt.audit_log (action, at desc);

create or replace function horsegpt.forbid_change()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'HG_APPEND_ONLY: % rows cannot be changed or removed', tg_table_name using errcode = '42501';
end $$;
create trigger audit_log_append_only before update or delete on horsegpt.audit_log
  for each row execute function horsegpt.forbid_change();
create trigger audit_log_no_truncate before truncate on horsegpt.audit_log
  for each statement execute function horsegpt.forbid_change();

create or replace function horsegpt.audit_write(p_action text, p_target_kind text, p_target_id text,
  p_before jsonb, p_after jsonb, p_reason text)
returns void language sql volatile security definer set search_path = '' as $$
  insert into horsegpt.audit_log (actor, action, target_kind, target_id, before, after, reason)
  values ((select auth.uid()), p_action, p_target_kind, left(p_target_id, 200), p_before, p_after,
          nullif(left(btrim(coalesce(p_reason, '')), 1000), ''));
$$;

alter table horsegpt.audit_log enable row level security;
alter table horsegpt.audit_log force row level security;
create policy audit_log_admin_select on horsegpt.audit_log for select to authenticated using (horsegpt.is_admin());

-- existing admin actions flow into the audit log too
create or replace function horsegpt.audit_from_report_action()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into horsegpt.audit_log (actor, action, target_kind, target_id, after, reason)
  values (new.acted_by, 'report.' || new.action, 'report', new.report_id::text,
          jsonb_build_object('action', new.action), new.note);
  return new;
end $$;
create trigger report_actions_audit after insert on horsegpt.report_actions
  for each row execute function horsegpt.audit_from_report_action();

create or replace function horsegpt.audit_from_inviter_correction()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into horsegpt.audit_log (actor, action, target_kind, target_id, before, after, reason)
  values (new.corrected_by, 'inviter.correct', 'member', new.user_id::text,
          jsonb_build_object('invited_by', new.old_inviter), jsonb_build_object('invited_by', new.new_inviter), new.reason);
  return new;
end $$;
create trigger inviter_corrections_audit after insert on horsegpt.inviter_corrections
  for each row execute function horsegpt.audit_from_inviter_correction();

create or replace function horsegpt.audit_from_admins()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into horsegpt.audit_log (actor, action, target_kind, target_id, before, after)
  values ((select auth.uid()), 'admin.' || lower(tg_op), 'admin',
          coalesce(new.user_id, old.user_id)::text,
          case when tg_op <> 'INSERT' then jsonb_build_object('role', old.role, 'refund_limit_cents', old.refund_limit_cents) end,
          case when tg_op <> 'DELETE' then jsonb_build_object('role', new.role, 'refund_limit_cents', new.refund_limit_cents) end);
  return coalesce(new, old);
end $$;
create trigger admins_audit after insert or update or delete on horsegpt.admins
  for each row execute function horsegpt.audit_from_admins();

-- ===========================================================================
-- 2. SWITCHES AND SETTINGS (ADM-17, ADM-27, ADM-28, BIL-29, BIL-30)
-- ===========================================================================
create table horsegpt.feature_flags (
  key text primary key check (key ~ '^[a-z0-9_]{2,60}$'),
  enabled boolean not null default false,
  touches_money boolean not null default false,
  description text not null check (char_length(description) between 2 and 300),
  changed_by uuid references auth.users (id) on delete set null,
  changed_at timestamptz,
  note text check (note is null or char_length(note) <= 500),
  pending_on_by uuid references auth.users (id) on delete set null,
  pending_on_at timestamptz
);
create index feature_flags_changed_by_idx on horsegpt.feature_flags (changed_by);
create index feature_flags_pending_by_idx on horsegpt.feature_flags (pending_on_by);
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('stop_ai', false, false, 'Stop AI calls: every chat shows "HorseGPT is paused".'),
  ('pause_paid_signups', false, false, 'Pause new paid sign-ups: existing plans keep working.'),
  ('free_trials', true, true, 'Free trial of a paid plan (7 days of Plus, once per person).'),
  ('promo_codes', true, true, 'Promo codes and coupons at Stripe Checkout.'),
  ('business_plan', true, true, 'Business plan checkout and seats.'),
  ('parent_pays_for_child', false, true, 'A parent pays for a child''s plan (pick, not yet approved).'),
  ('impersonation', true, false, 'Admins may see what a member sees, only with consent, 30 minutes at most.');

create table horsegpt.system_settings (
  key text primary key check (key ~ '^[a-z0-9_]{2,60}$'),
  value jsonb not null,
  is_public boolean not null default false,
  owner_only boolean not null default true,
  description text not null check (char_length(description) between 2 and 300),
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);
create index system_settings_updated_by_idx on horsegpt.system_settings (updated_by);
insert into horsegpt.system_settings (key, value, is_public, owner_only, description) values
  ('grace_days', '7'::jsonb, false, true, 'Days a declined renewal keeps the paid plan while Stripe retries (BIL-16 pick).'),
  ('quota_timezone', '"America/Denver"'::jsonb, false, true, 'Time zone where daily question caps reset at midnight (pick).'),
  ('renewal_terms_version', '"2026-12-16-draft"'::jsonb, true, true, 'Current renewal terms version shown next to the pay button (lawyer to finalize).'),
  ('site_banner', 'null'::jsonb, true, false, 'Site banner text, for example maintenance tonight. null hides it.'),
  ('brand_draft', '{"logo":"gold-rope","colors":{},"type":{}}'::jsonb, false, false, 'Brand draft: logo, colors, type tokens.'),
  ('brand', '{"logo":"gold-rope","colors":{},"type":{}}'::jsonb, true, true, 'Published brand (copied from brand_draft by publish).'),
  ('helper_default_refund_limit_cents', '0'::jsonb, false, true, 'Refund limit for Helpers with no limit of their own.');

create or replace function horsegpt.setting(p_key text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select s.value from horsegpt.system_settings s where s.key = p_key;
$$;
create or replace function horsegpt.flag_on(p_key text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select f.enabled from horsegpt.feature_flags f where f.key = p_key), false);
$$;

alter table horsegpt.feature_flags enable row level security;
alter table horsegpt.feature_flags force row level security;
alter table horsegpt.system_settings enable row level security;
alter table horsegpt.system_settings force row level security;
create policy feature_flags_admin_select on horsegpt.feature_flags for select to authenticated using (horsegpt.is_admin());
create policy system_settings_admin_select on horsegpt.system_settings for select to authenticated using (horsegpt.is_admin());

-- Members (the app) read switches and public settings through these doors.
create or replace function horsegpt.flags()
returns table (key text, enabled boolean)
language sql stable security definer set search_path = '' as $$
  select f.key, f.enabled from horsegpt.feature_flags f where horsegpt.is_member() order by f.key;
$$;
create or replace function horsegpt.public_settings()
returns table (key text, value jsonb)
language sql stable security definer set search_path = '' as $$
  select s.key, s.value from horsegpt.system_settings s where s.is_public and horsegpt.is_member() order by s.key;
$$;

-- Alerts to Kinnon (ADM-25): rows here; the app/email side sends them.
create table horsegpt.admin_alerts (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('payment_failed', 'webhook_failed', 'chargeback', 'other')),
  period_key text not null default '',
  message text not null check (char_length(message) <= 1000),
  created_at timestamptz not null default now(),
  ack_at timestamptz,
  ack_by uuid references auth.users (id) on delete set null,
  unique (kind, period_key)
);
create index admin_alerts_open_idx on horsegpt.admin_alerts (created_at desc) where ack_at is null;
create index admin_alerts_ack_by_idx on horsegpt.admin_alerts (ack_by);
alter table horsegpt.admin_alerts enable row level security;
alter table horsegpt.admin_alerts force row level security;
create policy admin_alerts_admin_select on horsegpt.admin_alerts for select to authenticated using (horsegpt.is_admin());

create or replace function horsegpt.raise_alert(p_kind text, p_period_key text, p_message text)
returns void language sql volatile security definer set search_path = '' as $$
  insert into horsegpt.admin_alerts (kind, period_key, message)
  values (p_kind, coalesce(p_period_key, ''), left(p_message, 1000))
  on conflict (kind, period_key) do nothing;
$$;

-- ===========================================================================
-- 3. PLANS AND FEATURES (BIL-01..04, BIL-07..09, BIL-19, BIL-21, BIL-23)
-- ===========================================================================
create table horsegpt.plans (
  slug text primary key check (slug ~ '^[a-z][a-z0-9_]{1,30}$'),
  name text not null check (char_length(btrim(name)) between 2 and 40),
  tagline text check (tagline is null or char_length(tagline) <= 160),
  price_cents int check (price_cents is null or price_cents >= 0),          -- monthly; null = price not set
  yearly_price_cents int check (yearly_price_cents is null or yearly_price_cents >= 0),
  per_seat boolean not null default false,
  price_note text check (price_note is null or char_length(price_note) <= 120),
  daily_cap int not null check (daily_cap >= 0),                            -- per member, or per seat on Business
  fair_use boolean not null default false,
  trial_days int not null default 0 check (trial_days between 0 and 31),
  recommended boolean not null default false,
  active boolean not null default true,
  sort int not null default 100,
  stripe_price_id_month text check (stripe_price_id_month is null or stripe_price_id_month ~ '^price_[A-Za-z0-9]{6,80}$'),
  stripe_price_id_year text check (stripe_price_id_year is null or stripe_price_id_year ~ '^price_[A-Za-z0-9]{6,80}$'),
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);
create unique index plans_one_recommended on horsegpt.plans (recommended) where recommended;
create unique index plans_price_month_key on horsegpt.plans (stripe_price_id_month);
create unique index plans_price_year_key on horsegpt.plans (stripe_price_id_year);
create index plans_updated_by_idx on horsegpt.plans (updated_by);
create trigger plans_touch before update on horsegpt.plans for each row execute function horsegpt.touch_updated_at();

-- Prices and caps from the PRD (BIL-01..03). Yearly = 10 x monthly (PRD pick: 2 months free).
-- Business seat price is NOT set (PRD: $25 is only a proposal), so Business cannot be bought until the Owner sets it.
insert into horsegpt.plans (slug, name, tagline, price_cents, yearly_price_cents, per_seat, price_note, daily_cap, fair_use, trial_days, recommended, sort) values
  ('free', 'Free', 'Try HorseGPT with a few questions a day.', 0, 0, false, null, 3, false, 0, false, 10),
  ('starter', 'Starter', 'For riders who ask a question most days.', 800, 8000, false, null, 30, false, 0, false, 20),
  ('plus', 'Plus', 'For riders, owners and breeders who use HorseGPT every day.', 2000, 20000, false, null, 100, false, 7, true, 30),
  ('pro', 'Pro', 'For trainers and busy barns.', 10000, 100000, false, null, 300, false, 0, false, 40),
  ('max', 'Max', 'For the heaviest users (fair use).', 20000, 200000, false, null, 600, true, 0, false, 50),
  ('business', 'Business', 'For farms and businesses with a team.', null, null, true, 'Per seat, price to be set', 100, false, 0, false, 60);

create table horsegpt.features (
  key text primary key check (key ~ '^[a-z0-9_]{2,60}$'),
  name text not null check (char_length(btrim(name)) between 2 and 80),
  grp text not null check (grp in ('chat', 'files', 'voice', 'horses', 'team')),
  status text not null default 'decision_pending' check (status in ('decided', 'decision_pending')),
  note text check (note is null or char_length(note) <= 300),
  sort int not null default 100
);
create table horsegpt.plan_features (
  plan_slug text not null references horsegpt.plans (slug) on update cascade on delete cascade,
  feature_key text not null references horsegpt.features (key) on update cascade on delete cascade,
  included boolean not null default true,
  limit_value int check (limit_value is null or limit_value >= 0),
  primary key (plan_slug, feature_key)
);
create index plan_features_feature_idx on horsegpt.plan_features (feature_key);

-- BIL-08: every chat feature competitors offer is listed; undecided ones stay "decision_pending" (never hidden).
insert into horsegpt.features (key, name, grp, status, note, sort) values
  ('chat_questions', 'Horse questions with sources', 'chat', 'decided', null, 10),
  ('chat_history', 'Saved chat history', 'chat', 'decided', null, 20),
  ('projects', 'Projects (group chats and files)', 'chat', 'decision_pending', 'Kinnon decides the tier', 30),
  ('memory', 'Memory across chats', 'chat', 'decision_pending', 'Kinnon decides the tier', 40),
  ('web_search', 'Web search', 'chat', 'decision_pending', 'Can''t-ship list: Kinnon decides', 50),
  ('deep_research', 'Deep research', 'chat', 'decision_pending', 'Can''t-ship list: Kinnon decides', 60),
  ('model_choice', 'Choose the AI model', 'chat', 'decision_pending', 'Kinnon decides the tier', 70),
  ('code_running', 'Code running', 'chat', 'decision_pending', 'Can''t-ship list: Kinnon decides', 80),
  ('agents', 'Agents', 'chat', 'decision_pending', 'Can''t-ship list: Kinnon decides', 90),
  ('connectors', 'Connectors to other apps', 'chat', 'decision_pending', 'Can''t-ship list: Kinnon decides', 100),
  ('share_chat', 'Share a chat', 'chat', 'decision_pending', 'Kinnon decides the tier', 110),
  ('photo_questions', 'Ask about a photo', 'files', 'decided', 'RS proposal: Plus and up (pick, not yet approved)', 200),
  ('pdf_upload', 'Upload a PDF', 'files', 'decided', 'RS proposal: Plus and up (pick, not yet approved)', 210),
  ('file_upload', 'Upload other files', 'files', 'decision_pending', 'Can''t-ship list: Kinnon decides', 220),
  ('image_making', 'Make images', 'files', 'decision_pending', 'Can''t-ship list: Kinnon decides', 230),
  ('video_making', 'Make videos', 'files', 'decision_pending', 'Can''t-ship list: Kinnon decides', 240),
  ('voice_mode', 'Voice conversations', 'voice', 'decision_pending', 'Can''t-ship list: Kinnon decides', 300),
  ('horse_records', 'Your horses and pages', 'horses', 'decided', null, 400),
  ('registry_lookup', 'Registry and pedigree lookup', 'horses', 'decided', null, 410),
  ('team_seats', 'Team seats and roles, one bill', 'team', 'decided', null, 500);
insert into horsegpt.plan_features (plan_slug, feature_key, included)
select p.slug, f.key, true from horsegpt.plans p cross join horsegpt.features f
where f.key in ('chat_questions', 'chat_history', 'horse_records', 'registry_lookup')
   or (f.key in ('photo_questions', 'pdf_upload') and p.slug in ('plus', 'pro', 'max', 'business'))
   or (f.key = 'team_seats' and p.slug = 'business');

alter table horsegpt.plans enable row level security;
alter table horsegpt.plans force row level security;
alter table horsegpt.features enable row level security;
alter table horsegpt.features force row level security;
alter table horsegpt.plan_features enable row level security;
alter table horsegpt.plan_features force row level security;
create policy plans_member_select on horsegpt.plans for select to authenticated using (horsegpt.is_member());
create policy features_member_select on horsegpt.features for select to authenticated using (horsegpt.is_member());
create policy plan_features_member_select on horsegpt.plan_features for select to authenticated using (horsegpt.is_member());

-- ===========================================================================
-- 4. CUSTOMERS, CHECKOUT, SUBSCRIPTIONS, SEATS (BIL-05, BIL-12..14, BIL-16, BIL-19..24)
-- ===========================================================================
-- Stripe customer per account: lockbox only.
create table horsegpt_lockbox.billing_customers (
  account_id uuid primary key references auth.users (id) on delete cascade,
  stripe_customer_id text not null unique check (stripe_customer_id ~ '^cus_[A-Za-z0-9]{6,80}$'),
  trial_used_at timestamptz,
  created_at timestamptz not null default now()
);
alter table horsegpt_lockbox.billing_customers enable row level security;
alter table horsegpt_lockbox.billing_customers force row level security;

-- The checkout a member started, with the renewal consent they gave (BIL-14).
create table horsegpt.checkout_intents (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references auth.users (id) on delete cascade,
  beneficiary_id uuid not null references auth.users (id) on delete cascade,
  plan_slug text not null references horsegpt.plans (slug) on update cascade,
  billing_interval text not null check (billing_interval in ('month', 'year')),
  seats int not null default 1 check (seats between 1 and 500),
  trial_days int not null default 0 check (trial_days between 0 and 31),
  renewal_consent_at timestamptz not null,
  renewal_terms_version text not null check (char_length(renewal_terms_version) between 1 and 60),
  consent_text_hash text not null check (consent_text_hash ~ '^[0-9a-f]{64}$'),
  stripe_session_id text check (stripe_session_id is null or stripe_session_id ~ '^cs_(test_)?[A-Za-z0-9]{6,120}$'),
  status text not null default 'created' check (status in ('created', 'session_created', 'completed')),
  created_at timestamptz not null default now()
);
create index checkout_intents_account_idx on horsegpt.checkout_intents (account_id, created_at desc);
create index checkout_intents_beneficiary_idx on horsegpt.checkout_intents (beneficiary_id);
create index checkout_intents_plan_idx on horsegpt.checkout_intents (plan_slug);

-- Mirror of Stripe subscriptions. Written only by the webhook function. account_id = who pays;
-- beneficiary_id = who gets the plan (same person unless a parent pays for a child, BIL-24).
create table horsegpt.subscriptions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references auth.users (id) on delete set null,
  beneficiary_id uuid references auth.users (id) on delete set null,
  plan_slug text not null references horsegpt.plans (slug) on update cascade,
  billing_interval text not null default 'month' check (billing_interval in ('month', 'year')),
  status text not null check (status in ('incomplete', 'incomplete_expired', 'trialing', 'active', 'past_due',
                                         'canceled', 'unpaid', 'paused')),
  stripe_subscription_id text not null unique check (stripe_subscription_id ~ '^sub_[A-Za-z0-9]{6,80}$'),
  seats int not null default 1 check (seats between 1 and 500),
  current_period_start timestamptz,
  current_period_end timestamptz,
  trial_end timestamptz,
  cancel_at timestamptz,
  cancel_at_period_end boolean not null default false,
  canceled_at timestamptz,
  cancel_method text check (cancel_method is null or cancel_method in ('member_one_click', 'portal', 'admin_freeze',
                                                                        'admin_ban', 'account_deleted', 'stripe', 'payment_failed')),
  cancel_requested_at timestamptz,
  grace_until timestamptz,
  renewal_consent_at timestamptz,
  renewal_terms_version text,
  consent_text_hash text check (consent_text_hash is null or consent_text_hash ~ '^[0-9a-f]{64}$'),
  intent_id uuid references horsegpt.checkout_intents (id) on delete set null,
  last_event_created bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index subscriptions_account_idx on horsegpt.subscriptions (account_id);
create index subscriptions_beneficiary_idx on horsegpt.subscriptions (beneficiary_id);
create index subscriptions_plan_idx on horsegpt.subscriptions (plan_slug);
create index subscriptions_intent_idx on horsegpt.subscriptions (intent_id);
create trigger subscriptions_touch before update on horsegpt.subscriptions
  for each row execute function horsegpt.touch_updated_at();

-- Business seats (BIL-23). A seat is invited by email (email itself in the lockbox) and accepted by that member.
create table horsegpt.team_seats (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references horsegpt.subscriptions (id) on delete cascade,
  user_id uuid references auth.users (id) on delete cascade,
  email_hash text check (email_hash is null or email_hash ~ '^[0-9a-f]{64}$'),
  role text not null default 'member' check (role in ('owner', 'manager', 'member')),
  invited_by uuid references auth.users (id) on delete set null,
  added_at timestamptz not null default now(),
  accepted_at timestamptz,
  removed_at timestamptz,
  constraint team_seats_who check (user_id is not null or email_hash is not null)
);
create index team_seats_sub_idx on horsegpt.team_seats (subscription_id) where removed_at is null;
create index team_seats_user_idx on horsegpt.team_seats (user_id);
create index team_seats_invited_by_idx on horsegpt.team_seats (invited_by);
create index team_seats_email_idx on horsegpt.team_seats (email_hash) where removed_at is null and accepted_at is null;
create unique index team_seats_one_user on horsegpt.team_seats (subscription_id, user_id) where removed_at is null and user_id is not null;
create unique index team_seats_one_email on horsegpt.team_seats (subscription_id, email_hash) where removed_at is null and email_hash is not null;

create table horsegpt_lockbox.seat_contacts (
  seat_id uuid primary key references horsegpt.team_seats (id) on delete cascade,
  email text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  created_at timestamptz not null default now()
);
alter table horsegpt_lockbox.seat_contacts enable row level security;
alter table horsegpt_lockbox.seat_contacts force row level security;

-- Stripe calls the database cannot make (cancel at once after freeze/ban/delete): queued here, run by the
-- stripe-checkout edge function (action "process_jobs", service key only).
create table horsegpt_lockbox.billing_jobs (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('cancel_now')),
  stripe_subscription_id text not null check (stripe_subscription_id ~ '^sub_[A-Za-z0-9]{6,80}$'),
  reason text not null,
  requested_by uuid,
  created_at timestamptz not null default now(),
  done_at timestamptz,
  error text
);
create unique index billing_jobs_one_open on horsegpt_lockbox.billing_jobs (kind, stripe_subscription_id) where done_at is null;
alter table horsegpt_lockbox.billing_jobs enable row level security;
alter table horsegpt_lockbox.billing_jobs force row level security;

alter table horsegpt.checkout_intents enable row level security;
alter table horsegpt.checkout_intents force row level security;
alter table horsegpt.subscriptions enable row level security;
alter table horsegpt.subscriptions force row level security;
alter table horsegpt.team_seats enable row level security;
alter table horsegpt.team_seats force row level security;

create or replace function horsegpt.can_manage_team(p_sub uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and (
    exists (select 1 from horsegpt.subscriptions s where s.id = p_sub and s.account_id = (select auth.uid()))
    or exists (select 1 from horsegpt.team_seats t where t.subscription_id = p_sub and t.user_id = (select auth.uid())
               and t.removed_at is null and t.accepted_at is not null and t.role in ('owner', 'manager')));
$$;

create policy checkout_intents_select on horsegpt.checkout_intents for select to authenticated
  using (account_id = (select auth.uid()) or horsegpt.is_admin());
create policy subscriptions_select on horsegpt.subscriptions for select to authenticated
  using (account_id = (select auth.uid()) or beneficiary_id = (select auth.uid()) or horsegpt.is_admin());
create policy team_seats_select on horsegpt.team_seats for select to authenticated
  using (user_id = (select auth.uid()) or horsegpt.can_manage_team(subscription_id) or horsegpt.is_admin());

create or replace function horsegpt.sub_entitled(p_status text, p_grace timestamptz)
returns boolean language sql stable set search_path = '' as $$
  select p_status in ('active', 'trialing') or (p_status = 'past_due' and p_grace is not null and p_grace > now());
$$;

-- ===========================================================================
-- 5. INVOICES, REFUNDS, SALE EVENTS, STRIPE NOTICES (BIL-25..27)
-- ===========================================================================
create table horsegpt.invoices (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references auth.users (id) on delete set null,
  subscription_id uuid references horsegpt.subscriptions (id) on delete set null,
  stripe_invoice_id text not null unique check (stripe_invoice_id ~ '^in_[A-Za-z0-9]{6,80}$'),
  stripe_charge_id text check (stripe_charge_id is null or stripe_charge_id ~ '^ch_[A-Za-z0-9]{6,80}$'),
  stripe_payment_intent_id text check (stripe_payment_intent_id is null or stripe_payment_intent_id ~ '^pi_[A-Za-z0-9]{6,80}$'),
  status text not null check (status in ('paid', 'failed', 'open', 'void', 'uncollectible')),
  currency text not null default 'usd' check (currency ~ '^[a-z]{3}$'),
  gross_cents int not null default 0 check (gross_cents >= 0),
  fee_cents int check (fee_cents is null or fee_cents >= 0),
  tax_cents int not null default 0 check (tax_cents >= 0),
  net_cents int,
  payer_fingerprint text check (payer_fingerprint is null or char_length(payer_fingerprint) <= 80),
  hosted_invoice_url text check (hosted_invoice_url is null or hosted_invoice_url ~ '^https://[^ ]+$'),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index invoices_charge_key on horsegpt.invoices (stripe_charge_id);
create index invoices_account_idx on horsegpt.invoices (account_id, created_at desc);
create index invoices_subscription_idx on horsegpt.invoices (subscription_id);
create index invoices_failed_idx on horsegpt.invoices (created_at) where status = 'failed';
create trigger invoices_touch before update on horsegpt.invoices for each row execute function horsegpt.touch_updated_at();

create table horsegpt.refunds (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid references horsegpt.invoices (id) on delete set null,
  account_id uuid references auth.users (id) on delete set null,
  kind text not null check (kind in ('refund', 'chargeback')),
  stripe_ref text unique check (stripe_ref is null or stripe_ref ~ '^(re|pyr|dp|du)_[A-Za-z0-9]{6,80}$'),
  amount_cents int not null check (amount_cents > 0),
  currency text not null default 'usd' check (currency ~ '^[a-z]{3}$'),
  status text not null default 'requested' check (status in ('requested', 'pending', 'succeeded', 'failed', 'canceled',
                                                              'needs_response', 'under_review', 'won', 'lost')),
  reason text check (reason is null or char_length(reason) <= 500),
  requested_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index refunds_invoice_idx on horsegpt.refunds (invoice_id);
create index refunds_account_idx on horsegpt.refunds (account_id);
create index refunds_requested_by_idx on horsegpt.refunds (requested_by);
create trigger refunds_touch before update on horsegpt.refunds for each row execute function horsegpt.touch_updated_at();

-- Outbox for the separate commission system (Yalls Cash). Append-only. HorseGPT pays nothing (BIL-06, BIL-27).
create table horsegpt.sale_events (
  id bigint primary key generated always as identity,
  kind text not null check (kind in ('sale', 'refund', 'chargeback')),
  account_id uuid references auth.users (id) on delete set null,
  member_no bigint,
  payer_fingerprint text,
  amount_cents int not null check (amount_cents >= 0),
  currency text not null default 'usd',
  plan_slug text,
  invoice_id uuid,
  refund_id uuid,
  stripe_ref text not null,
  occurred_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (kind, stripe_ref)
);
create index sale_events_created_idx on horsegpt.sale_events (id);
create index sale_events_account_idx on horsegpt.sale_events (account_id);
create trigger sale_events_append_only before update or delete on horsegpt.sale_events
  for each row execute function horsegpt.forbid_change();
create trigger sale_events_no_truncate before truncate on horsegpt.sale_events
  for each statement execute function horsegpt.forbid_change();

-- Every Stripe notice, once (BIL-25, P2 processor_notices). Lockbox: raw payloads are never exposed.
create table horsegpt_lockbox.stripe_events (
  event_id text primary key check (event_id ~ '^evt_[A-Za-z0-9]{6,80}$'),
  type text not null check (char_length(type) <= 80),
  livemode boolean not null default false,
  stripe_created bigint,
  payload jsonb not null,
  signature_ok boolean not null default true,
  received_at timestamptz not null default now(),
  handled_at timestamptz,
  attempts int not null default 0,
  result text,
  error text
);
create index stripe_events_received_idx on horsegpt_lockbox.stripe_events (received_at desc);
alter table horsegpt_lockbox.stripe_events enable row level security;
alter table horsegpt_lockbox.stripe_events force row level security;

alter table horsegpt.invoices enable row level security;
alter table horsegpt.invoices force row level security;
alter table horsegpt.refunds enable row level security;
alter table horsegpt.refunds force row level security;
alter table horsegpt.sale_events enable row level security;
alter table horsegpt.sale_events force row level security;
create policy invoices_select on horsegpt.invoices for select to authenticated
  using (account_id = (select auth.uid()) or horsegpt.is_admin());
create policy refunds_select on horsegpt.refunds for select to authenticated
  using (account_id = (select auth.uid()) or horsegpt.is_admin());
create policy sale_events_admin_select on horsegpt.sale_events for select to authenticated using (horsegpt.is_admin());

-- ===========================================================================
-- 7. PLAN RESOLUTION, CAPS, FEATURE CHECKS (for chat and every other area)
-- ===========================================================================
create or replace function horsegpt.quota_day_start()
returns timestamptz language sql stable security definer set search_path = '' as $$
  select (date_trunc('day', now() at time zone coalesce(horsegpt.setting('quota_timezone') #>> '{}', 'UTC')))
         at time zone coalesce(horsegpt.setting('quota_timezone') #>> '{}', 'UTC');
$$;

-- The member's plan: own entitled subscription, else an accepted Business seat, else Free. Highest tier wins.
create or replace function horsegpt.billing_plan_of(p_user uuid)
returns table (plan_slug text, source text, subscription_id uuid)
language sql stable security definer set search_path = '' as $$
  select x.plan_slug, x.source, x.subscription_id from (
    select s.plan_slug, 'subscription'::text as source, s.id as subscription_id, p.sort
    from horsegpt.subscriptions s join horsegpt.plans p on p.slug = s.plan_slug
    where s.beneficiary_id = p_user and horsegpt.sub_entitled(s.status, s.grace_until)
    union all
    select s.plan_slug, 'seat', s.id, p.sort
    from horsegpt.team_seats t join horsegpt.subscriptions s on s.id = t.subscription_id
    join horsegpt.plans p on p.slug = s.plan_slug
    where t.user_id = p_user and t.removed_at is null and t.accepted_at is not null
      and horsegpt.sub_entitled(s.status, s.grace_until)
    union all
    select 'free', 'free', null::uuid, -1) x
  order by x.sort desc, x.source desc limit 1;
$$;

create or replace function horsegpt.questions_used_today(p_user uuid)
returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from horsegpt_lockbox.messages m
  join horsegpt_lockbox.links l on l.link_id = m.link_id
  where l.user_id = p_user and m.role = 'user' and m.created_at >= horsegpt.quota_day_start();
$$;

create or replace function horsegpt.my_plan()
returns table (plan_slug text, plan_name text, source text, status text, billing_interval text, daily_cap int,
               questions_used_today int, questions_left_today int, resets_at timestamptz, current_period_end timestamptz,
               cancel_at timestamptz, cancel_at_period_end boolean, trial_end timestamptz, grace_until timestamptz,
               seats int, subscription_id uuid)
language sql stable security definer set search_path = '' as $$
  with me as (select (select auth.uid()) as uid where horsegpt.is_member()),
  po as (select po.* from me, horsegpt.billing_plan_of(me.uid) po),
  used as (select horsegpt.questions_used_today(me.uid) as n from me)
  select p.slug, p.name, po.source, coalesce(s.status, 'active'), s.billing_interval, p.daily_cap,
         used.n, greatest(p.daily_cap - used.n, 0), horsegpt.quota_day_start() + interval '1 day',
         s.current_period_end, s.cancel_at, coalesce(s.cancel_at_period_end, false), s.trial_end, s.grace_until,
         s.seats, s.id
  from po join horsegpt.plans p on p.slug = po.plan_slug
  cross join used
  left join horsegpt.subscriptions s on s.id = po.subscription_id;
$$;

create or replace function horsegpt.plan_allows(p_feature text)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and exists (
    select 1 from horsegpt.billing_plan_of((select auth.uid())) po
    join horsegpt.plan_features pf on pf.plan_slug = po.plan_slug and pf.feature_key = p_feature and pf.included
    join horsegpt.features f on f.key = pf.feature_key and f.status = 'decided');
$$;

-- Feature comparison table for the plans page (BIL-08, BIL-09): every feature, every plan, locked ones included.
create or replace function horsegpt.plan_feature_matrix()
returns table (feature_key text, feature_name text, grp text, status text, note text, plan_slug text, included boolean, limit_value int)
language sql stable security definer set search_path = '' as $$
  select f.key, f.name, f.grp, f.status, f.note, p.slug, coalesce(pf.included, false), pf.limit_value
  from horsegpt.features f cross join horsegpt.plans p
  left join horsegpt.plan_features pf on pf.plan_slug = p.slug and pf.feature_key = f.key
  where horsegpt.is_member() and p.active
  order by f.grp, f.sort, p.sort;
$$;

-- Billing keeps horsegpt.accounts.plan_code current (the chat work reads it for its daily limit).
alter table horsegpt.accounts add column if not exists plan_code text
  check (plan_code is null or plan_code ~ '^[a-z0-9_]{2,30}$');

create or replace function horsegpt.billing_sync_plan_code(p_user uuid)
returns void language sql volatile security definer set search_path = '' as $$
  update horsegpt.accounts a set plan_code = po.plan_slug
  from horsegpt.billing_plan_of(p_user) po
  where a.user_id = p_user and a.plan_code is distinct from po.plan_slug
    -- a member nobody has billed yet stays NULL (beta: no plan cap) until they first have a paid plan
    and (a.plan_code is not null or po.plan_slug <> 'free');
$$;

create or replace function horsegpt.billing_sync_plan_code_trg()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_sub uuid;
begin
  if tg_table_name = 'subscriptions' then
    if tg_op <> 'INSERT' then
      perform horsegpt.billing_sync_plan_code(old.beneficiary_id) where old.beneficiary_id is not null;
      v_sub := old.id;
    end if;
    if tg_op <> 'DELETE' then
      perform horsegpt.billing_sync_plan_code(new.beneficiary_id) where new.beneficiary_id is not null;
      v_sub := new.id;
    end if;
    perform horsegpt.billing_sync_plan_code(t.user_id) from horsegpt.team_seats t
     where t.subscription_id = v_sub and t.user_id is not null;
  else
    if tg_op <> 'INSERT' and old.user_id is not null then perform horsegpt.billing_sync_plan_code(old.user_id); end if;
    if tg_op <> 'DELETE' and new.user_id is not null then perform horsegpt.billing_sync_plan_code(new.user_id); end if;
  end if;
  return null;
end $$;
create trigger subscriptions_sync_plan_code after insert or update or delete on horsegpt.subscriptions
  for each row execute function horsegpt.billing_sync_plan_code_trg();
create trigger team_seats_sync_plan_code after insert or update or delete on horsegpt.team_seats
  for each row execute function horsegpt.billing_sync_plan_code_trg();

-- ===========================================================================
-- 8. MEMBER BILLING ACTIONS
-- ===========================================================================
-- Step 1 of checkout (BIL-14): the member ticked the separate renewal box. Returns the intent id the
-- stripe-checkout edge function passes to Stripe Checkout.
create or replace function horsegpt.billing_start_checkout(p_plan text, p_interval text, p_seats int,
  p_renewal_consent boolean, p_terms_version text, p_consent_text_hash text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); p horsegpt.plans%rowtype; v_id uuid; v_trial int := 0;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if horsegpt.flag_on('pause_paid_signups') then
    raise exception 'HG_PAID_PAUSED: new paid plans are paused right now' using errcode = '55000';
  end if;
  if p_renewal_consent is not true then
    raise exception 'HG_CONSENT_REQUIRED: tick the box to agree to renewal' using errcode = '22023';
  end if;
  if p_consent_text_hash is null or p_consent_text_hash !~ '^[0-9a-f]{64}$' or coalesce(btrim(p_terms_version), '') = '' then
    raise exception 'HG_CONSENT_REQUIRED: renewal terms missing' using errcode = '22023';
  end if;
  if p_interval not in ('month', 'year') then raise exception 'HG_BAD_INTERVAL: monthly or yearly' using errcode = '22023'; end if;
  select * into p from horsegpt.plans where slug = p_plan;
  if not found or not p.active or p.slug = 'free' then
    raise exception 'HG_BAD_PLAN: that plan is not for sale' using errcode = '22023';
  end if;
  if (p_interval = 'month' and (p.price_cents is null or p.stripe_price_id_month is null))
     or (p_interval = 'year' and (p.yearly_price_cents is null or p.stripe_price_id_year is null)) then
    raise exception 'HG_PLAN_NOT_READY: this plan''s price is not set yet' using errcode = '55000';
  end if;
  if p.per_seat and not horsegpt.flag_on('business_plan') then
    raise exception 'HG_PLAN_NOT_READY: team plans are switched off' using errcode = '55000';
  end if;
  if coalesce(p_seats, 1) < 1 or coalesce(p_seats, 1) > 500 or (not p.per_seat and coalesce(p_seats, 1) <> 1) then
    raise exception 'HG_BAD_SEATS: number of seats' using errcode = '22023';
  end if;
  if exists (select 1 from horsegpt.subscriptions s
             where s.account_id = v_uid and s.status in ('active', 'trialing', 'past_due', 'incomplete')) then
    raise exception 'HG_ALREADY_SUBSCRIBED: use Manage plan to switch plans' using errcode = '23505';
  end if;
  if p.trial_days > 0 and horsegpt.flag_on('free_trials')
     and not exists (select 1 from horsegpt_lockbox.billing_customers c where c.account_id = v_uid and c.trial_used_at is not null)
     and not exists (select 1 from horsegpt.subscriptions s where s.beneficiary_id = v_uid and s.trial_end is not null) then
    v_trial := p.trial_days;
  end if;
  insert into horsegpt.checkout_intents (account_id, beneficiary_id, plan_slug, billing_interval, seats, trial_days,
                                         renewal_consent_at, renewal_terms_version, consent_text_hash)
  values (v_uid, v_uid, p.slug, p_interval, coalesce(p_seats, 1), v_trial, now(), left(btrim(p_terms_version), 60), p_consent_text_hash)
  returning id into v_id;
  return v_id;
end $$;

-- One-click cancel (BIL-13): records the request and returns the Stripe ids the edge function sets to
-- cancel at period end. The mirror updates when Stripe's notice arrives.
create or replace function horsegpt.billing_request_cancel()
returns table (subscription_id uuid, stripe_subscription_id text)
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  return query
    update horsegpt.subscriptions s
       set cancel_method = 'member_one_click', cancel_requested_at = now()
     where s.account_id = (select auth.uid()) and s.status in ('active', 'trialing', 'past_due')
     returning s.id, s.stripe_subscription_id;
end $$;

create or replace function horsegpt.billing_request_resume()
returns table (subscription_id uuid, stripe_subscription_id text)
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  return query
    update horsegpt.subscriptions s
       set cancel_method = null, cancel_requested_at = null
     where s.account_id = (select auth.uid()) and s.status in ('active', 'trialing', 'past_due') and s.cancel_at_period_end
     returning s.id, s.stripe_subscription_id;
end $$;

-- ===========================================================================
-- 9. TEAM SEATS (BIL-23)
-- ===========================================================================
create or replace function horsegpt.team_check_seat_change(p_sub uuid, p_seats int)
returns text language plpgsql stable security definer set search_path = '' as $$
declare s horsegpt.subscriptions%rowtype; v_used int;
begin
  select * into s from horsegpt.subscriptions where id = p_sub;
  if not found or s.account_id is distinct from (select auth.uid()) or not horsegpt.is_member() then
    raise exception 'Only the plan owner can change seats' using errcode = '42501';
  end if;
  if not exists (select 1 from horsegpt.plans p where p.slug = s.plan_slug and p.per_seat) then
    raise exception 'HG_BAD_PLAN: this plan has no seats' using errcode = '22023';
  end if;
  select count(*) into v_used from horsegpt.team_seats t where t.subscription_id = p_sub and t.removed_at is null;
  if p_seats is null or p_seats < greatest(v_used, 1) or p_seats > 500 then
    raise exception 'HG_SEATS_IN_USE: remove people before lowering seats (% in use)', v_used using errcode = '22023';
  end if;
  return s.stripe_subscription_id;
end $$;

create or replace function horsegpt.team_seat_add(p_sub uuid, p_email text, p_role text default 'member')
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_email text := lower(btrim(p_email)); s horsegpt.subscriptions%rowtype; v_used int; v_id uuid;
begin
  if not horsegpt.can_manage_team(p_sub) then raise exception 'Only the plan owner or a manager can add people' using errcode = '42501'; end if;
  select * into s from horsegpt.subscriptions where id = p_sub for update;
  if not horsegpt.sub_entitled(s.status, s.grace_until) then
    raise exception 'HG_PLAN_INACTIVE: this team plan is not active' using errcode = '55000';
  end if;
  if p_role not in ('manager', 'member') then raise exception 'HG_BAD_ROLE: manager or member' using errcode = '22023'; end if;
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'HG_BAD_EMAIL: type the email of the person you are adding' using errcode = '22023';
  end if;
  select count(*) into v_used from horsegpt.team_seats t where t.subscription_id = p_sub and t.removed_at is null;
  if v_used >= s.seats then
    raise exception 'HG_NO_SEATS: all % seats are used; add a seat first', s.seats using errcode = '54000';
  end if;
  insert into horsegpt.team_seats (subscription_id, email_hash, role, invited_by)
  values (p_sub, horsegpt.email_hash(v_email), p_role, (select auth.uid()))
  returning id into v_id;
  insert into horsegpt_lockbox.seat_contacts (seat_id, email) values (v_id, v_email);
  return v_id;
end $$;

create or replace function horsegpt.team_seat_remove(p_seat uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare t horsegpt.team_seats%rowtype;
begin
  select * into t from horsegpt.team_seats where id = p_seat and removed_at is null;
  if not found or not (horsegpt.can_manage_team(t.subscription_id) or t.user_id = (select auth.uid())) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if t.role = 'owner' then raise exception 'HG_OWNER_SEAT: the owner''s seat cannot be removed' using errcode = '22023'; end if;
  update horsegpt.team_seats set removed_at = now() where id = p_seat;
end $$;

create or replace function horsegpt.team_seat_set_role(p_seat uuid, p_role text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare t horsegpt.team_seats%rowtype;
begin
  select * into t from horsegpt.team_seats where id = p_seat and removed_at is null;
  if not found or not exists (select 1 from horsegpt.subscriptions s where s.id = t.subscription_id and s.account_id = (select auth.uid()))
     or not horsegpt.is_member() then
    raise exception 'Only the plan owner can give roles' using errcode = '42501';
  end if;
  if t.role = 'owner' or p_role not in ('manager', 'member') then
    raise exception 'HG_BAD_ROLE: manager or member' using errcode = '22023';
  end if;
  update horsegpt.team_seats set role = p_role where id = p_seat;
end $$;

-- The invited person accepts; the seat is tied to the email it was sent to.
create or replace function horsegpt.team_seat_accept(p_seat uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_hash text;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select horsegpt.email_hash(coalesce(u.email, '')) into v_hash from auth.users u where u.id = v_uid;
  update horsegpt.team_seats t set user_id = v_uid, accepted_at = now()
   where t.id = p_seat and t.removed_at is null and t.accepted_at is null and t.email_hash = v_hash;
  if not found then raise exception 'HG_SEAT_NOT_FOR_YOU: this team invite is for a different email or already used' using errcode = '42501'; end if;
end $$;

create or replace function horsegpt.team_seat_list(p_sub uuid)
returns table (seat_id uuid, user_id uuid, display_name text, email text, role text, added_at timestamptz,
               accepted_at timestamptz, seats_total int, seats_used int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.can_manage_team(p_sub) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
    select t.id, t.user_id,
           case when a.user_id is null then null else a.first_name || ' ' || left(a.last_name, 1) || '.' end,
           c.email, t.role, t.added_at, t.accepted_at, s.seats,
           (select count(*)::int from horsegpt.team_seats x where x.subscription_id = p_sub and x.removed_at is null)
    from horsegpt.team_seats t join horsegpt.subscriptions s on s.id = t.subscription_id
    left join horsegpt.accounts a on a.user_id = t.user_id
    left join horsegpt_lockbox.seat_contacts c on c.seat_id = t.id
    where t.subscription_id = p_sub and t.removed_at is null
    order by t.added_at;
end $$;

create or replace function horsegpt.my_team_invites()
returns table (seat_id uuid, plan_name text, owner_name text, role text, added_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select t.id, p.name, coalesce(a.first_name || ' ' || left(a.last_name, 1) || '.', 'A HorseGPT member'), t.role, t.added_at
  from auth.users u
  join horsegpt.team_seats t on t.email_hash = horsegpt.email_hash(coalesce(u.email, ''))
       and t.removed_at is null and t.accepted_at is null
  join horsegpt.subscriptions s on s.id = t.subscription_id
  join horsegpt.plans p on p.slug = s.plan_slug
  left join horsegpt.accounts a on a.user_id = s.account_id
  where u.id = (select auth.uid()) and horsegpt.is_member();
$$;

-- ===========================================================================
-- 10. STRIPE WEBHOOK APPLY (service role only; called by the stripe-webhook edge function AFTER it has
--     verified the signature, refused live mode, and re-fetched invoices/charges from Stripe by id).
-- ===========================================================================
create or replace function horsegpt.stripe_apply_refund(p_refund jsonb, p_charge text, p_extra jsonb, p_at timestamptz)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare inv horsegpt.invoices%rowtype; v_rid uuid; v_req uuid; v_status text; v_member bigint;
begin
  select * into inv from horsegpt.invoices i where i.stripe_charge_id = p_charge;
  v_status := coalesce(p_refund ->> 'status', 'succeeded');
  if v_status not in ('pending', 'succeeded', 'failed', 'canceled') then v_status := 'pending'; end if;
  if (p_refund #>> '{metadata,refund_request_id}') ~ '^[0-9a-f-]{36}$' then
    v_req := (p_refund #>> '{metadata,refund_request_id}')::uuid;
  end if;
  update horsegpt.refunds r set stripe_ref = p_refund ->> 'id', status = v_status
   where r.id = v_req and r.stripe_ref is null
  returning r.id into v_rid;
  if v_rid is null then
    insert into horsegpt.refunds (invoice_id, account_id, kind, stripe_ref, amount_cents, currency, status, reason)
    values (inv.id, inv.account_id, 'refund', p_refund ->> 'id', (p_refund ->> 'amount')::int,
            coalesce(p_refund ->> 'currency', 'usd'), v_status, left(p_refund ->> 'reason', 500))
    on conflict (stripe_ref) do update set status = excluded.status
    returning id into v_rid;
  end if;
  if v_status = 'succeeded' then
    select a.member_no into v_member from horsegpt.accounts a where a.user_id = inv.account_id;
    insert into horsegpt.sale_events (kind, account_id, member_no, payer_fingerprint, amount_cents, currency, plan_slug,
                                      invoice_id, refund_id, stripe_ref, occurred_at)
    values ('refund', inv.account_id, v_member, inv.payer_fingerprint, (p_refund ->> 'amount')::int,
            coalesce(p_refund ->> 'currency', 'usd'),
            (select s.plan_slug from horsegpt.subscriptions s where s.id = inv.subscription_id),
            inv.id, v_rid, p_refund ->> 'id', p_at)
    on conflict (kind, stripe_ref) do nothing;
  end if;
end $$;

create or replace function horsegpt.stripe_apply_event(p_event jsonb, p_extra jsonb default '{}'::jsonb)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  v_id text := p_event ->> 'id';
  v_type text := p_event ->> 'type';
  v_created bigint := coalesce((p_event ->> 'created')::bigint, 0);
  v_at timestamptz := to_timestamp(coalesce((p_event ->> 'created')::bigint, extract(epoch from now())::bigint));
  o jsonb := p_event #> '{data,object}';
  x jsonb := coalesce(p_extra, '{}'::jsonb);
  ev horsegpt_lockbox.stripe_events%rowtype;
  v_result text := 'ignored';
  v_account uuid; v_intent horsegpt.checkout_intents%rowtype; v_plan text; v_interval text; v_status text;
  v_sub horsegpt.subscriptions%rowtype; v_sub_id uuid; v_sub_stripe text; v_price text; v_item jsonb;
  v_inv horsegpt.invoices%rowtype; v_member bigint; v_tax int; v_gross int; r jsonb; v_charge text;
  v_grace interval := make_interval(days => coalesce((horsegpt.setting('grace_days') #>> '{}')::int, 7));
  v_cancel_method text; v_canceling boolean; v_uuid_re text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
begin
  if v_id is null or v_id !~ '^evt_[A-Za-z0-9]{6,80}$' or v_type is null or o is null then
    raise exception 'HG_BAD_EVENT: not a Stripe event' using errcode = '22023';
  end if;
  -- Live mode is refused here too (the edge function refuses first). Logged, never applied.
  if coalesce((p_event ->> 'livemode')::boolean, false) then
    insert into horsegpt_lockbox.stripe_events (event_id, type, livemode, stripe_created, payload, handled_at, result)
    values (v_id, left(v_type, 80), true, v_created, '{}'::jsonb, now(), 'refused_live')
    on conflict (event_id) do nothing;
    return 'refused_live';
  end if;
  insert into horsegpt_lockbox.stripe_events (event_id, type, livemode, stripe_created, payload)
  values (v_id, left(v_type, 80), false, v_created, p_event)
  on conflict (event_id) do nothing;
  select * into ev from horsegpt_lockbox.stripe_events e where e.event_id = v_id for update;
  if ev.handled_at is not null then return 'duplicate'; end if;
  update horsegpt_lockbox.stripe_events set attempts = attempts + 1 where event_id = v_id;

  begin
    if v_type = 'checkout.session.completed' then
      if coalesce(o ->> 'client_reference_id', '') ~ v_uuid_re then
        select * into v_intent from horsegpt.checkout_intents i where i.id = (o ->> 'client_reference_id')::uuid for update;
      end if;
      if v_intent.id is null then raise exception 'HG_UNKNOWN_CHECKOUT: no checkout intent %', o ->> 'client_reference_id'; end if;
      if o ->> 'customer' is not null then
        insert into horsegpt_lockbox.billing_customers (account_id, stripe_customer_id)
        values (v_intent.account_id, o ->> 'customer')
        on conflict (account_id) do update set stripe_customer_id = excluded.stripe_customer_id;
      end if;
      if v_intent.trial_days > 0 then
        update horsegpt_lockbox.billing_customers set trial_used_at = coalesce(trial_used_at, now())
         where account_id = v_intent.account_id;
      end if;
      update horsegpt.checkout_intents set status = 'completed' where id = v_intent.id;
      if o ->> 'subscription' is not null then
        update horsegpt.subscriptions s
           set intent_id = coalesce(s.intent_id, v_intent.id),
               renewal_consent_at = coalesce(s.renewal_consent_at, v_intent.renewal_consent_at),
               renewal_terms_version = coalesce(s.renewal_terms_version, v_intent.renewal_terms_version),
               consent_text_hash = coalesce(s.consent_text_hash, v_intent.consent_text_hash)
         where s.stripe_subscription_id = o ->> 'subscription';
      end if;
      v_result := 'checkout_completed';

    elsif v_type like 'customer.subscription.%' then
      v_sub_stripe := o ->> 'id';
      v_item := o #> '{items,data,0}';
      v_price := v_item #>> '{price,id}';
      v_interval := coalesce(v_item #>> '{price,recurring,interval}', 'month');
      if v_interval not in ('month', 'year') then v_interval := 'month'; end if;
      if coalesce(o #>> '{metadata,intent_id}', '') ~ v_uuid_re then
        select * into v_intent from horsegpt.checkout_intents i where i.id = (o #>> '{metadata,intent_id}')::uuid;
      end if;
      select * into v_sub from horsegpt.subscriptions s where s.stripe_subscription_id = v_sub_stripe for update;
      v_account := coalesce(v_intent.account_id,
                            (select c.account_id from horsegpt_lockbox.billing_customers c where c.stripe_customer_id = o ->> 'customer'),
                            v_sub.account_id);
      if v_account is null and v_sub.id is null then
        raise exception 'HG_UNKNOWN_CUSTOMER: % is not a HorseGPT customer', o ->> 'customer';
      end if;
      if v_intent.id is not null and o ->> 'customer' is not null then
        insert into horsegpt_lockbox.billing_customers (account_id, stripe_customer_id)
        values (v_intent.account_id, o ->> 'customer') on conflict do nothing;
      end if;
      select p.slug into v_plan from horsegpt.plans p
       where v_price is not null and (p.stripe_price_id_month = v_price or p.stripe_price_id_year = v_price);
      v_plan := coalesce(v_plan,
                         (select p.slug from horsegpt.plans p where p.slug = o #>> '{metadata,plan_slug}'),
                         v_intent.plan_slug, v_sub.plan_slug);
      if v_plan is null then raise exception 'HG_UNKNOWN_PRICE: price % is not on any plan', v_price; end if;
      v_status := o ->> 'status';
      if v_type = 'customer.subscription.deleted' then v_status := 'canceled'; end if;
      if v_status is null or v_status not in ('incomplete', 'incomplete_expired', 'trialing', 'active', 'past_due', 'canceled', 'unpaid', 'paused') then
        raise exception 'HG_BAD_STATUS: %', v_status;
      end if;
      v_canceling := coalesce((o ->> 'cancel_at_period_end')::boolean, false) or o ->> 'cancel_at' is not null or v_status = 'canceled';
      v_cancel_method := case when not v_canceling then null
                              when o #>> '{cancellation_details,reason}' = 'payment_failed' then 'payment_failed'
                              else 'portal' end;
      if v_sub.id is not null and v_sub.last_event_created > v_created then
        v_result := 'stale';
      else
        insert into horsegpt.subscriptions as s (account_id, beneficiary_id, plan_slug, billing_interval, status,
          stripe_subscription_id, seats, current_period_start, current_period_end, trial_end, cancel_at,
          cancel_at_period_end, canceled_at, cancel_method, grace_until, renewal_consent_at, renewal_terms_version,
          consent_text_hash, intent_id, last_event_created)
        values (v_account, coalesce(v_intent.beneficiary_id, v_account), v_plan, v_interval, v_status, v_sub_stripe,
          greatest(coalesce((v_item ->> 'quantity')::int, 1), 1),
          to_timestamp(coalesce(o ->> 'current_period_start', v_item ->> 'current_period_start')::bigint),
          to_timestamp(coalesce(o ->> 'current_period_end', v_item ->> 'current_period_end')::bigint),
          to_timestamp((o ->> 'trial_end')::bigint), to_timestamp((o ->> 'cancel_at')::bigint),
          coalesce((o ->> 'cancel_at_period_end')::boolean, false), to_timestamp((o ->> 'canceled_at')::bigint),
          v_cancel_method, case when v_status = 'past_due' then now() + v_grace end,
          v_intent.renewal_consent_at, v_intent.renewal_terms_version, v_intent.consent_text_hash, v_intent.id, v_created)
        on conflict (stripe_subscription_id) do update set
          plan_slug = excluded.plan_slug, billing_interval = excluded.billing_interval, status = excluded.status,
          seats = excluded.seats, current_period_start = excluded.current_period_start,
          current_period_end = excluded.current_period_end, trial_end = excluded.trial_end, cancel_at = excluded.cancel_at,
          cancel_at_period_end = excluded.cancel_at_period_end, canceled_at = excluded.canceled_at,
          cancel_method = case when excluded.cancel_method is null then null else coalesce(s.cancel_method, excluded.cancel_method) end,
          cancel_requested_at = case when excluded.cancel_method is null then null else s.cancel_requested_at end,
          grace_until = case when excluded.status = 'past_due' then coalesce(s.grace_until, now() + v_grace)
                             when excluded.status in ('active', 'trialing') then null else s.grace_until end,
          renewal_consent_at = coalesce(s.renewal_consent_at, excluded.renewal_consent_at),
          renewal_terms_version = coalesce(s.renewal_terms_version, excluded.renewal_terms_version),
          consent_text_hash = coalesce(s.consent_text_hash, excluded.consent_text_hash),
          intent_id = coalesce(s.intent_id, excluded.intent_id),
          last_event_created = greatest(s.last_event_created, excluded.last_event_created)
        returning s.id, s.account_id into v_sub_id, v_account;
        -- Business: the payer holds the owner seat.
        if v_account is not null and exists (select 1 from horsegpt.plans p where p.slug = v_plan and p.per_seat)
           and not exists (select 1 from horsegpt.team_seats t where t.subscription_id = v_sub_id and t.role = 'owner' and t.removed_at is null) then
          insert into horsegpt.team_seats (subscription_id, user_id, role, invited_by, accepted_at)
          values (v_sub_id, v_account, 'owner', v_account, now());
        end if;
        v_result := 'subscription_' || v_status;
      end if;

    elsif v_type in ('invoice.paid', 'invoice.payment_succeeded', 'invoice.payment_failed') then
      v_sub_stripe := coalesce(o ->> 'subscription', o #>> '{parent,subscription_details,subscription}');
      select s.id, s.account_id into v_sub_id, v_account from horsegpt.subscriptions s where s.stripe_subscription_id = v_sub_stripe;
      v_account := coalesce((select c.account_id from horsegpt_lockbox.billing_customers c where c.stripe_customer_id = o ->> 'customer'), v_account);
      if v_account is null then raise exception 'HG_UNKNOWN_CUSTOMER: % is not a HorseGPT customer', o ->> 'customer'; end if;
      v_charge := coalesce(x ->> 'charge_id', o ->> 'charge');
      v_tax := coalesce((o ->> 'tax')::int,
                        (select sum((t ->> 'amount')::int)::int from jsonb_array_elements(coalesce(o -> 'total_taxes', '[]'::jsonb)) t), 0);
      v_status := case when v_type = 'invoice.payment_failed' then 'failed' else 'paid' end;
      v_gross := case when v_status = 'paid' then coalesce((o ->> 'amount_paid')::int, 0) else coalesce((o ->> 'amount_due')::int, 0) end;
      insert into horsegpt.invoices as i (account_id, subscription_id, stripe_invoice_id, stripe_charge_id, stripe_payment_intent_id,
        status, currency, gross_cents, fee_cents, tax_cents, net_cents, payer_fingerprint, hosted_invoice_url, paid_at)
      values (v_account, v_sub_id, o ->> 'id', v_charge, coalesce(x ->> 'payment_intent_id', o ->> 'payment_intent'), v_status,
        coalesce(o ->> 'currency', 'usd'), v_gross, (x ->> 'fee_cents')::int, v_tax,
        case when x ->> 'fee_cents' is not null then v_gross - (x ->> 'fee_cents')::int - v_tax end,
        left(x ->> 'payer_fingerprint', 80), o ->> 'hosted_invoice_url',
        case when v_status = 'paid' then coalesce(to_timestamp((o #>> '{status_transitions,paid_at}')::bigint), v_at) end)
      on conflict (stripe_invoice_id) do update set
        status = case when i.status = 'paid' then 'paid' else excluded.status end,
        stripe_charge_id = coalesce(excluded.stripe_charge_id, i.stripe_charge_id),
        stripe_payment_intent_id = coalesce(excluded.stripe_payment_intent_id, i.stripe_payment_intent_id),
        gross_cents = case when i.status = 'paid' then i.gross_cents else excluded.gross_cents end,
        fee_cents = coalesce(excluded.fee_cents, i.fee_cents), tax_cents = excluded.tax_cents,
        net_cents = coalesce(excluded.net_cents, i.net_cents),
        payer_fingerprint = coalesce(excluded.payer_fingerprint, i.payer_fingerprint),
        hosted_invoice_url = coalesce(excluded.hosted_invoice_url, i.hosted_invoice_url),
        paid_at = coalesce(i.paid_at, excluded.paid_at)
      returning * into v_inv;
      if v_status = 'paid' and v_inv.gross_cents > 0 then
        select a.member_no into v_member from horsegpt.accounts a where a.user_id = v_account;
        insert into horsegpt.sale_events (kind, account_id, member_no, payer_fingerprint, amount_cents, currency, plan_slug,
                                          invoice_id, stripe_ref, occurred_at)
        values ('sale', v_account, v_member, v_inv.payer_fingerprint, v_inv.gross_cents, v_inv.currency,
                (select s.plan_slug from horsegpt.subscriptions s where s.id = v_sub_id), v_inv.id, v_inv.stripe_invoice_id,
                coalesce(v_inv.paid_at, v_at))
        on conflict (kind, stripe_ref) do nothing;
      elsif v_status = 'failed' then
        update horsegpt.subscriptions set grace_until = coalesce(grace_until, now() + v_grace) where id = v_sub_id;
        perform horsegpt.raise_alert('payment_failed', o ->> 'id', 'A renewal payment failed (invoice ' || (o ->> 'id') || ')');
      end if;
      v_result := 'invoice_' || v_status;

    elsif v_type = 'charge.refunded' then
      for r in select * from jsonb_array_elements(coalesce(o #> '{refunds,data}', x -> 'refunds', '[]'::jsonb)) loop
        perform horsegpt.stripe_apply_refund(r, o ->> 'id', x, v_at);
      end loop;
      v_result := 'refund';

    elsif v_type in ('refund.created', 'refund.updated', 'charge.refund.updated') then
      perform horsegpt.stripe_apply_refund(o, o ->> 'charge', x, v_at);
      v_result := 'refund';

    elsif v_type in ('charge.dispute.created', 'charge.dispute.updated', 'charge.dispute.closed') then
      select * into v_inv from horsegpt.invoices i where i.stripe_charge_id = o ->> 'charge';
      v_status := case when o ->> 'status' in ('needs_response', 'under_review', 'won', 'lost') then o ->> 'status'
                       else 'needs_response' end;
      insert into horsegpt.refunds as rf (invoice_id, account_id, kind, stripe_ref, amount_cents, currency, status, reason)
      values (v_inv.id, v_inv.account_id, 'chargeback', o ->> 'id', (o ->> 'amount')::int, coalesce(o ->> 'currency', 'usd'),
              v_status, left(o ->> 'reason', 500))
      on conflict (stripe_ref) do update set status = excluded.status;
      if v_type = 'charge.dispute.created' then
        select a.member_no into v_member from horsegpt.accounts a where a.user_id = v_inv.account_id;
        insert into horsegpt.sale_events (kind, account_id, member_no, payer_fingerprint, amount_cents, currency, plan_slug,
                                          invoice_id, refund_id, stripe_ref, occurred_at)
        values ('chargeback', v_inv.account_id, v_member, v_inv.payer_fingerprint, (o ->> 'amount')::int,
                coalesce(o ->> 'currency', 'usd'),
                (select s.plan_slug from horsegpt.subscriptions s where s.id = v_inv.subscription_id),
                v_inv.id, (select rf.id from horsegpt.refunds rf where rf.stripe_ref = o ->> 'id'), o ->> 'id', v_at)
        on conflict (kind, stripe_ref) do nothing;
        perform horsegpt.raise_alert('chargeback', o ->> 'id', 'A chargeback was opened (' || (o ->> 'id') || ')');
      end if;
      v_result := 'chargeback_' || v_status;
    end if;

    update horsegpt_lockbox.stripe_events set handled_at = now(), result = v_result, error = null where event_id = v_id;
  exception when others then
    update horsegpt_lockbox.stripe_events set result = 'error', error = left(sqlerrm, 500) where event_id = v_id;
    perform horsegpt.raise_alert('webhook_failed', v_id, 'A Stripe notice could not be applied: ' || left(sqlerrm, 300));
    return 'error: ' || left(sqlerrm, 300);
  end;
  return v_result;
end $$;

-- ===========================================================================
-- 11. SERVICE-ROLE DOORS FOR THE EDGE FUNCTIONS (never granted to members)
-- ===========================================================================
create or replace function horsegpt.svc_checkout_context(p_intent uuid)
returns table (intent_id uuid, account_id uuid, email text, plan_slug text, plan_name text, billing_interval text,
               stripe_price_id text, seats int, trial_days int, stripe_customer_id text, allow_promo_codes boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if horsegpt.flag_on('pause_paid_signups') then
    raise exception 'HG_PAID_PAUSED: new paid plans are paused right now' using errcode = '55000';
  end if;
  return query
    select i.id, i.account_id, u.email::text, p.slug, p.name, i.billing_interval,
           case when i.billing_interval = 'year' then p.stripe_price_id_year else p.stripe_price_id_month end,
           i.seats, i.trial_days, c.stripe_customer_id, horsegpt.flag_on('promo_codes')
    from horsegpt.checkout_intents i
    join horsegpt.plans p on p.slug = i.plan_slug
    join auth.users u on u.id = i.account_id
    left join horsegpt_lockbox.billing_customers c on c.account_id = i.account_id
    where i.id = p_intent and i.status = 'created' and i.created_at > now() - interval '1 hour';
end $$;

create or replace function horsegpt.svc_checkout_session_created(p_intent uuid, p_session text)
returns void language sql volatile security definer set search_path = '' as $$
  update horsegpt.checkout_intents set stripe_session_id = p_session, status = 'session_created'
  where id = p_intent and status = 'created';
$$;

create or replace function horsegpt.svc_customer_for(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select c.stripe_customer_id from horsegpt_lockbox.billing_customers c where c.account_id = p_user;
$$;

create or replace function horsegpt.svc_link_customer(p_user uuid, p_customer text)
returns text language sql volatile security definer set search_path = '' as $$
  insert into horsegpt_lockbox.billing_customers (account_id, stripe_customer_id) values (p_user, p_customer)
  on conflict (account_id) do nothing;
  select c.stripe_customer_id from horsegpt_lockbox.billing_customers c where c.account_id = p_user;
$$;

create or replace function horsegpt.svc_pending_jobs()
returns table (id uuid, kind text, stripe_subscription_id text, reason text)
language sql stable security definer set search_path = '' as $$
  select j.id, j.kind, j.stripe_subscription_id, j.reason from horsegpt_lockbox.billing_jobs j
  where j.done_at is null order by j.created_at limit 100;
$$;

create or replace function horsegpt.svc_job_done(p_id uuid, p_error text default null)
returns void language sql volatile security definer set search_path = '' as $$
  update horsegpt_lockbox.billing_jobs
     set done_at = case when p_error is null then now() end, error = left(p_error, 500)
   where id = p_id;
$$;

-- Notices the app must email (BIL-15 yearly renewal and price change, trial ending 2 days before). Each is
-- returned until svc_mark_notice_sent() records it.
create table horsegpt.price_changes (
  id uuid primary key default gen_random_uuid(),
  plan_slug text not null references horsegpt.plans (slug) on update cascade on delete cascade,
  billing_interval text not null check (billing_interval in ('month', 'year')),
  old_cents int, new_cents int,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index price_changes_plan_idx on horsegpt.price_changes (plan_slug);
create index price_changes_created_by_idx on horsegpt.price_changes (created_by);
create table horsegpt.billing_notices_sent (
  subscription_id uuid not null references horsegpt.subscriptions (id) on delete cascade,
  kind text not null check (kind in ('yearly_renewal', 'trial_ending', 'price_change')),
  due_at timestamptz not null,
  sent_at timestamptz not null default now(),
  primary key (subscription_id, kind, due_at)
);
alter table horsegpt.price_changes enable row level security;
alter table horsegpt.price_changes force row level security;
alter table horsegpt.billing_notices_sent enable row level security;
alter table horsegpt.billing_notices_sent force row level security;
create policy price_changes_admin_select on horsegpt.price_changes for select to authenticated using (horsegpt.is_admin());
create policy billing_notices_sent_admin_select on horsegpt.billing_notices_sent for select to authenticated using (horsegpt.is_admin());

create or replace function horsegpt.svc_billing_notices_due()
returns table (subscription_id uuid, account_id uuid, email text, kind text, due_at timestamptz, plan_name text)
language sql stable security definer set search_path = '' as $$
  with due as (
    select s.id, s.account_id, 'yearly_renewal'::text as kind, s.current_period_end as due_at, s.plan_slug
    from horsegpt.subscriptions s
    where s.billing_interval = 'year' and s.status in ('active', 'trialing') and not s.cancel_at_period_end
      and s.current_period_end between now() and now() + interval '30 days'
    union all
    select s.id, s.account_id, 'trial_ending', s.trial_end, s.plan_slug
    from horsegpt.subscriptions s
    where s.status = 'trialing' and s.trial_end between now() and now() + interval '2 days'
    union all
    select s.id, s.account_id, 'price_change', pc.created_at, s.plan_slug
    from horsegpt.price_changes pc join horsegpt.subscriptions s
      on s.plan_slug = pc.plan_slug and s.billing_interval = pc.billing_interval
     and horsegpt.sub_entitled(s.status, s.grace_until) and s.created_at < pc.created_at
    where pc.created_at > now() - interval '60 days')
  select d.id, d.account_id, u.email::text, d.kind, d.due_at, p.name
  from due d join auth.users u on u.id = d.account_id join horsegpt.plans p on p.slug = d.plan_slug
  where not exists (select 1 from horsegpt.billing_notices_sent n
                    where n.subscription_id = d.id and n.kind = d.kind and n.due_at = d.due_at);
$$;

create or replace function horsegpt.svc_mark_notice_sent(p_sub uuid, p_kind text, p_due timestamptz)
returns void language sql volatile security definer set search_path = '' as $$
  insert into horsegpt.billing_notices_sent (subscription_id, kind, due_at) values (p_sub, p_kind, p_due)
  on conflict do nothing;
$$;

-- ===========================================================================
-- 13. IMPERSONATION SESSIONS (ADM-08): consent required, banner via member-readable row, audit, auto-expiry
-- ===========================================================================
create table horsegpt.impersonation_sessions (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references auth.users (id) on delete cascade,
  member_id uuid not null references auth.users (id) on delete cascade,
  consent_note text not null check (char_length(btrim(consent_note)) between 5 and 500),
  started_at timestamptz not null default now(),
  expires_at timestamptz not null,
  ended_at timestamptz,
  constraint impersonation_not_self check (admin_id <> member_id),
  constraint impersonation_max_30 check (expires_at <= started_at + interval '30 minutes')
);
create index impersonation_admin_idx on horsegpt.impersonation_sessions (admin_id);
create index impersonation_member_idx on horsegpt.impersonation_sessions (member_id);
alter table horsegpt.impersonation_sessions enable row level security;
alter table horsegpt.impersonation_sessions force row level security;
create policy impersonation_select on horsegpt.impersonation_sessions for select to authenticated
  using (member_id = (select auth.uid()) or horsegpt.is_admin());

create or replace function horsegpt.admin_impersonation_start(p_member uuid, p_consent_note text, p_minutes int default 30)
returns table (session_id uuid, expires_at timestamptz)
language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid; v_exp timestamptz;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can do this' using errcode = '42501'; end if;
  if not horsegpt.flag_on('impersonation') then raise exception 'HG_SWITCHED_OFF: impersonation is switched off' using errcode = '55000'; end if;
  if p_member = (select auth.uid()) or exists (select 1 from horsegpt.admins ad where ad.user_id = p_member) then
    raise exception 'HG_NOT_ALLOWED: cannot view as yourself or another admin' using errcode = '42501';
  end if;
  if coalesce(char_length(btrim(p_consent_note)), 0) < 5 then
    raise exception 'HG_CONSENT_REQUIRED: say where the member gave consent' using errcode = '22023';
  end if;
  if not exists (select 1 from horsegpt.accounts a where a.user_id = p_member) then
    raise exception 'HG_NOT_FOUND: member not found' using errcode = '22023';
  end if;
  v_exp := now() + make_interval(mins => least(greatest(coalesce(p_minutes, 30), 1), 30));
  insert into horsegpt.impersonation_sessions (admin_id, member_id, consent_note, expires_at)
  values ((select auth.uid()), p_member, btrim(p_consent_note), v_exp) returning id into v_id;
  perform horsegpt.audit_write('impersonation.start', 'member', p_member::text, null,
                               jsonb_build_object('session', v_id, 'expires_at', v_exp), p_consent_note);
  return query select v_id, v_exp;
end $$;

create or replace function horsegpt.admin_impersonation_end(p_session uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_member uuid;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can do this' using errcode = '42501'; end if;
  update horsegpt.impersonation_sessions set ended_at = now()
   where id = p_session and ended_at is null and (admin_id = (select auth.uid()) or horsegpt.is_owner())
  returning member_id into v_member;
  if v_member is not null then
    perform horsegpt.audit_write('impersonation.end', 'member', v_member::text, null, jsonb_build_object('session', p_session), null);
  end if;
end $$;

-- ===========================================================================
-- 14. MEMBER STATUS (ADM-07, BIL-31): freeze / ban / unfreeze with a reason; cancels paid plans at once
-- ===========================================================================
create or replace function horsegpt.guard_account_fields()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.user_id is distinct from old.user_id or new.member_no is distinct from old.member_no
     or new.invite_id is distinct from old.invite_id or new.is_18_plus is distinct from old.is_18_plus then
    raise exception 'That field cannot be changed' using errcode = '42501';
  end if;
  if new.status is distinct from old.status
     and coalesce(current_setting('horsegpt.allow_status_change', true), 'off') <> 'on' then
    raise exception 'That field cannot be changed' using errcode = '42501';
  end if;
  if new.invited_by is distinct from old.invited_by
     and coalesce(current_setting('horsegpt.allow_inviter_change', true), 'off') <> 'on' then
    raise exception 'Who invited this member can only be corrected by an admin' using errcode = '42501';
  end if;
  return new;
end $$;

create or replace function horsegpt.queue_cancel_for(p_user uuid, p_method text)
returns int language plpgsql volatile security definer set search_path = '' as $$
declare v_n int;
begin
  with subs as (
    update horsegpt.subscriptions s set cancel_method = p_method, cancel_requested_at = now()
     where s.account_id = p_user and s.status in ('active', 'trialing', 'past_due', 'incomplete', 'unpaid', 'paused')
     returning s.stripe_subscription_id)
  insert into horsegpt_lockbox.billing_jobs (kind, stripe_subscription_id, reason, requested_by)
  select 'cancel_now', subs.stripe_subscription_id, p_method, (select auth.uid()) from subs
  on conflict do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

create or replace function horsegpt.billing_cancel_on_account_delete()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- only queue the Stripe cancel here: the subscription rows themselves are detached by the foreign keys
  insert into horsegpt_lockbox.billing_jobs (kind, stripe_subscription_id, reason, requested_by)
  select 'cancel_now', s.stripe_subscription_id, 'account_deleted', (select auth.uid())
  from horsegpt.subscriptions s
  where s.account_id = old.user_id and s.status in ('active', 'trialing', 'past_due', 'incomplete', 'unpaid', 'paused')
  on conflict do nothing;
  return old;
end $$;
create trigger accounts_billing_cancel_on_delete before delete on horsegpt.accounts
  for each row execute function horsegpt.billing_cancel_on_account_delete();

create or replace function horsegpt.admin_set_member_status(p_user uuid, p_status text, p_reason text)
returns int language plpgsql volatile security definer set search_path = '' as $$
declare v_old text; v_n int := 0;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can freeze or ban' using errcode = '42501'; end if;
  if p_status not in ('active', 'frozen', 'banned') then raise exception 'HG_BAD_STATUS: active, frozen or banned' using errcode = '22023'; end if;
  if coalesce(char_length(btrim(p_reason)), 0) < 5 then raise exception 'HG_REASON_REQUIRED: give a reason' using errcode = '22023'; end if;
  if p_user = (select auth.uid()) then raise exception 'HG_NOT_ALLOWED: not on your own account' using errcode = '42501'; end if;
  if exists (select 1 from horsegpt.admins ad where ad.user_id = p_user) and not horsegpt.is_owner() then
    raise exception 'HG_NOT_ALLOWED: only the Owner can change another admin' using errcode = '42501';
  end if;
  select status into v_old from horsegpt.accounts where user_id = p_user for update;
  if not found then raise exception 'HG_NOT_FOUND: member not found' using errcode = '22023'; end if;
  perform set_config('horsegpt.allow_status_change', 'on', true);
  update horsegpt.accounts set status = p_status where user_id = p_user;
  perform set_config('horsegpt.allow_status_change', 'off', true);
  if p_status in ('frozen', 'banned') then
    v_n := horsegpt.queue_cancel_for(p_user, case when p_status = 'banned' then 'admin_ban' else 'admin_freeze' end);
  end if;
  perform horsegpt.audit_write('member.' || case p_status when 'active' then 'unfreeze' when 'frozen' then 'freeze' else 'ban' end,
                               'member', p_user::text, jsonb_build_object('status', v_old),
                               jsonb_build_object('status', p_status, 'cancels_queued', v_n), p_reason);
  return v_n;
end $$;

-- ===========================================================================
-- 15. ADMIN: lookup, plans editor, switches, settings, refunds, dashboards, logs
-- ===========================================================================
create or replace function horsegpt.admin_list_admins()
returns table (user_id uuid, name text, email text, role text, refund_limit_cents int, granted_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query select ad.user_id, a.first_name || ' ' || a.last_name, u.email::text, ad.role, ad.refund_limit_cents, ad.granted_at
               from horsegpt.admins ad join horsegpt.accounts a on a.user_id = ad.user_id join auth.users u on u.id = ad.user_id
               order by ad.role, ad.granted_at;
end $$;

create or replace function horsegpt.admin_find_members(p_q text)
returns table (user_id uuid, member_no bigint, first_name text, last_name text, email text, status text,
               plan_slug text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare v_q text := nullif(lower(btrim(coalesce(p_q, ''))), '');
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can look up members' using errcode = '42501'; end if;
  return query
    select a.user_id, a.member_no, a.first_name, a.last_name, u.email::text, a.status,
           (select po.plan_slug from horsegpt.billing_plan_of(a.user_id) po), a.created_at
    from horsegpt.accounts a join auth.users u on u.id = a.user_id
    where v_q is null
       or (v_q ~ '^#?[0-9]{1,18}$' and a.member_no = ltrim(v_q, '#')::bigint)
       or position(v_q in lower(coalesce(u.email, ''))) > 0
       or position(v_q in lower(a.first_name || ' ' || a.last_name)) > 0
    order by a.created_at desc limit 50;
end $$;

create or replace function horsegpt.admin_member_detail(p_user uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can look up members' using errcode = '42501'; end if;
  select jsonb_build_object(
    'user_id', a.user_id, 'member_no', a.member_no, 'first_name', a.first_name, 'last_name', a.last_name,
    'email', u.email, 'status', a.status, 'residence_state', a.residence_state, 'city', a.city, 'roles', a.roles,
    'created_at', a.created_at, 'invited_by', a.invited_by,
    'is_admin', exists (select 1 from horsegpt.admins ad where ad.user_id = a.user_id),
    'plan', (select to_jsonb(po) from horsegpt.billing_plan_of(a.user_id) po),
    'questions_today', horsegpt.questions_used_today(a.user_id),
    'subscriptions', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'plan', s.plan_slug, 'status', s.status,
        'interval', s.billing_interval, 'seats', s.seats, 'period_end', s.current_period_end,
        'cancel_at_period_end', s.cancel_at_period_end, 'cancel_method', s.cancel_method) order by s.created_at desc)
      from horsegpt.subscriptions s where s.account_id = a.user_id or s.beneficiary_id = a.user_id), '[]'::jsonb),
    'invoices', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'status', i.status, 'gross_cents', i.gross_cents,
        'tax_cents', i.tax_cents, 'paid_at', i.paid_at, 'stripe_invoice_id', i.stripe_invoice_id,
        'payer_fingerprint', i.payer_fingerprint) order by i.created_at desc)
      from (select * from horsegpt.invoices i2 where i2.account_id = a.user_id order by i2.created_at desc limit 20) i), '[]'::jsonb),
    'refunds', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'kind', r.kind, 'amount_cents', r.amount_cents,
        'status', r.status, 'created_at', r.created_at)) from horsegpt.refunds r where r.account_id = a.user_id), '[]'::jsonb),
    'seats', coalesce((select jsonb_agg(jsonb_build_object('subscription_id', t.subscription_id, 'role', t.role))
      from horsegpt.team_seats t where t.user_id = a.user_id and t.removed_at is null), '[]'::jsonb),
    'invites_made', (select count(*) from horsegpt.invite_links i where i.created_by = a.user_id),
    'invites_joined', (select count(*) from horsegpt.invite_links i where i.created_by = a.user_id and i.used_at is not null),
    'pages', (select count(*) from horsegpt.profiles p where p.owner_id = a.user_id),
    'horses', (select count(*) from horsegpt.animals an where an.owner_id = a.user_id),
    'reports_against_open', (select count(*) from horsegpt.reports r where r.target_owner = a.user_id and r.status = 'open'),
    'reports_made', (select count(*) from horsegpt.reports r where r.reporter = a.user_id))
  into v
  from horsegpt.accounts a join auth.users u on u.id = a.user_id where a.user_id = p_user;
  if v is null then raise exception 'HG_NOT_FOUND: member not found' using errcode = '22023'; end if;
  return v;
end $$;

-- Plans editor (ADM-16, BIL-04): Owner only; every change audited; price changes queue member notices (BIL-15).
create or replace function horsegpt.admin_update_plan(p_slug text, p_patch jsonb, p_reason text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_before horsegpt.plans%rowtype; v_after horsegpt.plans%rowtype; k text;
begin
  if not horsegpt.is_owner() then raise exception 'Only the Owner can change plans' using errcode = '42501'; end if;
  for k in select jsonb_object_keys(coalesce(p_patch, '{}'::jsonb)) loop
    if k not in ('name', 'tagline', 'price_cents', 'yearly_price_cents', 'price_note', 'daily_cap', 'fair_use', 'trial_days',
                 'recommended', 'active', 'sort', 'stripe_price_id_month', 'stripe_price_id_year') then
      raise exception 'HG_BAD_FIELD: % cannot be changed here', k using errcode = '22023';
    end if;
  end loop;
  select * into v_before from horsegpt.plans where slug = p_slug for update;
  if not found then raise exception 'HG_NOT_FOUND: no such plan' using errcode = '22023'; end if;
  if p_slug = 'free' and (p_patch ? 'price_cents' or p_patch ? 'yearly_price_cents' or p_patch ? 'active') then
    raise exception 'HG_BAD_FIELD: the Free plan stays free and on' using errcode = '22023';
  end if;
  if coalesce((p_patch ->> 'recommended')::boolean, false) then
    update horsegpt.plans set recommended = false where recommended and slug <> p_slug;
  end if;
  update horsegpt.plans p set
    name = case when p_patch ? 'name' then p_patch ->> 'name' else p.name end,
    tagline = case when p_patch ? 'tagline' then p_patch ->> 'tagline' else p.tagline end,
    price_cents = case when p_patch ? 'price_cents' then (p_patch ->> 'price_cents')::int else p.price_cents end,
    yearly_price_cents = case when p_patch ? 'yearly_price_cents' then (p_patch ->> 'yearly_price_cents')::int else p.yearly_price_cents end,
    price_note = case when p_patch ? 'price_note' then p_patch ->> 'price_note' else p.price_note end,
    daily_cap = case when p_patch ? 'daily_cap' then (p_patch ->> 'daily_cap')::int else p.daily_cap end,
    fair_use = case when p_patch ? 'fair_use' then (p_patch ->> 'fair_use')::boolean else p.fair_use end,
    trial_days = case when p_patch ? 'trial_days' then (p_patch ->> 'trial_days')::int else p.trial_days end,
    recommended = case when p_patch ? 'recommended' then (p_patch ->> 'recommended')::boolean else p.recommended end,
    active = case when p_patch ? 'active' then (p_patch ->> 'active')::boolean else p.active end,
    sort = case when p_patch ? 'sort' then (p_patch ->> 'sort')::int else p.sort end,
    stripe_price_id_month = case when p_patch ? 'stripe_price_id_month' then p_patch ->> 'stripe_price_id_month' else p.stripe_price_id_month end,
    stripe_price_id_year = case when p_patch ? 'stripe_price_id_year' then p_patch ->> 'stripe_price_id_year' else p.stripe_price_id_year end,
    updated_by = (select auth.uid())
  where p.slug = p_slug
  returning * into v_after;
  if v_after.price_cents is distinct from v_before.price_cents and v_before.price_cents is not null then
    insert into horsegpt.price_changes (plan_slug, billing_interval, old_cents, new_cents, created_by)
    values (p_slug, 'month', v_before.price_cents, v_after.price_cents, (select auth.uid()));
  end if;
  if v_after.yearly_price_cents is distinct from v_before.yearly_price_cents and v_before.yearly_price_cents is not null then
    insert into horsegpt.price_changes (plan_slug, billing_interval, old_cents, new_cents, created_by)
    values (p_slug, 'year', v_before.yearly_price_cents, v_after.yearly_price_cents, (select auth.uid()));
  end if;
  perform horsegpt.audit_write('plan.update', 'plan', p_slug,
    to_jsonb(v_before) - 'updated_at' - 'updated_by', to_jsonb(v_after) - 'updated_at' - 'updated_by', p_reason);
end $$;

create or replace function horsegpt.admin_set_plan_feature(p_plan text, p_feature text, p_included boolean, p_limit int, p_reason text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_before jsonb;
begin
  if not horsegpt.is_owner() then raise exception 'Only the Owner can change plans' using errcode = '42501'; end if;
  select to_jsonb(pf) into v_before from horsegpt.plan_features pf where pf.plan_slug = p_plan and pf.feature_key = p_feature;
  insert into horsegpt.plan_features (plan_slug, feature_key, included, limit_value)
  values (p_plan, p_feature, coalesce(p_included, false), p_limit)
  on conflict (plan_slug, feature_key) do update set included = excluded.included, limit_value = excluded.limit_value;
  perform horsegpt.audit_write('plan.feature', 'plan', p_plan || ':' || p_feature, v_before,
    jsonb_build_object('included', coalesce(p_included, false), 'limit_value', p_limit), p_reason);
end $$;

create or replace function horsegpt.admin_set_feature_status(p_feature text, p_status text, p_reason text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_old text;
begin
  if not horsegpt.is_owner() then raise exception 'Only the Owner can decide features' using errcode = '42501'; end if;
  select status into v_old from horsegpt.features where key = p_feature for update;
  if not found then raise exception 'HG_NOT_FOUND: no such feature' using errcode = '22023'; end if;
  update horsegpt.features set status = p_status where key = p_feature;
  perform horsegpt.audit_write('feature.status', 'feature', p_feature, jsonb_build_object('status', v_old),
                               jsonb_build_object('status', p_status), p_reason);
end $$;

-- Switches (ADM-17): every flip is logged. Turning ON a money switch needs the Owner and a second call within
-- 10 minutes (the first returns 'confirm_needed').
create or replace function horsegpt.admin_set_flag(p_key text, p_enabled boolean, p_note text default null)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare f horsegpt.feature_flags%rowtype; v_me uuid := (select auth.uid());
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can flip switches' using errcode = '42501'; end if;
  select * into f from horsegpt.feature_flags where key = p_key for update;
  if not found then raise exception 'HG_NOT_FOUND: no such switch' using errcode = '22023'; end if;
  if p_enabled is null then raise exception 'HG_BAD_VALUE: on or off' using errcode = '22023'; end if;
  if f.enabled = p_enabled then return 'unchanged'; end if;
  if p_enabled and f.touches_money then
    if not horsegpt.is_owner() then raise exception 'Only the Owner can switch on anything that touches money' using errcode = '42501'; end if;
    if f.pending_on_by is distinct from v_me or f.pending_on_at < now() - interval '10 minutes' then
      update horsegpt.feature_flags set pending_on_by = v_me, pending_on_at = now() where key = p_key;
      perform horsegpt.audit_write('switch.confirm_requested', 'switch', p_key, null, null, p_note);
      return 'confirm_needed';
    end if;
  end if;
  update horsegpt.feature_flags
     set enabled = p_enabled, changed_by = v_me, changed_at = now(), note = left(p_note, 500), pending_on_by = null, pending_on_at = null
   where key = p_key;
  perform horsegpt.audit_write('switch.' || case when p_enabled then 'on' else 'off' end, 'switch', p_key,
                               jsonb_build_object('enabled', f.enabled), jsonb_build_object('enabled', p_enabled), p_note);
  return case when p_enabled then 'on' else 'off' end;
end $$;

create or replace function horsegpt.admin_set_setting(p_key text, p_value jsonb, p_reason text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare s horsegpt.system_settings%rowtype;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can change settings' using errcode = '42501'; end if;
  select * into s from horsegpt.system_settings where key = p_key for update;
  if not found then raise exception 'HG_NOT_FOUND: no such setting' using errcode = '22023'; end if;
  if s.owner_only and not horsegpt.is_owner() then raise exception 'Only the Owner can change this setting' using errcode = '42501'; end if;
  if p_key in ('grace_days', 'helper_default_refund_limit_cents')
     and (jsonb_typeof(p_value) <> 'number' or (p_value #>> '{}')::numeric < 0) then
    raise exception 'HG_BAD_VALUE: a number of 0 or more' using errcode = '22023';
  end if;
  if p_key = 'quota_timezone' then
    if jsonb_typeof(p_value) <> 'string' or not exists (select 1 from pg_catalog.pg_timezone_names t where t.name = p_value #>> '{}') then
      raise exception 'HG_BAD_VALUE: unknown time zone' using errcode = '22023';
    end if;
  end if;
  if p_key = 'site_banner' and not (jsonb_typeof(p_value) = 'null'
       or (jsonb_typeof(p_value) = 'string' and char_length(p_value #>> '{}') <= 280)) then
    raise exception 'HG_BAD_VALUE: banner text up to 280 characters' using errcode = '22023';
  end if;
  update horsegpt.system_settings set value = p_value, updated_by = (select auth.uid()), updated_at = now() where key = p_key;
  perform horsegpt.audit_write('setting.update', 'setting', p_key, jsonb_build_object('value', s.value),
                               jsonb_build_object('value', p_value), p_reason);
end $$;

create or replace function horsegpt.admin_publish_brand(p_reason text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_old jsonb; v_new jsonb;
begin
  if not horsegpt.is_owner() then raise exception 'Only the Owner can publish the brand' using errcode = '42501'; end if;
  select value into v_old from horsegpt.system_settings where key = 'brand';
  select value into v_new from horsegpt.system_settings where key = 'brand_draft';
  update horsegpt.system_settings set value = v_new, updated_by = (select auth.uid()), updated_at = now() where key = 'brand';
  perform horsegpt.audit_write('brand.publish', 'setting', 'brand', v_old, v_new, p_reason);
end $$;

-- Refunds (ADM-15, flow 5): records the request (audited) and returns what the stripe-checkout edge function
-- needs to make the Stripe TEST refund. The refund row is completed by the Stripe notice.
create or replace function horsegpt.admin_request_refund(p_invoice uuid, p_amount_cents int, p_reason text)
returns table (refund_id uuid, stripe_charge_id text, stripe_payment_intent_id text, amount_cents int)
language plpgsql volatile security definer set search_path = '' as $$
declare inv horsegpt.invoices%rowtype; v_left int; v_limit int; v_id uuid;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can refund' using errcode = '42501'; end if;
  if coalesce(char_length(btrim(p_reason)), 0) < 5 then raise exception 'HG_REASON_REQUIRED: give a reason' using errcode = '22023'; end if;
  select * into inv from horsegpt.invoices where id = p_invoice for update;
  if not found or inv.status <> 'paid' or (inv.stripe_charge_id is null and inv.stripe_payment_intent_id is null) then
    raise exception 'HG_NOT_REFUNDABLE: only a paid invoice can be refunded' using errcode = '22023';
  end if;
  select inv.gross_cents - coalesce(sum(r.amount_cents), 0) into v_left from horsegpt.refunds r
   where r.invoice_id = inv.id and r.kind = 'refund' and r.status in ('requested', 'pending', 'succeeded');
  if p_amount_cents is null or p_amount_cents <= 0 or p_amount_cents > v_left then
    raise exception 'HG_BAD_AMOUNT: between 1 and % cents', v_left using errcode = '22023';
  end if;
  if not horsegpt.is_owner() then
    select coalesce(ad.refund_limit_cents, (horsegpt.setting('helper_default_refund_limit_cents') #>> '{}')::int, 0)
      into v_limit from horsegpt.admins ad where ad.user_id = (select auth.uid());
    if p_amount_cents > v_limit then
      raise exception 'HG_OVER_LIMIT: your refund limit is % cents; ask the Owner', v_limit using errcode = '42501';
    end if;
  end if;
  insert into horsegpt.refunds (invoice_id, account_id, kind, amount_cents, currency, status, reason, requested_by)
  values (inv.id, inv.account_id, 'refund', p_amount_cents, inv.currency, 'requested', left(btrim(p_reason), 500), (select auth.uid()))
  returning id into v_id;
  perform horsegpt.audit_write('refund.request', 'invoice', inv.id::text, jsonb_build_object('refundable_cents', v_left),
                               jsonb_build_object('refund_id', v_id, 'amount_cents', p_amount_cents), p_reason);
  return query select v_id, inv.stripe_charge_id, inv.stripe_payment_intent_id, p_amount_cents;
end $$;

create or replace function horsegpt.admin_ack_alert(p_alert uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  update horsegpt.admin_alerts set ack_at = now(), ack_by = (select auth.uid()) where id = p_alert and ack_at is null;
  if found then perform horsegpt.audit_write('alert.ack', 'alert', p_alert::text, null, null, null); end if;
end $$;

create or replace function horsegpt.admin_audit_log(p_action text default null, p_actor uuid default null, p_limit int default 100)
returns table (id bigint, at timestamptz, actor uuid, actor_name text, action text, target_kind text, target_id text,
               before jsonb, after jsonb, reason text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query
    select l.id, l.at, l.actor, coalesce((select a.first_name || ' ' || a.last_name from horsegpt.accounts a where a.user_id = l.actor), 'System'),
           l.action, l.target_kind, l.target_id, l.before, l.after, l.reason
    from horsegpt.audit_log l
    where (p_action is null or l.action like p_action || '%') and (p_actor is null or l.actor = p_actor)
    order by l.id desc limit greatest(1, least(coalesce(p_limit, 100), 1000));
end $$;

create or replace function horsegpt.admin_stripe_events(p_limit int default 100)
returns table (event_id text, type text, received_at timestamptz, handled_at timestamptz, attempts int, result text, error text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  return query select e.event_id, e.type, e.received_at, e.handled_at, e.attempts, e.result, e.error
               from horsegpt_lockbox.stripe_events e order by e.received_at desc
               limit greatest(1, least(coalesce(p_limit, 100), 1000));
end $$;

-- Admin home tiles (ADM-04). Tiles from other areas (data requests, claims, errors) are added by those areas.
create or replace function horsegpt.admin_home()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_day timestamptz := horsegpt.quota_day_start();
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can see this' using errcode = '42501'; end if;
  return jsonb_build_object(
    'members_total', (select count(*) from horsegpt.accounts),
    'new_members_today', (select count(*) from horsegpt.accounts a where a.created_at >= v_day),
    'invites_made_today', (select count(*) from horsegpt.invite_links i where i.created_at >= v_day),
    'invites_sent_today', (select count(*) from horsegpt.invite_links i where i.sent_at >= v_day),
    'invites_accepted_today', (select count(*) from horsegpt.invite_links i where i.used_at >= v_day),
    'open_reports', (select count(*) from horsegpt.reports r where r.status = 'open'),
    'paid_members', (select count(distinct s.beneficiary_id) from horsegpt.subscriptions s where horsegpt.sub_entitled(s.status, s.grace_until)),
    'failed_payments_7d', (select count(*) from horsegpt.invoices i where i.status = 'failed' and i.created_at > now() - interval '7 days'),
    'webhook_errors_7d', (select count(*) from horsegpt_lockbox.stripe_events e where e.result = 'error' and e.received_at > now() - interval '7 days'),
    'open_alerts', (select count(*) from horsegpt.admin_alerts al where al.ack_at is null),
    'answer_test_latest', (select jsonb_build_object('passed', r.passed, 'total', r.total, 'finished_at', r.finished_at)
                           from horsegpt.answer_test_runs r where r.finished_at is not null order by r.finished_at desc limit 1),
    'stop_ai', horsegpt.flag_on('stop_ai'),
    'pause_paid_signups', horsegpt.flag_on('pause_paid_signups'));
end $$;

create or replace function horsegpt.admin_usage_daily(p_from date, p_to date)
returns table (day date, new_members int, questions int, askers int, invites_made int, invites_sent int, invites_accepted int,
               paid_signups int)
language plpgsql stable security definer set search_path = '' as $$
declare v_tz text := coalesce(horsegpt.setting('quota_timezone') #>> '{}', 'UTC');
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can see this' using errcode = '42501'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then
    raise exception 'HG_BAD_RANGE: up to one year' using errcode = '22023';
  end if;
  return query
    select d::date,
      (select count(*)::int from horsegpt.accounts a where (a.created_at at time zone v_tz)::date = d::date),
      (select count(*)::int from horsegpt_lockbox.messages m where m.role = 'user' and (m.created_at at time zone v_tz)::date = d::date),
      (select count(distinct m.link_id)::int from horsegpt_lockbox.messages m where m.role = 'user' and (m.created_at at time zone v_tz)::date = d::date),
      (select count(*)::int from horsegpt.invite_links i where (i.created_at at time zone v_tz)::date = d::date),
      (select count(*)::int from horsegpt.invite_links i where (i.sent_at at time zone v_tz)::date = d::date),
      (select count(*)::int from horsegpt.invite_links i where (i.used_at at time zone v_tz)::date = d::date),
      (select count(*)::int from horsegpt.subscriptions s where (s.created_at at time zone v_tz)::date = d::date)
    from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') d
    order by 1;
end $$;

create or replace function horsegpt.admin_plan_counts()
returns table (plan_slug text, plan_name text, members int, active int, trialing int, past_due int, canceling int, mrr_cents bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can see this' using errcode = '42501'; end if;
  return query
    with eff as (select po.plan_slug from horsegpt.accounts a cross join lateral horsegpt.billing_plan_of(a.user_id) po where a.status = 'active')
    select p.slug, p.name,
      (select count(*)::int from eff where eff.plan_slug = p.slug),
      (select count(*)::int from horsegpt.subscriptions s where s.plan_slug = p.slug and s.status = 'active'),
      (select count(*)::int from horsegpt.subscriptions s where s.plan_slug = p.slug and s.status = 'trialing'),
      (select count(*)::int from horsegpt.subscriptions s where s.plan_slug = p.slug and s.status = 'past_due'),
      (select count(*)::int from horsegpt.subscriptions s where s.plan_slug = p.slug and s.cancel_at_period_end
         and horsegpt.sub_entitled(s.status, s.grace_until)),
      (select coalesce(sum(case when s.billing_interval = 'year' then coalesce(p.yearly_price_cents, 0) / 12
                                else coalesce(p.price_cents, 0) end * s.seats), 0)::bigint
         from horsegpt.subscriptions s where s.plan_slug = p.slug and s.status = 'active')
    from horsegpt.plans p order by p.sort;
end $$;

create or replace function horsegpt.admin_revenue_daily(p_from date, p_to date)
returns table (day date, invoices_paid int, gross_cents bigint, tax_cents bigint, fee_cents bigint,
               refunds_cents bigint, chargebacks_cents bigint)
language plpgsql stable security definer set search_path = '' as $$
declare v_tz text := coalesce(horsegpt.setting('quota_timezone') #>> '{}', 'UTC');
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can see this' using errcode = '42501'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then
    raise exception 'HG_BAD_RANGE: up to one year' using errcode = '22023';
  end if;
  return query
    select d::date,
      (select count(*)::int from horsegpt.invoices i where i.status = 'paid' and (i.paid_at at time zone v_tz)::date = d::date),
      (select coalesce(sum(i.gross_cents), 0)::bigint from horsegpt.invoices i where i.status = 'paid' and (i.paid_at at time zone v_tz)::date = d::date),
      (select coalesce(sum(i.tax_cents), 0)::bigint from horsegpt.invoices i where i.status = 'paid' and (i.paid_at at time zone v_tz)::date = d::date),
      (select coalesce(sum(i.fee_cents), 0)::bigint from horsegpt.invoices i where i.status = 'paid' and (i.paid_at at time zone v_tz)::date = d::date),
      (select coalesce(sum(r.amount_cents), 0)::bigint from horsegpt.refunds r where r.kind = 'refund' and r.status = 'succeeded' and (r.created_at at time zone v_tz)::date = d::date),
      (select coalesce(sum(r.amount_cents), 0)::bigint from horsegpt.refunds r where r.kind = 'chargeback' and (r.created_at at time zone v_tz)::date = d::date)
    from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') d
    order by 1;
end $$;

-- ===========================================================================
-- 16. GRANTS. anon gets nothing. Members get read on their own rows (RLS decides) and the member RPCs.
-- ===========================================================================
revoke all on horsegpt.audit_log, horsegpt.feature_flags, horsegpt.system_settings, horsegpt.admin_alerts, horsegpt.plans,
  horsegpt.features, horsegpt.plan_features, horsegpt.checkout_intents, horsegpt.subscriptions, horsegpt.team_seats,
  horsegpt.invoices, horsegpt.refunds, horsegpt.sale_events, horsegpt.price_changes,
  horsegpt.billing_notices_sent, horsegpt.impersonation_sessions
  from public, anon, authenticated;
revoke all on horsegpt_lockbox.billing_customers, horsegpt_lockbox.seat_contacts, horsegpt_lockbox.billing_jobs,
  horsegpt_lockbox.stripe_events from public, anon, authenticated;
grant select on horsegpt.audit_log, horsegpt.feature_flags, horsegpt.system_settings, horsegpt.admin_alerts, horsegpt.plans,
  horsegpt.features, horsegpt.plan_features, horsegpt.checkout_intents, horsegpt.subscriptions, horsegpt.team_seats,
  horsegpt.refunds, horsegpt.sale_events, horsegpt.price_changes, horsegpt.billing_notices_sent,
  horsegpt.impersonation_sessions to authenticated;
-- invoices: members read their own amounts, never the payer fingerprint (admins see it in admin_member_detail).
grant select (id, account_id, subscription_id, stripe_invoice_id, status, currency, gross_cents, tax_cents, hosted_invoice_url,
              paid_at, created_at) on horsegpt.invoices to authenticated;
grant all on horsegpt.audit_log, horsegpt.feature_flags, horsegpt.system_settings, horsegpt.admin_alerts, horsegpt.plans,
  horsegpt.features, horsegpt.plan_features, horsegpt.checkout_intents, horsegpt.subscriptions, horsegpt.team_seats,
  horsegpt.invoices, horsegpt.refunds, horsegpt.sale_events, horsegpt.price_changes,
  horsegpt.billing_notices_sent, horsegpt.impersonation_sessions to service_role;

do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'horsegpt' and p.proname = any (array[
      'is_owner', 'forbid_change', 'audit_write', 'audit_from_report_action', 'audit_from_inviter_correction', 'audit_from_admins',
      'setting', 'flag_on', 'flags', 'public_settings', 'raise_alert', 'can_manage_team', 'sub_entitled', 'quota_day_start',
      'billing_plan_of', 'questions_used_today', 'my_plan', 'plan_allows', 'plan_feature_matrix',
      'billing_sync_plan_code', 'billing_sync_plan_code_trg',
      'billing_start_checkout', 'billing_request_cancel', 'billing_request_resume', 'team_check_seat_change', 'team_seat_add',
      'team_seat_remove', 'team_seat_set_role', 'team_seat_accept', 'team_seat_list', 'my_team_invites',
      'stripe_apply_refund', 'stripe_apply_event', 'svc_checkout_context', 'svc_checkout_session_created', 'svc_customer_for',
      'svc_link_customer', 'svc_pending_jobs', 'svc_job_done', 'svc_billing_notices_due', 'svc_mark_notice_sent',
      'admin_impersonation_start',
      'admin_impersonation_end', 'guard_account_fields', 'queue_cancel_for', 'billing_cancel_on_account_delete',
      'admin_set_member_status', 'admin_list_admins', 'admin_find_members', 'admin_member_detail', 'admin_update_plan',
      'admin_set_plan_feature', 'admin_set_feature_status', 'admin_set_flag', 'admin_set_setting', 'admin_publish_brand',
      'admin_request_refund', 'admin_ack_alert', 'admin_audit_log', 'admin_stripe_events', 'admin_home', 'admin_usage_daily',
      'admin_plan_counts', 'admin_revenue_daily'])
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;

-- member doors
grant execute on function horsegpt.is_owner(), horsegpt.can_manage_team(uuid), horsegpt.flags(), horsegpt.public_settings(),
  horsegpt.my_plan(), horsegpt.plan_allows(text), horsegpt.plan_feature_matrix(),
  horsegpt.billing_start_checkout(text, text, int, boolean, text, text), horsegpt.billing_request_cancel(),
  horsegpt.billing_request_resume(), horsegpt.team_check_seat_change(uuid, int), horsegpt.team_seat_add(uuid, text, text),
  horsegpt.team_seat_remove(uuid), horsegpt.team_seat_set_role(uuid, text), horsegpt.team_seat_accept(uuid),
  horsegpt.team_seat_list(uuid), horsegpt.my_team_invites() to authenticated;
-- admin doors (each checks is_admin()/is_owner() inside)
grant execute on function horsegpt.admin_impersonation_start(uuid, text, int),
  horsegpt.admin_impersonation_end(uuid), horsegpt.admin_set_member_status(uuid, text, text), horsegpt.admin_list_admins(),
  horsegpt.admin_find_members(text), horsegpt.admin_member_detail(uuid), horsegpt.admin_update_plan(text, jsonb, text),
  horsegpt.admin_set_plan_feature(text, text, boolean, int, text), horsegpt.admin_set_feature_status(text, text, text),
  horsegpt.admin_set_flag(text, boolean, text), horsegpt.admin_set_setting(text, jsonb, text), horsegpt.admin_publish_brand(text),
  horsegpt.admin_request_refund(uuid, int, text), horsegpt.admin_ack_alert(uuid), horsegpt.admin_audit_log(text, uuid, int),
  horsegpt.admin_stripe_events(int), horsegpt.admin_home(), horsegpt.admin_usage_daily(date, date),
  horsegpt.admin_plan_counts(),
  horsegpt.admin_revenue_daily(date, date) to authenticated;
-- server-only doors (service key; used by the edge functions and the chat server)
grant execute on function horsegpt.stripe_apply_event(jsonb, jsonb), horsegpt.svc_checkout_context(uuid),
  horsegpt.svc_checkout_session_created(uuid, text), horsegpt.svc_customer_for(uuid), horsegpt.svc_link_customer(uuid, text),
  horsegpt.svc_pending_jobs(), horsegpt.svc_job_done(uuid, text), horsegpt.svc_billing_notices_due(),
  horsegpt.svc_mark_notice_sent(uuid, text, timestamptz) to service_role;
