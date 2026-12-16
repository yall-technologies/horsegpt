-- Undo 20261217264000_horsegpt_one_plan_source: put back the two separate plan records.
begin;
drop trigger if exists accounts_guard_plan_code on horsegpt.accounts;
drop function if exists horsegpt.guard_plan_code();
drop trigger if exists plan_grants_sync_plan_code on horsegpt.plan_grants;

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
    select 'free', 'free', null::uuid, -1) x
  order by x.sort desc, x.source desc limit 1;
$function$;

create or replace function horsegpt.plan_of(p_user uuid)
 returns text language sql stable security definer set search_path to ''
as $function$
  select a.plan_code from horsegpt.accounts a where a.user_id = p_user;
$function$;

create or replace function horsegpt.chat_limits()
 returns table(state text, plan_code text, plan_label text, daily_limit integer, used_today integer, resets_at timestamp with time zone)
 language sql stable security definer set search_path to ''
as $function$
  select horsegpt.chat_quota(), coalesce(a.plan_code, 'free'), coalesce(pl.label, 'Free'),
         coalesce(horsegpt.plan_daily_cap(coalesce(a.plan_code, 'free')), 200),
         (select count(*)::int from horsegpt_lockbox.question_log q
           where q.link_id = horsegpt_lockbox.my_link() and q.asked_at > now() - interval '1 day'),
         (select min(q.asked_at) + interval '1 day' from horsegpt_lockbox.question_log q
           where q.link_id = horsegpt_lockbox.my_link() and q.asked_at > now() - interval '1 day')
  from horsegpt.accounts a left join horsegpt.plan_limits pl on pl.plan_code = coalesce(a.plan_code, 'free')
  where a.user_id = (select auth.uid()) and horsegpt.is_member();
$function$;

create or replace function horsegpt.billing_sync_plan_code(p_user uuid)
 returns void language sql security definer set search_path to ''
as $function$
  update horsegpt.accounts a set plan_code = po.plan_slug
  from horsegpt.billing_plan_of(p_user) po
  where a.user_id = p_user and a.plan_code is distinct from po.plan_slug
    and (a.plan_code is not null or po.plan_slug <> 'free');
$function$;

-- plan_code values: put grants back as hand-set codes, everyone else back to NULL (as before).
update horsegpt.accounts a set plan_code = g.plan_slug from horsegpt.plan_grants g where g.user_id = a.user_id;
update horsegpt.accounts a set plan_code = null
 where a.plan_code = 'free' and not exists (select 1 from horsegpt.plan_grants g where g.user_id = a.user_id);
drop table if exists horsegpt.plan_grants;
commit;
