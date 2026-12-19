-- One plan source of truth (Dec 16, Handoffs row 81).
-- Truth: horsegpt.billing_plan_of(user) = best of (Stripe subscription, team seat, plan grant, free).
--   * Stripe writes horsegpt.subscriptions (webhook); team seats ride on those.
--   * horsegpt.plan_grants (NEW) holds plans given without payment (test accounts, staff, comps).
-- Everything reads it: my_plan() (menu + Plans page), plan_of() (chat_quota / AI limits), chat_limits().
-- horsegpt.accounts.plan_code is kept only as a mirror, always equal to billing_plan_of(), written
-- by billing_sync_plan_code() and refused for anyone else. No plan = 'free'.
-- Undo: supabase/undo/UNDO_20261217264000_horsegpt_one_plan_source.sql

create table if not exists horsegpt.plan_grants (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  plan_slug  text not null references horsegpt.plans(slug),
  reason     text not null check (length(reason) between 3 and 300),
  granted_by uuid,
  granted_at timestamptz not null default now(),
  expires_at timestamptz
);
comment on table horsegpt.plan_grants is 'Plans given without a Stripe payment (test accounts, staff, comps). Read by billing_plan_of().';
alter table horsegpt.plan_grants enable row level security;
alter table horsegpt.plan_grants force row level security;
revoke all on horsegpt.plan_grants from anon, authenticated;

create or replace function horsegpt.billing_plan_of(p_user uuid)
 returns table(plan_slug text, source text, subscription_id uuid)
 language sql stable security definer set search_path to ''
as $function$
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
    select g.plan_slug, 'grant', null::uuid, p.sort
    from horsegpt.plan_grants g join horsegpt.plans p on p.slug = g.plan_slug
    where g.user_id = p_user and (g.expires_at is null or g.expires_at > now())
    union all
    select 'free', 'free', null::uuid, -1) x
  -- highest plan wins; on a tie a paid source beats a grant ('subscription' > 'seat' > 'grant' > 'free')
  order by x.sort desc, x.source desc limit 1;
$function$;

-- AI limits (chat_quota) read the same truth.
create or replace function horsegpt.plan_of(p_user uuid)
 returns text language sql stable security definer set search_path to ''
as $function$
  select po.plan_slug from horsegpt.billing_plan_of(p_user) po;
$function$;

create or replace function horsegpt.chat_limits()
 returns table(state text, plan_code text, plan_label text, daily_limit integer, used_today integer, resets_at timestamp with time zone)
 language sql stable security definer set search_path to ''
as $function$
  with me as (select a.user_id, horsegpt.plan_of(a.user_id) as plan from horsegpt.accounts a
              where a.user_id = (select auth.uid()) and horsegpt.is_member())
  select horsegpt.chat_quota(), me.plan, coalesce(pl.label, 'Free'),
         coalesce(horsegpt.plan_daily_cap(me.plan), 200),
         (select count(*)::int from horsegpt_lockbox.question_log q
           where q.link_id = horsegpt_lockbox.my_link() and q.asked_at > now() - interval '1 day'),
         (select min(q.asked_at) + interval '1 day' from horsegpt_lockbox.question_log q
           where q.link_id = horsegpt_lockbox.my_link() and q.asked_at > now() - interval '1 day')
  from me left join horsegpt.plan_limits pl on pl.plan_code = me.plan;
$function$;

-- The mirror: always equal to the truth (no more NULL-means-unbilled exception; no plan = 'free').
create or replace function horsegpt.billing_sync_plan_code(p_user uuid)
 returns void language sql security definer set search_path to ''
as $function$
  select set_config('horsegpt.plan_sync', 'on', true);
  update horsegpt.accounts a set plan_code = po.plan_slug
  from horsegpt.billing_plan_of(p_user) po
  where a.user_id = p_user and a.plan_code is distinct from po.plan_slug;
  select set_config('horsegpt.plan_sync', 'off', true);
$function$;

-- plan_code can't be hand-set any more (that is how the two records drifted apart).
create or replace function horsegpt.guard_plan_code()
 returns trigger language plpgsql set search_path to ''
as $function$
begin
  if new.plan_code is distinct from old.plan_code
     and coalesce(current_setting('horsegpt.plan_sync', true), 'off') <> 'on' then
    raise exception 'plan_code is a copy of the member''s plan. Change the plan with a subscription or horsegpt.plan_grants instead.' using errcode = '42501';
  end if;
  return new;
end $function$;
drop trigger if exists accounts_guard_plan_code on horsegpt.accounts;
create trigger accounts_guard_plan_code before update of plan_code on horsegpt.accounts
  for each row execute function horsegpt.guard_plan_code();

drop trigger if exists plan_grants_sync_plan_code on horsegpt.plan_grants;
create trigger plan_grants_sync_plan_code after insert or update or delete on horsegpt.plan_grants
  for each row execute function horsegpt.billing_sync_plan_code_trg();

-- Move every hand-set plan_code that no subscription backs into a grant, then sync everyone.
insert into horsegpt.plan_grants (user_id, plan_slug, reason)
select a.user_id, a.plan_code, 'Moved from hand-set accounts.plan_code (one plan source, Dec 16)'
from horsegpt.accounts a
where a.plan_code is not null and a.plan_code <> 'free'
  and exists (select 1 from horsegpt.plans p where p.slug = a.plan_code)
  and (select po.source from horsegpt.billing_plan_of(a.user_id) po) = 'free'
on conflict (user_id) do nothing;

select horsegpt.billing_sync_plan_code(a.user_id) from horsegpt.accounts a;
