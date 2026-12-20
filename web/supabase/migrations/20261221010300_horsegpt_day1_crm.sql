-- Day-1 CRM and Business Studio spine. Additive.
-- Undo: supabase/undo/UNDO_20261221010300_horsegpt_day1_crm.sql

create table if not exists horsegpt.business_team_roles (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  user_id uuid not null,
  role text not null check (role in ('owner', 'trainer')),
  money_hidden boolean not null default false,
  social_manager boolean not null default false,
  status text not null default 'active' check (status in ('active', 'removed')),
  created_at timestamptz not null default now(),
  unique (business_id, user_id)
);
create index if not exists idx_business_team_roles_user on horsegpt.business_team_roles (user_id, status);
alter table horsegpt.business_team_roles enable row level security;
alter table horsegpt.business_team_roles force row level security;
create policy business_team_roles_member on horsegpt.business_team_roles
  for select to authenticated
  using (user_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.business_team_roles from public, anon, authenticated;
grant select on horsegpt.business_team_roles to authenticated;

create table if not exists horsegpt.crm_subscriptions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  user_id uuid not null,
  follow_state text not null default 'follow_only'
    check (follow_state in ('follow_and_subscribe', 'follow_only', 'unfollowed')),
  shared_with_team boolean not null default false,
  disclosed_team_count integer not null default 0 check (disclosed_team_count >= 0),
  sms_opt_in boolean not null default false,
  email_opt_in boolean not null default false,
  status text not null default 'active' check (status in ('active', 'closed')),
  created_at timestamptz not null default now(),
  unique (business_id, user_id)
);
create index if not exists idx_crm_subscriptions_user on horsegpt.crm_subscriptions (user_id, status);
create index if not exists idx_crm_subscriptions_business on horsegpt.crm_subscriptions (business_id, follow_state);
alter table horsegpt.crm_subscriptions enable row level security;
alter table horsegpt.crm_subscriptions force row level security;
create policy crm_subscriptions_party on horsegpt.crm_subscriptions
  for select to authenticated
  using (user_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.crm_subscriptions from public, anon, authenticated;
grant select on horsegpt.crm_subscriptions to authenticated;

create table if not exists horsegpt.crm_broadcasts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  created_by uuid not null,
  channel text not null check (channel in ('sms', 'email', 'in_app')),
  body text not null check (char_length(body) between 1 and 2000),
  status text not null default 'draft' check (status in ('draft', 'queued', 'sent', 'cancelled')),
  created_at timestamptz not null default now()
);
create index if not exists idx_crm_broadcasts_business on horsegpt.crm_broadcasts (business_id, status);
alter table horsegpt.crm_broadcasts enable row level security;
alter table horsegpt.crm_broadcasts force row level security;
create policy crm_broadcasts_admin on horsegpt.crm_broadcasts
  for select to authenticated using (horsegpt.is_admin() or created_by = (select auth.uid()));
revoke all on horsegpt.crm_broadcasts from public, anon, authenticated;
grant select on horsegpt.crm_broadcasts to authenticated;

create table if not exists horsegpt.business_ai_questions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  user_id uuid not null,
  question text not null check (char_length(question) between 1 and 2000),
  status text not null default 'open' check (status in ('open', 'answered', 'closed')),
  created_at timestamptz not null default now()
);
create index if not exists idx_business_ai_questions_user on horsegpt.business_ai_questions (user_id, status);
alter table horsegpt.business_ai_questions enable row level security;
alter table horsegpt.business_ai_questions force row level security;
create policy business_ai_questions_owner on horsegpt.business_ai_questions
  for select to authenticated using (user_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.business_ai_questions from public, anon, authenticated;
grant select on horsegpt.business_ai_questions to authenticated;

create table if not exists horsegpt.business_scheduled_posts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  created_by uuid not null,
  body text not null check (char_length(body) between 1 and 4000),
  scheduled_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled', 'posted', 'cancelled')),
  created_at timestamptz not null default now()
);
create index if not exists idx_business_scheduled_posts_status on horsegpt.business_scheduled_posts (status, scheduled_at);
alter table horsegpt.business_scheduled_posts enable row level security;
alter table horsegpt.business_scheduled_posts force row level security;
create policy business_scheduled_posts_owner on horsegpt.business_scheduled_posts
  for select to authenticated using (created_by = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.business_scheduled_posts from public, anon, authenticated;
grant select on horsegpt.business_scheduled_posts to authenticated;

create table if not exists horsegpt.crm_export_audit (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  exported_by uuid not null,
  row_count integer not null default 0,
  dpa_consent_at timestamptz,
  canary_watermark text,
  status text not null default 'logged' check (status in ('logged', 'blocked')),
  created_at timestamptz not null default now()
);
create index if not exists idx_crm_export_audit_business on horsegpt.crm_export_audit (business_id, status);
alter table horsegpt.crm_export_audit enable row level security;
alter table horsegpt.crm_export_audit force row level security;
create policy crm_export_audit_admin on horsegpt.crm_export_audit
  for select to authenticated using (horsegpt.is_admin() or exported_by = (select auth.uid()));
revoke all on horsegpt.crm_export_audit from public, anon, authenticated;
grant select on horsegpt.crm_export_audit to authenticated;

create or replace view horsegpt.crm_audience_view
with (security_invoker = true) as
select
  s.id,
  s.business_id,
  s.user_id,
  s.follow_state,
  horsegpt.display_name_safe(s.user_id) as display_name,
  null::text as email,
  null::text as phone
from horsegpt.crm_subscriptions s
join horsegpt.accounts a on a.user_id = s.user_id
where s.status = 'active';

revoke all on horsegpt.crm_audience_view from public, anon;
grant select on horsegpt.crm_audience_view to authenticated;

create or replace function horsegpt.crm_audience_contact(p_subscription uuid)
returns table(email text, phone text)
language plpgsql stable security definer set search_path = '' as $$
declare v_age text; v_state text; v_opt boolean; v_user uuid;
begin
  select s.user_id, s.follow_state, a.age_group, a.crm_global_opt_out
    into v_user, v_state, v_age, v_opt
    from horsegpt.crm_subscriptions s
    join horsegpt.accounts a on a.user_id = s.user_id
   where s.id = p_subscription;
  if v_user is null then return; end if;
  if not (horsegpt.is_admin() or exists (
    select 1 from horsegpt.business_team_roles r
     where r.user_id = (select auth.uid()) and r.status = 'active'
  )) then
    raise exception 'Only a business team member can read CRM contact' using errcode = '42501';
  end if;
  if v_age = '18_plus' and v_state = 'follow_and_subscribe' and v_opt = false then
    return query select u.email::text, u.phone::text from auth.users u where u.id = v_user;
  else
    return query select null::text, null::text;
  end if;
end $$;
revoke all on function horsegpt.crm_audience_contact(uuid) from public, anon;
grant execute on function horsegpt.crm_audience_contact(uuid) to authenticated;
